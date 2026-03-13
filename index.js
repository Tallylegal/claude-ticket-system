/**
 * index.js — Tally Ticket Agent
 *
 * Este es el UNICO archivo de codigo que necesitas.
 * Toda la logica del agente vive en CLAUDE_TICKET_AGENT.md y docs/knowledge_base/.
 *
 * ¿Que hace?
 *   1. Arranca un servidor HTTP (para que Railway/cron lo active)
 *   2. Cuando recibe POST /process, ejecuta Claude Code en modo headless
 *   3. Claude lee el knowledge base, se conecta a los MCPs, y procesa tickets
 *   4. Devuelve el resultado
 *
 * ¿Por que tan poco codigo?
 *   Porque Claude Code ya sabe leer archivos, conectarse a APIs via MCP,
 *   y seguir instrucciones de un markdown. Tu CLAUDE_TICKET_AGENT.md
 *   ES el programa. Este archivo solo lo enciende.
 */

const { execFile } = require("child_process");
const express = require("express");
const fs = require("fs");
const path = require("path");
const os = require("os");

const app = express();
const PORT = process.env.PORT || 3000;

// ── Seguridad: Validar que las variables criticas existan al arrancar ──

const REQUIRED_VARS = ["ANTHROPIC_API_KEY"];
const OPTIONAL_VARS = ["GOOGLE_SHEETS_FAQ_ID", "NOTION_TOKEN", "SLACK_BOT_TOKEN"];

function validateEnv() {
  const missing = REQUIRED_VARS.filter((v) => !process.env[v]);
  if (missing.length > 0) {
    console.error(`[FATAL] Faltan variables de entorno: ${missing.join(", ")}`);
    process.exit(1);
  }
  const optMissing = OPTIONAL_VARS.filter((v) => !process.env[v]);
  if (optMissing.length > 0) {
    console.warn(`[AVISO] Variables opcionales no configuradas: ${optMissing.join(", ")}`);
  }
}

// ── Preparar credenciales de Google (decodificar base64 a archivo temporal) ──

function prepareGoogleCredentials() {
  const b64 = process.env.GOOGLE_SA_KEY_BASE64;
  if (!b64) {
    console.warn("[AVISO] GOOGLE_SA_KEY_BASE64 no configurada. Google Sheets no funcionara.");
    return null;
  }
  const decoded = Buffer.from(b64, "base64").toString("utf-8");
  const tmpPath = path.join(os.tmpdir(), "gcp-sa-key.json");
  fs.writeFileSync(tmpPath, decoded, { mode: 0o600 }); // Solo el owner puede leer
  return tmpPath;
}

// ── El prompt que le damos a Claude ──
// Claude Code recibe esto + el CLAUDE_TICKET_AGENT.md (via --append-system-prompt)

const AGENT_PROMPT = `
Eres el Tally Ticket Agent. Ejecuta el siguiente flujo COMPLETO:

1. Lee TODOS los archivos de docs/knowledge_base/ para cargar el contexto.
2. Lee docs/tally_team.md para conocer al equipo y las asignaciones.
3. Usa el MCP de Google Sheets para leer el spreadsheet con ID "${process.env.GOOGLE_SHEETS_FAQ_ID || "FALTA_CONFIGURAR"}".
   Lee la hoja "Tally FAQ Tickets". Identifica las filas donde la columna G (Status) = "New".
4. Para CADA ticket nuevo:
   a. Clasifica la pregunta en una categoria (Imports, COFEPRIS, Legal, Banking, Accounting, Marketplace, General, Other).
   b. Si la pregunta es sobre el caso ESPECIFICO de un cliente (estatus, seguimiento, "mi tramite"), SIEMPRE escala.
   c. Si puedes responder con el knowledge base (confianza >= 0.5):
      - Genera una respuesta en espanol, amigable, basada SOLO en el KB.
      - Escribe en el Sheet: Category (col F), Status = "Auto-Resolved" (col G), Response (col H), Confidence (col I).
   d. Si NO puedes responder:
      - Asigna al responsable segun la categoria:
        Imports->Alejandra, COFEPRIS->Samantha, Legal->Karla, Banking->Karla, Accounting->Juan, Marketplace->Marta, General/Other->Ximena.
      - Escribe en el Sheet: Category (col F), Status = "Escalated" (col G), Assigned To (col J).
   e. Si la pregunta contiene "urgente", "bloqueado", "detenido", "parado", marca como urgente.
5. Si NOTION_TOKEN esta disponible, crea cada ticket como pagina en el database de Notion.
   Escribe el Notion Page ID en col M del Sheet y pon col L = TRUE.
6. Si SLACK_BOT_TOKEN esta disponible, notifica:
   - Auto-resolved -> mensaje en #${process.env.SLACK_LOG_CHANNEL || "tickets-log"}
   - Escalated -> mensaje en #${process.env.SLACK_LOG_CHANNEL || "tickets-log"}
   - Urgente -> mensaje en #${process.env.SLACK_URGENT_CHANNEL || "tickets-urgent"}
   Pon col K = TRUE despues de notificar.
7. Al final, imprime un resumen: cuantos tickets procesados, auto-resueltos, escalados.

REGLAS:
- NUNCA inventes datos que no esten en el knowledge base.
- NUNCA respondas sobre el caso especifico de un cliente.
- Maximo 300 palabras por respuesta.
- Si no hay tickets nuevos, di "No hay tickets nuevos" y termina.
`.trim();

// ── Ejecutar Claude Code en modo headless ──

function runAgent() {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    console.log(`[${new Date().toISOString()}] Iniciando agente...`);

    // Preparar credenciales de Google
    const gcpKeyPath = prepareGoogleCredentials();

    // Leer el system prompt del CLAUDE_TICKET_AGENT.md
    const agentMdPath = path.join(__dirname, "CLAUDE_TICKET_AGENT.md");
    let systemPromptAppend = "";
    if (fs.existsSync(agentMdPath)) {
      systemPromptAppend = fs.readFileSync(agentMdPath, "utf-8");
    }

    // Construir los argumentos de Claude Code
    const args = [
      "-p", AGENT_PROMPT,                           // Modo headless + prompt
      "--output-format", "text",                     // Respuesta como texto plano
      "--max-turns", "25",                           // Limite de iteraciones (seguridad)
      "--allowedTools",                              // Tools permitidas (whitelist)
      [
        "Read", "Glob", "Grep",                     // Leer archivos locales (KB)
        "mcp__google-sheets__*",                     // Leer/escribir Google Sheets
        "mcp__notion__*",                            // Crear paginas en Notion
        "mcp__slack__*",                             // Enviar mensajes a Slack
      ].join(","),
    ];

    // Agregar system prompt si existe el archivo
    if (systemPromptAppend) {
      args.push("--append-system-prompt", systemPromptAppend);
    }

    // Variables de entorno para el subproceso
    const env = { ...process.env };
    if (gcpKeyPath) {
      env.GOOGLE_APPLICATION_CREDENTIALS = gcpKeyPath;
    }

    // Ejecutar claude como subproceso
    const child = execFile("claude", args, {
      cwd: __dirname,
      env,
      timeout: 5 * 60 * 1000,  // 5 minutos maximo (seguridad)
      maxBuffer: 10 * 1024 * 1024, // 10 MB de output
    }, (error, stdout, stderr) => {
      const duration = ((Date.now() - startTime) / 1000).toFixed(1);

      // Limpiar credenciales temporales
      if (gcpKeyPath && fs.existsSync(gcpKeyPath)) {
        fs.unlinkSync(gcpKeyPath);
      }

      if (error) {
        console.error(`[ERROR] Agente fallo despues de ${duration}s:`, error.message);
        if (stderr) console.error(`[STDERR] ${stderr.slice(0, 500)}`);
        reject(new Error(`Agent failed: ${error.message}`));
        return;
      }

      console.log(`[OK] Agente termino en ${duration}s`);
      console.log(`[RESULTADO]\n${stdout.slice(0, 2000)}`);
      resolve(stdout);
    });

    // Log de stderr en tiempo real (para ver progreso)
    if (child.stderr) {
      child.stderr.on("data", (data) => {
        const line = data.toString().trim();
        if (line) console.log(`[claude] ${line.slice(0, 200)}`);
      });
    }
  });
}

// ── Endpoints HTTP ──

// Health check (Railway lo usa para saber que el servicio esta vivo)
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "tally-ticket-agent",
    timestamp: new Date().toISOString(),
  });
});

// Trigger: procesar tickets (llamado por cron o manualmente)
app.post("/process", async (req, res) => {
  try {
    const result = await runAgent();
    res.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      result: result.slice(0, 5000),
    });
  } catch (error) {
    console.error("[HTTP] Error procesando tickets:", error.message);
    res.status(500).json({
      status: "error",
      timestamp: new Date().toISOString(),
      error: error.message,
    });
  }
});

// Info del servicio
app.get("/", (req, res) => {
  res.json({
    name: "Tally Ticket Agent",
    version: "1.0.0",
    endpoints: {
      "POST /process": "Procesar tickets nuevos del Google Sheet",
      "GET /health": "Health check",
    },
    docs: "Ver docs/guia.md para instrucciones completas",
  });
});

// ── Arrancar ──

// Modo --once: procesa y sale (para pruebas locales)
if (process.argv.includes("--once")) {
  validateEnv();
  runAgent()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
} else {
  // Modo servidor (Railway / Heroku)
  validateEnv();
  app.listen(PORT, () => {
    console.log("=".repeat(50));
    console.log(`  Tally Ticket Agent`);
    console.log(`  Puerto: ${PORT}`);
    console.log(`  Health: http://localhost:${PORT}/health`);
    console.log(`  Trigger: POST http://localhost:${PORT}/process`);
    console.log("=".repeat(50));
  });
}
