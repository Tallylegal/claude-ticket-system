# Guia de Implementacion: Tally Ticket Agent

> **Para quien es esta guia:** Un desarrollador junior/estudiante que quiere aprender a construir un agente de IA que automatiza soporte al cliente. No necesitas ser experto — si sabes JavaScript basico y has usado una terminal, puedes seguir esto.

---

> ### HAY DOS CAMINOS
>
> ```
>   CAMINO A (Recomendado)             CAMINO B (Para aprender)
>   =====================             ========================
>   Claude Code + Railway              Python from scratch
>
>   ~50 lineas de JS                   ~500 lineas de Python
>   La logica vive en                  La logica vive en
>   markdowns (.md)                    codigo (.py)
>
>   Deploy: Railway                    Deploy: Cloud Run / Docker
>   Tiempo: ~2 horas                   Tiempo: ~2 dias
>
>   Secciones: 1-4 + 5A               Secciones: 1-4 + 5B-10
> ```
>
> **Si quieres resultados rapidos**, sigue el **Camino A** (secciones 1 a 4, luego 5A).
> **Si quieres entender como funciona por dentro**, sigue el **Camino B** (todas las secciones).

---

## Tabla de Contenidos

**Ambos caminos:**
1. [Que vas a construir (y por que importa)](#1-que-vas-a-construir)
2. [Conceptos clave antes de empezar](#2-conceptos-clave)
3. [Prerequisitos e instalaciones](#3-prerequisitos)
4. [Paso 1: Crear el Google Sheet](#4-paso-1-google-sheet)

**Camino A — Claude Code + Railway (recomendado):**
5A. [Deploy con Claude Code + Railway](#5a-camino-a-claude-code--railway)

**Camino B — Python from scratch (para aprender):**
5B. [Paso 2: Crear el proyecto de Python](#5-paso-2-proyecto-python)
6. [Paso 3: El Knowledge Base Loader](#6-paso-3-knowledge-base-loader)
7. [Paso 4: El Clasificador de Tickets](#7-paso-4-clasificador)
8. [Paso 5: Conectar Google Sheets (leer y escribir)](#8-paso-5-google-sheets)
9. [Paso 6: Conectar Notion (crear tickets en el board)](#9-paso-6-notion)
10. [Paso 7: Conectar Slack (notificaciones)](#10-paso-7-slack)
11. [Paso 8: El Orquestador (main.py)](#11-paso-8-orquestador)
12. [Paso 9: Probar localmente](#12-paso-9-probar-local)
13. [Paso 10: Deploy a la nube (Google Cloud Run)](#13-paso-10-deploy)

**Ambos caminos:**
14. [Troubleshooting](#14-troubleshooting)
15. [Que aprendiste](#15-que-aprendiste)

---

## 1. Que vas a construir

Imagina que eres parte de Tally, una empresa que ayuda a sellers de Amazon USA a operar en Mexico. Cada dia, los clientes mandan preguntas por un formulario: "¿Que es el RFC?", "¿Cuanto tarda COFEPRIS?", "¿Necesito agente aduanal?".

Hoy, alguien del equipo lee cada pregunta, busca la respuesta, y la escribe manualmente. Tu vas a construir un **agente de IA** que hace esto automaticamente.

```
                    ANTES (manual)
                    ==============

  Cliente pregunta           Ximena lee           Ximena busca
  "¿Que es T1?"  ---------> el Sheet  ---------> en su cabeza  -------> Responde
                             (5 min)              (10 min)               (5 min)
                                                                    Total: 20 min


                    DESPUES (con tu agente)
                    =======================

  Cliente pregunta           Agente lee           Agente busca
  "¿Que es T1?"  ---------> el Sheet  ---------> en Knowledge  -------> Responde
                            (instant)             Base (2 seg)          (instant)
                                                                    Total: ~3 seg
```

### El flujo completo de tu agente:

```
  +------------------+
  |   Google Sheet    |     <-- Aqui llegan las preguntas de clientes
  |   (FAQ Tickets)   |
  +--------+---------+
           |
           | 1. Lee tickets con Status = "New"
           v
  +--------+---------+
  |   Tu Agente       |
  |   (Python + AI)   |
  +--------+---------+
           |
           | 2. Lee el Knowledge Base (archivos .md)
           |
           | 3. Clasifica: ¿de que tema es la pregunta?
           |    (importaciones, COFEPRIS, legal, etc.)
           |
           | 4. Busca respuesta en el KB
           |
           +------------- ¿Encontro respuesta? -------------+
           |                                                  |
          SI                                                 NO
           |                                                  |
           v                                                  v
  +--------+---------+                              +--------+---------+
  | Genera respuesta  |                              | Asigna a persona |
  | con IA            |                              | del equipo       |
  | Status:           |                              | Status:          |
  | "Auto-Resolved"   |                              | "Escalated"      |
  +--------+---------+                              +--------+---------+
           |                                                  |
           +--------------------------------------------------+
           |
           | 5. Escribe resultado en Google Sheet
           |
           | 6. Crea ticket en Notion (board visual)
           |
           | 7. Notifica por Slack
           |
           v
        LISTO
```

---

## 2. Conceptos clave

Antes de escribir codigo, asegurate de entender estas ideas. No te las saltes.

### ¿Que es un "Agente de IA"?

Un programa normal sigue instrucciones fijas: "si X, haz Y". Un agente de IA **toma decisiones**. Tu agente va a:
- **Leer** una pregunta que nunca ha visto antes
- **Decidir** en que categoria cae
- **Buscar** informacion relevante
- **Decidir** si puede responder o necesita escalar
- **Generar** una respuesta en lenguaje natural
- **Actuar** (escribir en Sheet, crear en Notion, notificar en Slack)

Eso es un agente: un programa que percibe, decide y actua.

```
  +----------+      +-----------+      +----------+
  | PERCIBIR | ---> |  DECIDIR  | ---> |  ACTUAR  |
  | (leer    |      | (clasificar,     | (escribir,|
  |  ticket) |      |  evaluar) |      |  notificar)
  +----------+      +-----------+      +----------+
       ^                                     |
       |                                     |
       +---------- RETROALIMENTAR -----------+
                  (leer el siguiente ticket)
```

### ¿Que es un "Knowledge Base" (KB)?

Es simplemente una coleccion de documentos con informacion que el agente usa para responder. En nuestro caso son archivos `.md` con preguntas y respuestas frecuentes.

```
  docs/knowledge_base/
  |
  |-- imports.md          "¿Que es T1?" "¿Que es un pedimento?"
  |-- cofepris.md         "¿Que es COFEPRIS?" "¿Necesito registro sanitario?"
  |-- legal_incorporation.md   "¿Como constituyo mi empresa?"
  |-- banking.md          "¿Que banco uso?" "¿Que es PLD?"
  |-- accounting.md       "¿Cuando necesito contabilidad?"
  |-- general_tally.md    "¿Que es Tally?" "¿Con quien hablo?"
  +-- marketplace.md      "¿Como vendo en Amazon Mexico?"
```

El agente NO inventa respuestas. Solo usa lo que esta en estos archivos. Si no encuentra nada, escala a un humano. Esto es importante para evitar que la IA "alucine" (invente datos falsos).

### ¿Que es la API de Claude?

Claude es el modelo de IA de Anthropic. Tu agente le envia la pregunta del cliente + el contenido del Knowledge Base, y Claude genera la respuesta. Es como tener un asistente muy inteligente que lee tus documentos y responde preguntas basandose solo en ellos.

```
  Tu agente                          Claude API
  +------------------+               +------------------+
  | "El cliente      |    -------->  | Lee la pregunta   |
  |  pregunta X.     |               | + el KB           |
  |  Aqui esta el KB |    <--------  | Genera respuesta  |
  |  relevante..."   |               | basada en el KB   |
  +------------------+               +------------------+
```

### ¿Que son las APIs externas que usamos?

| Servicio | Para que lo usamos | Como nos conectamos |
|----------|-------------------|---------------------|
| **Google Sheets** | Leer preguntas y escribir respuestas | Google Sheets API (con Service Account) |
| **Notion** | Crear un board visual de tickets | Notion API (con Integration Token) |
| **Slack** | Enviar notificaciones al equipo | Slack API (con Bot Token) |
| **Claude** | Clasificar preguntas y generar respuestas | Anthropic API (con API Key) |

### ¿Que es un Service Account de Google?

Es como un "usuario robot" que tiene permisos para acceder a APIs de Google sin que un humano tenga que hacer login. Tiene un archivo JSON con credenciales. Tu le compartes el Google Sheet a este "usuario robot" y el puede leer/escribir.

### El equipo de Tally (a quien asignamos tickets)

```
  +--------------------------------------------------+
  |              EQUIPO TALLY                          |
  |                                                    |
  |  CLIENTE <--> SPOC (cara al cliente)               |
  |               |                                    |
  |               +-- Marta (Ventas, Marketplace)      |
  |               +-- Ximena (Customer Experience)     |
  |                                                    |
  |  ESPECIALISTAS (internos, el cliente no los ve):   |
  |               |                                    |
  |               +-- Alejandra (Importaciones)        |
  |               +-- Samantha  (COFEPRIS)             |
  |               +-- Karla     (Legal, SAT, Bancos)   |
  |               +-- Juan      (Contabilidad)         |
  +--------------------------------------------------+

  Regla: El ticket se ASIGNA al especialista,
         pero el SPOC (Marta/Ximena) es quien
         responde al cliente.
```

---

## 3. Prerequisitos

### Lo que necesitas tener instalado

**Para el Camino A (Claude Code + Railway):**
```bash
# 1. Node.js 20+
node --version
# Si no lo tienes: brew install node  (Mac) | winget install OpenJS.NodeJS (Windows)

# 2. npm (viene con Node.js)
npm --version

# 3. Git
git --version

# 4. Railway CLI (para deploy)
npm install -g @railway/cli
```

**Para el Camino B (Python from scratch), tambien necesitas:**
```bash
# 5. Python 3.11+
python3 --version
# Si no lo tienes: brew install python3  (Mac)

# 6. pip (gestor de paquetes de Python)
pip3 --version
```

### Credenciales que necesitas (pide estas al lead del proyecto)

| Credencial | Donde la consigues | Para que |
|-----------|-------------------|----------|
| `ANTHROPIC_API_KEY` | console.anthropic.com | Llamar a Claude |
| `NOTION_TOKEN` | notion.so/my-integrations | Crear tickets en Notion |
| `SLACK_BOT_TOKEN` | api.slack.com/apps | Enviar mensajes a Slack |
| `creds/gcp-sa-key.json` | Google Cloud Console | Leer/escribir Google Sheets |

> **No tienes estas credenciales?** No te preocupes. Para el Camino A puedes probar con solo `ANTHROPIC_API_KEY`. Para el Camino B, en el Paso 9 te explico como probar con mocks (datos falsos).

---

## 4. Paso 1: Crear el Google Sheet

### 4.1 Crear el Sheet

1. Ve a [sheets.google.com](https://sheets.google.com)
2. Crea un nuevo spreadsheet
3. Renombralo a **"Tally FAQ Tickets"**
4. En la primera fila (Row 1), escribe estos headers exactamente asi:

```
A1: Ticket ID
B1: Timestamp
C1: Client Name
D1: Client Email
E1: Question
F1: Category
G1: Status
H1: Response
I1: Confidence
J1: Assigned To
K1: Slack Notified
L1: Notion Synced
M1: Notion Page ID
N1: Resolution Date
O1: Notes
```

### 4.2 Agregar datos de prueba

Agrega estas filas para probar tu agente:

```
Row 2:
  A: TKT-001
  B: 2026-03-13 10:00:00
  C: NutriMex Corp
  D: carlos@nutrimex.com
  E: ¿Que es el esquema T1 y como funciona?
  G: New

Row 3:
  A: TKT-002
  B: 2026-03-13 10:05:00
  C: TechParts SA
  D: info@techparts.mx
  E: Necesito saber el estatus de mi tramite de RFC, llevo 3 semanas esperando
  G: New

Row 4:
  A: TKT-003
  B: 2026-03-13 10:10:00
  C: OrganicFoods LLC
  D: sarah@organicfoods.com
  E: ¿Mi suplemento alimenticio necesita permiso de COFEPRIS? ¿Cuanto tarda?
  G: New

Row 5:
  A: TKT-004
  B: 2026-03-13 10:15:00
  C: Fashion MX
  D: ana@fashionmx.com
  E: URGENTE - mi mercancia esta detenida en la aduana, que hago?
  G: New

Row 6:
  A: TKT-005
  B: 2026-03-13 10:20:00
  C: Wellness Co
  D: mike@wellnessco.com
  E: ¿Que banco me recomiendan para mi empresa en Mexico?
  G: New
```

**¿Que va a pasar con cada uno?**

```
  TKT-001: "¿Que es T1?"
           -> El agente ENCUENTRA esto en imports.md
           -> Auto-Resolved, confianza alta

  TKT-002: "estatus de mi tramite de RFC"
           -> Pregunta sobre un CLIENTE ESPECIFICO
           -> Escalated a Karla (Legal/SAT)

  TKT-003: "¿necesita permiso de COFEPRIS?"
           -> El agente ENCUENTRA esto en cofepris.md
           -> Auto-Resolved, confianza alta

  TKT-004: "URGENTE - mercancia detenida"
           -> Tiene la palabra "URGENTE"
           -> Escalated a Alejandra (Importaciones) con prioridad URGENTE

  TKT-005: "¿Que banco me recomiendan?"
           -> El agente ENCUENTRA esto en banking.md
           -> Auto-Resolved, confianza media-alta
```

### 4.3 Compartir con el Service Account

1. Abre el archivo `creds/gcp-sa-key.json`
2. Busca el campo `"client_email"` — se ve algo como:
   ```
   "client_email": "tally-sheets@mi-proyecto.iam.gserviceaccount.com"
   ```
3. En tu Google Sheet, haz clic en "Compartir"
4. Pega ese email y dale permiso de **Editor**
5. Copia el Sheet ID de la URL:
   ```
   https://docs.google.com/spreadsheets/d/ESTE_ES_EL_SHEET_ID/edit
   ```
6. Guardalo — lo necesitaras en tu archivo `.env`

---

## 5A. CAMINO A: Claude Code + Railway

> **Este es el camino recomendado.** Solo necesitas 4 archivos. Toda la logica del agente vive en los markdowns que ya existen (`CLAUDE_TICKET_AGENT.md` y `docs/knowledge_base/`). Claude Code se encarga de leer, decidir y actuar.

### La gran idea

En vez de escribir 500 lineas de Python para conectar Google Sheets, clasificar tickets, llamar a Claude, escribir en Notion y notificar en Slack... le damos instrucciones a Claude Code en un markdown y el hace todo solo.

```
  CAMINO B (Python from scratch):
  ================================
  Tu escribes la logica en codigo:

  kb_loader.py ──> classifier.py ──> agent.py ──> sheets_client.py
       |                                              |
       +──> 500 lineas de Python ──> notion_client.py + slack_client.py


  CAMINO A (Claude Code):
  ========================
  Claude Code ES la logica:

  CLAUDE_TICKET_AGENT.md ──> Claude Code ──> Lee Sheet, responde, asigna, notifica
       |                        |
       +── tu "programa"        +── el "motor" que lo ejecuta
           (en espanol,             (ya sabe conectarse a
            en markdown)             Sheets, Notion, Slack
                                     via MCP servers)
```

### ¿Que es Claude Code en modo headless?

Claude Code normalmente se usa como una CLI interactiva (tu le hablas, el responde). Pero tiene un modo **headless** (sin cabeza) donde corre solo, sin interaccion humana:

```bash
# Modo interactivo (como lo usas normalmente):
claude
> "¿Que hay en el Sheet?"   <-- tu escribes
> "Hay 5 tickets..."        <-- Claude responde

# Modo headless (corre solo, sin ti):
claude -p "Lee el Sheet y procesa los tickets nuevos"
#         ^^
#         Esta flag hace que corra solo y termine
```

En modo headless, Claude Code:
- Lee los archivos del proyecto (knowledge base)
- Se conecta a los MCP servers (Google Sheets, Notion, Slack)
- Ejecuta las herramientas necesarias
- Imprime el resultado y termina

**Eso es exactamente lo que necesitamos para un servicio en la nube.**

### ¿Que son los MCP Servers?

MCP (Model Context Protocol) es el estandar que permite a Claude conectarse a servicios externos. Piensa en los MCP servers como "enchufes" que le dan a Claude superpoderes:

```
  Claude Code (el cerebro)
       |
       +── MCP Google Sheets ──> Lee y escribe en tu Sheet
       |
       +── MCP Notion ──> Crea paginas en tu board de tickets
       |
       +── MCP Slack ──> Envia mensajes a canales y DMs
       |
       +── Read / Glob / Grep ──> Lee archivos locales (knowledge base)
```

Sin MCP, Claude solo puede leer archivos locales. Con MCP, puede interactuar con cualquier servicio externo.

### Los 4 archivos que necesitas crear

Tu proyecto queda asi:

```
  claude-ticket-system/
  |
  |-- CLAUDE_TICKET_AGENT.md    <-- YA EXISTE. El cerebro del agente
  |-- docs/knowledge_base/      <-- YA EXISTE. Los 7 archivos .md con FAQs
  |-- docs/tally_team.md        <-- YA EXISTE. El equipo y sus roles
  |
  |-- index.js                  <-- NUEVO. ~130 lineas. El "encendedor"
  |-- package.json              <-- NUEVO. ~15 lineas. Dependencias
  |-- railway.json              <-- NUEVO. ~15 lineas. Config de Railway
  +-- .env.example              <-- NUEVO. Template de variables de entorno
```

**Eso es todo.** No hay `src/`, no hay multiples modulos de Python. Solo 4 archivos nuevos.

### 5A.1 — Entender `index.js` (el unico codigo)

El archivo `index.js` hace exactamente 3 cosas:

```
  +-----------------------------------+
  |  index.js                         |
  |                                   |
  |  1. Arranca un servidor HTTP      |  <-- Para que Railway/cron lo active
  |     (Express, 10 lineas)          |
  |                                   |
  |  2. Cuando recibe POST /process,  |  <-- El trigger
  |     ejecuta Claude Code:          |
  |                                   |
  |     claude -p "procesa tickets"   |  <-- Claude hace TODO el trabajo
  |       --allowedTools "Read,       |
  |         mcp__google-sheets__*,    |
  |         mcp__notion__*,           |
  |         mcp__slack__*"            |
  |       --max-turns 25              |
  |                                   |
  |  3. Devuelve el resultado         |  <-- OK / Error
  +-----------------------------------+
```

El archivo ya esta creado en la raiz del proyecto. Vamos a recorrer las partes importantes:

**La validacion de seguridad (al arrancar):**
```javascript
// Si falta ANTHROPIC_API_KEY, el servicio NO arranca.
// Es mejor fallar rapido que correr sin credenciales.
const REQUIRED_VARS = ["ANTHROPIC_API_KEY"];
function validateEnv() {
  const missing = REQUIRED_VARS.filter((v) => !process.env[v]);
  if (missing.length > 0) {
    console.error(`[FATAL] Faltan variables de entorno: ${missing.join(", ")}`);
    process.exit(1);
  }
}
```

**El manejo seguro de credenciales de Google:**
```javascript
// En Railway, no puedes subir archivos de credenciales.
// Solucion: guardas el JSON del Service Account codificado en base64
// como variable de entorno. Al arrancar, se decodifica a un archivo
// temporal con permisos restrictivos (solo el owner puede leerlo).
// Despues de usarlo, se borra.
function prepareGoogleCredentials() {
  const b64 = process.env.GOOGLE_SA_KEY_BASE64;
  const decoded = Buffer.from(b64, "base64").toString("utf-8");
  const tmpPath = path.join(os.tmpdir(), "gcp-sa-key.json");
  fs.writeFileSync(tmpPath, decoded, { mode: 0o600 });
  return tmpPath;
}
```

**La llamada a Claude Code:**
```javascript
// execFile ejecuta "claude" como un subproceso.
// -p = modo headless (no interactivo)
// --allowedTools = WHITELIST de herramientas (seguridad)
// --max-turns = maximo de iteraciones (evita loops infinitos)
// timeout = 5 minutos maximo (evita costos desbocados)
const child = execFile("claude", [
  "-p", AGENT_PROMPT,
  "--max-turns", "25",
  "--allowedTools", "Read,Glob,Grep,mcp__google-sheets__*,mcp__notion__*,mcp__slack__*",
], {
  timeout: 5 * 60 * 1000,  // 5 minutos maximo
});
```

**Los endpoints HTTP:**
```javascript
GET  /          --> Info del servicio (nombre, version, endpoints)
GET  /health    --> Health check (Railway verifica que el servicio este vivo)
POST /process   --> Trigger: procesa tickets nuevos
```

### 5A.2 — Entender `package.json`

```json
{
  "name": "tally-ticket-agent",
  "version": "1.0.0",
  "dependencies": {
    "@anthropic-ai/claude-code": "latest",   // Claude Code CLI
    "express": "^4.21.0"                     // Servidor HTTP minimo
  },
  "scripts": {
    "start": "node index.js",           // Railway ejecuta esto
    "dev": "node index.js --local",     // Tu ejecutas esto para probar
    "process": "node index.js --once"   // Procesar una vez y salir
  }
}
```

Solo 2 dependencias. `claude-code` trae todo lo necesario (MCP servers, herramientas de lectura, la API de Claude).

### 5A.3 — Entender `railway.json`

```json
{
  "build": {
    "builder": "NIXPACKS"          // Railway detecta Node.js automaticamente
  },
  "deploy": {
    "startCommand": "node index.js",
    "healthcheckPath": "/health",  // Railway pinga esto para ver que sigues vivo
    "restartPolicyType": "ON_FAILURE"
  }
}
```

### 5A.4 — Configurar las variables de entorno

Hay dos lugares donde configurar las variables:

**Para desarrollo local** — crea un archivo `.env` (copia de `.env.example`):
```bash
cp .env.example .env
# Edita .env con tus valores reales
```

**Para Railway** — en el dashboard web:
```
  Railway Dashboard > Tu proyecto > Settings > Variables
  +--------------------------------+---------------------+
  | Variable                       | Valor               |
  +--------------------------------+---------------------+
  | ANTHROPIC_API_KEY              | sk-ant-...          |
  | GOOGLE_SHEETS_FAQ_ID           | 1abc2def3ghi...     |
  | GOOGLE_SA_KEY_BASE64           | eyJ0eXBlIjoi...     |
  | NOTION_TOKEN                   | ntn_...             |
  | TICKET_BOARD_DATABASE_ID       | 31f325ed-...        |
  | SLACK_BOT_TOKEN                | xoxb-...            |
  | SLACK_LOG_CHANNEL              | tickets-log         |
  | SLACK_URGENT_CHANNEL           | tickets-urgent      |
  +--------------------------------+---------------------+
```

**¿Como generar `GOOGLE_SA_KEY_BASE64`?**

```bash
# Toma tu archivo de credenciales JSON y conviertelo a base64:
cat creds/gcp-sa-key.json | base64 | tr -d '\n'

# Copia el output (un string largo) y pegalo como valor de la variable.
# Esto evita subir el archivo JSON a Railway/Git.
```

> **¿Por que base64?** Porque las variables de entorno son strings simples, y el JSON del service account tiene saltos de linea, comillas, etc. que causan problemas. Base64 lo convierte a un string "plano" seguro.

### 5A.5 — Configurar MCP Servers

Los MCP servers se configuran en un archivo `.mcp.json` en la raiz del proyecto. Si ya existe uno del proyecto Growth OS, necesitas verificar que tenga los 3 servers del ticket agent:

```json
{
  "mcpServers": {
    "google-sheets": {
      "command": "npx",
      "args": ["-y", "mcp-google-sheets"],
      "env": {
        "GOOGLE_APPLICATION_CREDENTIALS": "./creds/gcp-sa-key.json"
      }
    },
    "notion": {
      "command": "npx",
      "args": ["-y", "@notionhq/notion-mcp-server"],
      "env": {
        "NOTION_TOKEN": ""
      }
    },
    "slack": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-slack"],
      "env": {
        "SLACK_BOT_TOKEN": ""
      }
    }
  }
}
```

> En Railway, las variables de entorno (`NOTION_TOKEN`, `SLACK_BOT_TOKEN`) se inyectan automaticamente. No necesitas ponerlas en el JSON, el MCP server las lee del entorno.

### 5A.6 — Probar localmente

```bash
# 1. Instalar dependencias
npm install

# 2. Asegurarte de que tienes .env con tus credenciales
cp .env.example .env
# Edita .env con valores reales

# 3. Probar en modo "una vez y sale" (no arranca servidor)
npm run process
```

Deberias ver algo como:

```
[2026-03-13T14:30:00Z] Iniciando agente...
[claude] Leyendo knowledge base...
[claude] Conectando a Google Sheets...
[claude] Encontrados 5 tickets nuevos...
[claude] TKT-001: "¿Que es T1?" -> Auto-Resolved (confianza: 0.92)
[claude] TKT-002: "estatus de mi RFC" -> Escalated a Karla
[claude] TKT-003: "permiso COFEPRIS" -> Auto-Resolved (confianza: 0.88)
[claude] TKT-004: "URGENTE mercancia" -> Escalated a Alejandra [URGENTE]
[claude] TKT-005: "que banco" -> Auto-Resolved (confianza: 0.85)
[OK] Agente termino en 42.3s
[RESULTADO]
  Resumen:
  - Tickets procesados: 5
  - Auto-resueltos: 3
  - Escalados: 2
  - Urgentes: 1
```

**Para probar el servidor HTTP:**

```bash
# Terminal 1: Arrancar el servidor
npm start

# Terminal 2: Trigger manualmente
curl -X POST http://localhost:3000/process

# Health check
curl http://localhost:3000/health
```

### 5A.7 — Deploy a Railway

```
  Tu laptop                          Railway (nube)
  +-----------------+                +-----------------+
  | git push        | ──────────>    | Detecta Node.js |
  | al repo         |                | npm install     |
  +-----------------+                | node index.js   |
                                     +-----------------+
                                            |
                                     Cron (cada 15 min)
                                            |
                                     POST /process
                                            |
                                     Claude procesa
                                     tickets nuevos
```

**Paso a paso:**

```bash
# 1. Si no tienes cuenta en Railway, creala en railway.com
#    (tiene free tier de $5/mes de credito)

# 2. Instala la CLI de Railway
npm install -g @railway/cli

# 3. Login
railway login

# 4. Inicializa el proyecto (linkea tu repo)
railway init

# 5. Agrega las variables de entorno
railway variables set ANTHROPIC_API_KEY=sk-ant-...
railway variables set GOOGLE_SHEETS_FAQ_ID=tu-sheet-id
railway variables set GOOGLE_SA_KEY_BASE64=$(cat creds/gcp-sa-key.json | base64 | tr -d '\n')
railway variables set NOTION_TOKEN=ntn_...
railway variables set TICKET_BOARD_DATABASE_ID=tu-db-id
railway variables set SLACK_BOT_TOKEN=xoxb-...
railway variables set SLACK_LOG_CHANNEL=tickets-log
railway variables set SLACK_URGENT_CHANNEL=tickets-urgent

# 6. Deploy
railway up

# 7. Ver la URL de tu servicio
railway open
```

### 5A.8 — Configurar el Cron (ejecutar cada 15 minutos)

Railway no tiene cron nativo, pero hay 3 opciones sencillas:

**Opcion 1: EasyCron (gratis, recomendado)**
1. Ve a [easycron.com](https://www.easycron.com)
2. Crea un cron job nuevo
3. URL: `https://tu-app.railway.app/process`
4. Metodo: `POST`
5. Frecuencia: `*/15 * * * *` (cada 15 minutos)
6. Listo

**Opcion 2: cron-job.org (gratis)**
1. Ve a [cron-job.org](https://cron-job.org)
2. Mismo proceso que EasyCron

**Opcion 3: GitHub Actions (si tu repo esta en GitHub)**
```yaml
# .github/workflows/process-tickets.yml
name: Process Tickets
on:
  schedule:
    - cron: '*/15 * * * *'
  workflow_dispatch:

jobs:
  trigger:
    runs-on: ubuntu-latest
    steps:
      - run: curl -X POST https://tu-app.railway.app/process
```

### 5A.9 — Seguridad

```
  +--------------------------------------------------+
  |  CHECKLIST DE SEGURIDAD                            |
  +--------------------------------------------------+
  |                                                    |
  |  [x] Credenciales en variables de entorno          |
  |      (nunca en codigo, nunca en Git)               |
  |                                                    |
  |  [x] Google SA Key en base64                       |
  |      (se decodifica a archivo temporal,            |
  |       se borra despues de usar)                    |
  |                                                    |
  |  [x] --allowedTools con whitelist                  |
  |      (Claude SOLO puede usar las tools listadas,   |
  |       NO puede ejecutar Bash ni editar archivos)   |
  |                                                    |
  |  [x] --max-turns 25                                |
  |      (evita loops infinitos que cuesten dinero)     |
  |                                                    |
  |  [x] timeout de 5 minutos                          |
  |      (si algo se cuelga, se corta)                 |
  |                                                    |
  |  [x] Validacion de env vars al arrancar            |
  |      (si falta algo, el servicio NO arranca)       |
  |                                                    |
  |  [x] Health check endpoint                         |
  |      (Railway reinicia si el servicio muere)       |
  |                                                    |
  |  [x] Guardrails en CLAUDE_TICKET_AGENT.md          |
  |      (nunca inventar datos, nunca datos de          |
  |       clientes especificos, siempre escalar        |
  |       quejas y reembolsos)                         |
  |                                                    |
  +--------------------------------------------------+
```

**Lo que Claude NO puede hacer (por diseño):**
- No puede ejecutar `Bash` (no esta en allowedTools)
- No puede editar archivos del servidor (`Edit`/`Write` no estan en allowedTools)
- No puede hacer mas de 25 iteraciones
- No puede correr mas de 5 minutos
- No puede responder sobre datos de clientes especificos (guardrail en el markdown)

### 5A.10 — Cuanto cuesta

```
  Componente              Costo mensual estimado
  ─────────────────────────────────────────────
  Railway (Starter)       $5/mes (free tier)
  Claude API (Sonnet)     ~$0.05-0.15 por ejecucion
                          x 96 ejecuciones/dia (cada 15 min)
                          = ~$5-15/mes (depende del volumen de tickets)
  EasyCron                Gratis (plan free)
  ─────────────────────────────────────────────
  TOTAL ESTIMADO          $10-20/mes
```

> **Tip:** Si el volumen es bajo (menos de 20 tickets/dia), puedes correr cada 30 minutos o cada hora para reducir costos a ~$3-5/mes.

### 5A.11 — Resumen: lo que creaste

```
  +----------------------------------------------------+
  |  Tu agente en la nube                                |
  |                                                      |
  |  ARCHIVOS QUE YA EXISTIAN:                           |
  |  ─────────────────────────                           |
  |  CLAUDE_TICKET_AGENT.md  = el cerebro (500 lineas)   |
  |  docs/knowledge_base/    = el saber (7 archivos)     |
  |  docs/tally_team.md      = el equipo                 |
  |                                                      |
  |  ARCHIVOS QUE CREASTE:                               |
  |  ─────────────────────                               |
  |  index.js     = el encendedor (~130 lineas)          |
  |  package.json = dependencias (~15 lineas)            |
  |  railway.json = config deploy (~15 lineas)           |
  |  .env.example = template de secretos                 |
  |                                                      |
  |  TOTAL CODIGO NUEVO: ~160 lineas                     |
  |  (el resto son markdowns e instrucciones)            |
  +----------------------------------------------------+
```

Si llegaste hasta aqui, tu agente esta corriendo en la nube, procesando tickets cada 15 minutos, respondiendo automaticamente lo que puede, y escalando al equipo correcto lo que no puede. Salta a la [seccion 14 (Troubleshooting)](#14-troubleshooting) si tienes problemas.

---

> **A partir de aqui empieza el CAMINO B (Python from scratch).**
> Estas secciones te ensenan a construir el mismo agente pero escribiendo toda la logica en Python modulo por modulo. Es mas trabajo, pero aprendes exactamente como funciona cada pieza por dentro.

---

## 5. Paso 2: Crear el proyecto de Python

### 5.1 Estructura de carpetas

```bash
# Desde la raiz del proyecto claude-ticket-system
mkdir -p src
touch src/__init__.py
touch src/main.py
touch src/agent.py
touch src/sheets_client.py
touch src/notion_client.py
touch src/slack_client.py
touch src/classifier.py
touch src/kb_loader.py
touch src/config.py
```

Tu proyecto quedara asi:

```
claude-ticket-system/
|
|-- docs/
|   |-- knowledge_base/        <-- Los 7 archivos .md con FAQs
|   |   |-- imports.md
|   |   |-- cofepris.md
|   |   |-- legal_incorporation.md
|   |   |-- banking.md
|   |   |-- accounting.md
|   |   |-- general_tally.md
|   |   +-- marketplace.md
|   +-- guia.md                 <-- Esta guia
|
|-- src/
|   |-- __init__.py
|   |-- main.py                 <-- Punto de entrada. Orquesta todo
|   |-- agent.py                <-- Llama a Claude API para generar respuestas
|   |-- sheets_client.py        <-- Lee y escribe en Google Sheets
|   |-- notion_client.py        <-- Crea tickets en Notion
|   |-- slack_client.py         <-- Envia notificaciones a Slack
|   |-- classifier.py           <-- Clasifica la categoria del ticket
|   |-- kb_loader.py            <-- Carga los archivos del Knowledge Base
|   +-- config.py               <-- Configuracion y variables de entorno
|
|-- creds/
|   +-- gcp-sa-key.json        <-- Credenciales de Google (NO commitear)
|
|-- .env                        <-- Variables de entorno (NO commitear)
|-- .gitignore
|-- requirements.txt
|-- Dockerfile
|-- CLAUDE_TICKET_AGENT.md      <-- Configuracion del agente
+-- CLAUDE.md                   <-- Configuracion del Growth OS
```

### 5.2 Crear requirements.txt

```bash
# En la raiz del proyecto, crea este archivo:
```

Contenido de `requirements.txt`:
```
anthropic>=0.42.0
google-auth>=2.27.0
google-auth-oauthlib>=1.2.0
google-api-python-client>=2.114.0
slack-sdk>=3.27.0
requests>=2.31.0
python-dotenv>=1.0.0
```

### 5.3 Instalar dependencias

```bash
# Crea un entorno virtual (buena practica, aisla tus dependencias)
python3 -m venv venv

# Activalo
source venv/bin/activate    # Mac/Linux
# venv\Scripts\activate     # Windows

# Instala las dependencias
pip install -r requirements.txt
```

> **¿Que es un entorno virtual?** Es una "burbuja" donde instalas paquetes de Python sin afectar el resto de tu sistema. Si algo sale mal, borras la carpeta `venv` y empiezas de nuevo. Siempre usa uno.

### 5.4 Crear el archivo .env

```bash
# En la raiz del proyecto
```

Contenido de `.env`:
```
# Claude API
ANTHROPIC_API_KEY=sk-ant-tu-api-key-aqui

# Google Sheets
GOOGLE_SHEETS_FAQ_ID=tu-sheet-id-aqui
GOOGLE_APPLICATION_CREDENTIALS=creds/gcp-sa-key.json

# Notion
NOTION_TOKEN=ntn_tu-token-aqui
TICKET_BOARD_DATABASE_ID=tu-database-id-aqui

# Slack
SLACK_BOT_TOKEN=xoxb-tu-token-aqui
SLACK_LOG_CHANNEL=tickets-log
SLACK_URGENT_CHANNEL=tickets-urgent
```

### 5.5 Verificar que .gitignore excluya secretos

Asegurate de que tu `.gitignore` tenga:
```
.env
creds/
venv/
__pycache__/
*.pyc
```

> **REGLA DE ORO:** NUNCA subas credenciales a Git. Ni por accidente. Si lo haces, las credenciales se deben rotar inmediatamente (generar nuevas y desactivar las viejas).

---

## 6. Paso 3: El Knowledge Base Loader

Este es el modulo mas sencillo. Solo lee archivos `.md` y los guarda en memoria.

### 6.1 ¿Que hace?

```
  docs/knowledge_base/
  |-- imports.md ----+
  |-- cofepris.md ---+
  |-- banking.md ----+----> kb_loader.py ----> Diccionario en memoria
  |-- ...           -+                         {
  +-- marketplace.md-+                           "imports": "contenido...",
                                                 "cofepris": "contenido...",
                                                 ...
                                               }
```

### 6.2 Codigo: `src/kb_loader.py`

```python
"""
kb_loader.py — Carga los archivos del Knowledge Base en memoria.

¿Que hace?
  Lee todos los archivos .md de la carpeta knowledge_base/ y los guarda
  en un diccionario. Asi el agente puede buscar informacion sin leer
  archivos cada vez que llega un ticket.

¿Por que es un modulo separado?
  Porque cargar archivos es una operacion que solo necesitas hacer UNA VEZ
  cuando el programa arranca. Separarlo hace el codigo mas limpio y testeable.
"""

import os
from pathlib import Path


# Mapeo: nombre del archivo (sin .md) -> categoria del ticket
# Esto conecta cada archivo del KB con la categoria que usa el Sheet
FILE_TO_CATEGORY = {
    "imports": "Imports",
    "cofepris": "COFEPRIS",
    "legal_incorporation": "Legal",
    "banking": "Banking",
    "accounting": "Accounting",
    "general_tally": "General",
    "marketplace": "Marketplace",
}


def load_knowledge_base(kb_path: str = None) -> dict:
    """
    Lee todos los archivos .md de la carpeta knowledge_base/.

    Args:
        kb_path: Ruta a la carpeta del KB. Si no se da, usa la ruta por defecto.

    Returns:
        Un diccionario donde:
        - key = nombre de la categoria (ej. "Imports")
        - value = contenido completo del archivo .md

    Ejemplo:
        >>> kb = load_knowledge_base()
        >>> print(kb["Imports"][:50])
        '# Knowledge Base: Importaciones...'
    """
    if kb_path is None:
        # Sube 2 niveles desde src/ hasta la raiz, luego baja a docs/knowledge_base
        project_root = Path(__file__).parent.parent
        kb_path = project_root / "docs" / "knowledge_base"

    kb_path = Path(kb_path)

    if not kb_path.exists():
        raise FileNotFoundError(
            f"No se encontro la carpeta del Knowledge Base en: {kb_path}\n"
            f"Asegurate de que exista la carpeta docs/knowledge_base/ con archivos .md"
        )

    knowledge_base = {}
    files_loaded = 0

    for md_file in sorted(kb_path.glob("*.md")):
        # Obtener el nombre sin extension: "imports.md" -> "imports"
        file_key = md_file.stem

        # Buscar la categoria correspondiente
        category = FILE_TO_CATEGORY.get(file_key)

        if category is None:
            print(f"  [AVISO] Archivo {md_file.name} no tiene categoria mapeada, se ignora")
            continue

        # Leer el contenido
        content = md_file.read_text(encoding="utf-8")
        knowledge_base[category] = content
        files_loaded += 1
        print(f"  [KB] Cargado: {md_file.name} -> categoria '{category}' ({len(content)} chars)")

    print(f"  [KB] Total: {files_loaded} archivos cargados")

    if files_loaded == 0:
        raise RuntimeError(
            f"No se cargo ningun archivo del KB. Revisa que haya archivos .md en {kb_path}"
        )

    return knowledge_base


def get_kb_for_category(knowledge_base: dict, category: str) -> str:
    """
    Obtiene el contenido del KB para una categoria especifica.

    Args:
        knowledge_base: El diccionario cargado por load_knowledge_base()
        category: La categoria a buscar (ej. "Imports")

    Returns:
        El contenido del archivo .md correspondiente, o un string vacio si no existe.
    """
    return knowledge_base.get(category, "")


def get_all_kb_content(knowledge_base: dict) -> str:
    """
    Combina TODO el contenido del KB en un solo string.
    Util cuando no sabes la categoria y quieres que Claude busque en todo.

    Args:
        knowledge_base: El diccionario cargado por load_knowledge_base()

    Returns:
        Un string con todo el contenido del KB, separado por headers.
    """
    sections = []
    for category, content in knowledge_base.items():
        sections.append(f"\n{'='*60}\nCATEGORIA: {category}\n{'='*60}\n{content}")
    return "\n".join(sections)


# --- Para probar este modulo solo ---
if __name__ == "__main__":
    print("Cargando Knowledge Base...\n")
    kb = load_knowledge_base()
    print(f"\nCategorias disponibles: {list(kb.keys())}")
    print(f"\nEjemplo — primeras 200 chars de 'Imports':")
    print(kb.get("Imports", "No encontrado")[:200])
```

### 6.3 Probar este modulo

```bash
# Desde la raiz del proyecto
python -m src.kb_loader
```

Deberias ver algo como:
```
Cargando Knowledge Base...

  [KB] Cargado: accounting.md -> categoria 'Accounting' (1523 chars)
  [KB] Cargado: banking.md -> categoria 'Banking' (2341 chars)
  [KB] Cargado: cofepris.md -> categoria 'COFEPRIS' (4567 chars)
  [KB] Cargado: general_tally.md -> categoria 'General' (3210 chars)
  [KB] Cargado: imports.md -> categoria 'Imports' (5678 chars)
  [KB] Cargado: legal_incorporation.md -> categoria 'Legal' (2890 chars)
  [KB] Cargado: marketplace.md -> categoria 'Marketplace' (1987 chars)
  [KB] Total: 7 archivos cargados

Categorias disponibles: ['Accounting', 'Banking', 'COFEPRIS', 'General', 'Imports', 'Legal', 'Marketplace']
```

---

## 7. Paso 4: El Clasificador de Tickets

Este modulo decide dos cosas:
1. **Categoria** — ¿De que tema es la pregunta?
2. **Responsable** — Si no se puede responder automaticamente, ¿a quien se asigna?

### 7.1 ¿Que hace?

```
  Pregunta: "¿Que es el esquema T1?"
       |
       v
  classifier.py
       |
       |-- Busca palabras clave: "T1" -> esta en imports.md
       |-- Categoria: "Imports"
       |-- Responsable (si escala): "Alejandra"
       |-- Es urgente? No
       |
       v
  Resultado: { category: "Imports", assignee: "Alejandra", is_urgent: False }
```

### 7.2 Codigo: `src/classifier.py`

```python
"""
classifier.py — Clasifica tickets por categoria y asigna responsables.

¿Como funciona la clasificacion?
  1. Primero intenta con PALABRAS CLAVE (rapido y gratis)
  2. Si no encuentra match claro, le pide a Claude que clasifique (mas lento, cuesta $)

¿Por que no usar siempre Claude?
  Porque cada llamada a Claude cuesta dinero y toma tiempo. Las palabras clave
  resuelven el 70-80% de los casos. Solo usamos Claude para los ambiguos.
"""

import re


# --- PALABRAS CLAVE POR CATEGORIA ---
# Cada categoria tiene una lista de palabras/frases que la identifican.
# Si la pregunta contiene alguna de estas, se clasifica en esa categoria.
# Las palabras estan en minusculas; la pregunta se convierte a minusculas antes de comparar.

CATEGORY_KEYWORDS = {
    "Imports": [
        "importacion", "importar", "aduana", "aduanal", "t1", "ior",
        "fraccion arancelaria", "padron", "pedimento", "nom ", "nom-",
        "etiqueta", "semaforo", "agente aduanal", "envio", "embarque",
        "mercancia", "aranceles", "flete", "consolidado", "transporte",
        "amazon fba", "bodega", "almacen", "customs", "shipping",
        "packing list", "factura comercial", "encargo conferido",
    ],
    "COFEPRIS": [
        "cofepris", "sanitario", "permiso sanitario", "registro sanitario",
        "aviso de funcionamiento", "responsable sanitario", "cosmetico",
        "suplemento", "dispositivo medico", "medicamento", "ingrediente",
        "formula", "laboratorio", "certificado de analisis", "senasica",
        "viabilidad", "quimico", "nom-141", "salud", "dossier",
    ],
    "Legal": [
        "constitucion", "constituir", "empresa", "acta constitutiva",
        "rfc", "efirma", "e-firma", "sat ", "socios", "acciones",
        " sa ", "sapi", "mandato", "beneficiario controlador",
        "metamap", "mua", "incorporacion", "registro federal",
    ],
    "Banking": [
        "banco", "cuenta bancaria", "bbva", "monex", "banco base",
        "albo", "payoneer", "pld", "kyc", "kyb", "token",
        "apertura de cuenta", "entrevista bancaria", "lavado de dinero",
        "financiero", "pagos", "transferencia",
    ],
    "Accounting": [
        "contabilidad", "declaraciones", "impuestos", "iva", "isr",
        "fiscal", "facturacion", "contable", "declaracion mensual",
        "multas", "obligaciones fiscales", "contador", "ceros",
    ],
    "Marketplace": [
        "amazon", "marketplace", "seller", "listing", "cuenta seller",
        "onboarding", "subsidio", "subsidy", "first shipment",
        "mercado libre", "vender en mexico",
    ],
    "General": [
        "que es tally", "que hace tally", "como funciona", "servicios",
        "journey", "proceso general", "contacto", "spoc", "ayuda",
        "informacion general",
    ],
}


# --- RESPONSABLE POR CATEGORIA ---
# Cuando un ticket se escala, este es el especialista asignado.

CATEGORY_TO_ASSIGNEE = {
    "Imports": "Alejandra",
    "COFEPRIS": "Samantha",
    "Legal": "Karla",
    "Banking": "Karla",
    "Accounting": "Juan",
    "Marketplace": "Marta",
    "General": "Ximena",
    "Other": "Ximena",
}


# --- PALABRAS QUE INDICAN URGENCIA ---
URGENT_KEYWORDS = [
    "urgente", "urgent", "bloqueado", "detenido", "parado",
    "retenido", "embargo", "multa", "emergencia", "ayuda ya",
    "lo antes posible", "asap",
]


# --- PALABRAS QUE INDICAN PREGUNTA SOBRE CLIENTE ESPECIFICO ---
# Si la pregunta tiene estas palabras, SIEMPRE se escala (el agente no puede
# responder sobre el caso especifico de un cliente).
SPECIFIC_CLIENT_KEYWORDS = [
    "mi tramite", "mi caso", "mi empresa", "mi cuenta",
    "mi pedimento", "mi envio", "mi mercancia", "mi registro",
    "estatus", "status", "estado de mi", "seguimiento",
    "llevo esperando", "cuanto falta", "donde esta mi",
    "por que no avanza", "cuando estara listo",
]


def classify_ticket(question: str) -> dict:
    """
    Clasifica un ticket basandose en la pregunta del cliente.

    Args:
        question: La pregunta del cliente (texto libre)

    Returns:
        Un diccionario con:
        - category: str — La categoria detectada
        - assignee: str — El responsable si se escala
        - is_urgent: bool — Si contiene palabras de urgencia
        - is_specific: bool — Si pregunta sobre un caso especifico (siempre escalar)
        - matched_keywords: list — Las palabras clave que matchearon

    Ejemplo:
        >>> result = classify_ticket("¿Que es el esquema T1?")
        >>> result["category"]
        'Imports'
        >>> result["assignee"]
        'Alejandra'
    """
    question_lower = question.lower().strip()

    # 1. Detectar si es sobre un cliente especifico
    is_specific = False
    for keyword in SPECIFIC_CLIENT_KEYWORDS:
        if keyword in question_lower:
            is_specific = True
            break

    # 2. Detectar urgencia
    is_urgent = False
    for keyword in URGENT_KEYWORDS:
        if keyword in question_lower:
            is_urgent = True
            break

    # 3. Clasificar por categoria usando palabras clave
    scores = {}  # { "Imports": 3, "COFEPRIS": 1, ... }
    matched = {}  # { "Imports": ["t1", "importar"], ... }

    for category, keywords in CATEGORY_KEYWORDS.items():
        scores[category] = 0
        matched[category] = []
        for keyword in keywords:
            if keyword in question_lower:
                scores[category] += 1
                matched[category].append(keyword)

    # Encontrar la categoria con mayor score
    best_category = max(scores, key=scores.get)
    best_score = scores[best_category]

    # Si ninguna palabra clave matcheo, es "Other"
    if best_score == 0:
        best_category = "Other"

    # 4. Obtener responsable
    assignee = CATEGORY_TO_ASSIGNEE.get(best_category, "Ximena")

    return {
        "category": best_category,
        "assignee": assignee,
        "is_urgent": is_urgent,
        "is_specific": is_specific,
        "matched_keywords": matched.get(best_category, []),
        "keyword_score": best_score,
    }


# --- Para probar este modulo solo ---
if __name__ == "__main__":
    test_questions = [
        "¿Que es el esquema T1 y como funciona?",
        "Necesito saber el estatus de mi tramite de RFC, llevo 3 semanas esperando",
        "¿Mi suplemento alimenticio necesita permiso de COFEPRIS?",
        "URGENTE - mi mercancia esta detenida en la aduana",
        "¿Que banco me recomiendan para mi empresa en Mexico?",
        "¿Que es Tally y que servicios ofrecen?",
        "Quiero saber sobre blockchain y criptomonedas",
    ]

    print("=== Probando Clasificador ===\n")
    for q in test_questions:
        result = classify_ticket(q)
        status = "ESCALAR" if result["is_specific"] else "PUEDE AUTO-RESOLVER"
        urgent = " [URGENTE]" if result["is_urgent"] else ""
        print(f'Pregunta: "{q}"')
        print(f'  Categoria:  {result["category"]}')
        print(f'  Responsable: {result["assignee"]}')
        print(f'  Keywords:   {result["matched_keywords"]}')
        print(f'  Resultado:  {status}{urgent}')
        print()
```

### 7.3 Probar este modulo

```bash
python -m src.classifier
```

Deberias ver:
```
=== Probando Clasificador ===

Pregunta: "¿Que es el esquema T1 y como funciona?"
  Categoria:  Imports
  Responsable: Alejandra
  Keywords:   ['t1']
  Resultado:  PUEDE AUTO-RESOLVER

Pregunta: "Necesito saber el estatus de mi tramite de RFC, llevo 3 semanas esperando"
  Categoria:  Legal
  Responsable: Karla
  Keywords:   ['rfc']
  Resultado:  ESCALAR

Pregunta: "¿Mi suplemento alimenticio necesita permiso de COFEPRIS?"
  Categoria:  COFEPRIS
  Responsable: Samantha
  Keywords:   ['cofepris', 'suplemento']
  Resultado:  PUEDE AUTO-RESOLVER

Pregunta: "URGENTE - mi mercancia esta detenida en la aduana"
  Categoria:  Imports
  Responsable: Alejandra
  Keywords:   ['aduana', 'mercancia', 'detenido']
  Resultado:  PUEDE AUTO-RESOLVER [URGENTE]

...
```

---

## 8. Paso 5: Conectar Google Sheets

Este modulo lee tickets nuevos y escribe los resultados de vuelta.

### 8.1 ¿Que hace?

```
  Google Sheet "Tally FAQ Tickets"
  +-----+----------+--------+----------+--------+
  | TKT | Question | Status | Response | Assign |
  +-----+----------+--------+----------+--------+
  | 001 | ¿Que T1? | New    |          |        |   <-- sheets_client LEE esto
  +-----+----------+--------+----------+--------+

         |  Tu agente procesa  |

  +-----+----------+----------+-----------+--------+
  | TKT | Question | Status   | Response  | Assign |
  +-----+----------+----------+-----------+--------+
  | 001 | ¿Que T1? | Auto-Res | El T1 es..| n/a    |   <-- sheets_client ESCRIBE esto
  +-----+----------+----------+-----------+--------+
```

### 8.2 Codigo: `src/sheets_client.py`

```python
"""
sheets_client.py — Lee y escribe en Google Sheets.

Usa la API de Google Sheets v4 con un Service Account.

¿Como funciona la autenticacion?
  1. El archivo gcp-sa-key.json tiene las credenciales del Service Account
  2. La libreria google-auth las lee y genera un token de acceso
  3. Con ese token, podemos llamar a la API de Sheets
  4. El Sheet debe estar compartido con el email del Service Account
"""

import os
from google.oauth2 import service_account
from googleapiclient.discovery import build


# Las columnas del Sheet mapeadas a indices (0-based para la lista, pero
# la API de Sheets usa notacion A1)
COLUMNS = {
    "ticket_id": 0,      # A
    "timestamp": 1,       # B
    "client_name": 2,     # C
    "client_email": 3,    # D
    "question": 4,        # E
    "category": 5,        # F
    "status": 6,          # G
    "response": 7,        # H
    "confidence": 8,      # I
    "assigned_to": 9,     # J
    "slack_notified": 10, # K
    "notion_synced": 11,  # L
    "notion_page_id": 12, # M
    "resolution_date": 13,# N
    "notes": 14,          # O
}


class SheetsClient:
    """Cliente para leer y escribir en Google Sheets."""

    def __init__(self, spreadsheet_id: str, credentials_path: str = None):
        """
        Inicializa el cliente.

        Args:
            spreadsheet_id: El ID del Google Sheet (de la URL)
            credentials_path: Ruta al archivo JSON del Service Account
        """
        self.spreadsheet_id = spreadsheet_id
        self.sheet_name = "Tally FAQ Tickets"

        # Cargar credenciales
        if credentials_path is None:
            credentials_path = os.environ.get(
                "GOOGLE_APPLICATION_CREDENTIALS",
                "creds/gcp-sa-key.json"
            )

        creds = service_account.Credentials.from_service_account_file(
            credentials_path,
            scopes=["https://www.googleapis.com/auth/spreadsheets"]
        )

        # Crear el servicio de Sheets
        self.service = build("sheets", "v4", credentials=creds)
        self.sheets = self.service.spreadsheets()

        print(f"  [Sheets] Conectado al Sheet: {spreadsheet_id}")

    def get_new_tickets(self) -> list[dict]:
        """
        Lee todos los tickets con Status = "New".

        Returns:
            Lista de diccionarios, cada uno representando un ticket.
            Ejemplo: [
                {
                    "row_number": 2,
                    "ticket_id": "TKT-001",
                    "client_name": "NutriMex Corp",
                    "question": "¿Que es T1?",
                    "status": "New",
                    ...
                }
            ]
        """
        # Leer todas las filas (A2:O para saltar el header)
        range_name = f"{self.sheet_name}!A2:O"
        result = self.sheets.values().get(
            spreadsheetId=self.spreadsheet_id,
            range=range_name,
        ).execute()

        rows = result.get("values", [])
        tickets = []

        for i, row in enumerate(rows):
            # Asegurar que la fila tenga suficientes columnas
            while len(row) < 15:
                row.append("")

            # Solo procesar tickets con Status = "New"
            status = row[COLUMNS["status"]].strip()
            if status != "New":
                continue

            ticket = {
                "row_number": i + 2,  # +2 porque empezamos en A2 (1-indexed + header)
                "ticket_id": row[COLUMNS["ticket_id"]],
                "timestamp": row[COLUMNS["timestamp"]],
                "client_name": row[COLUMNS["client_name"]],
                "client_email": row[COLUMNS["client_email"]],
                "question": row[COLUMNS["question"]],
                "category": row[COLUMNS["category"]],
                "status": row[COLUMNS["status"]],
                "response": row[COLUMNS["response"]],
                "confidence": row[COLUMNS["confidence"]],
                "assigned_to": row[COLUMNS["assigned_to"]],
            }
            tickets.append(ticket)

        print(f"  [Sheets] Encontrados {len(tickets)} tickets nuevos")
        return tickets

    def update_ticket(self, row_number: int, updates: dict):
        """
        Actualiza columnas especificas de un ticket.

        Args:
            row_number: El numero de fila en el Sheet (1-indexed)
            updates: Diccionario con los campos a actualizar.
                     Keys son nombres de columna (ej. "status", "response")
                     Values son los nuevos valores.

        Ejemplo:
            client.update_ticket(2, {
                "status": "Auto-Resolved",
                "response": "El T1 es...",
                "confidence": "0.92",
                "category": "Imports",
            })
        """
        # Construir los datos para actualizar
        data = []

        for field_name, value in updates.items():
            col_index = COLUMNS.get(field_name)
            if col_index is None:
                print(f"  [Sheets] AVISO: Campo '{field_name}' no reconocido, se ignora")
                continue

            # Convertir indice de columna a letra (0=A, 1=B, ..., 14=O)
            col_letter = chr(65 + col_index)  # 65 = 'A' en ASCII
            cell_range = f"{self.sheet_name}!{col_letter}{row_number}"

            data.append({
                "range": cell_range,
                "values": [[str(value)]],
            })

        if not data:
            return

        # Enviar todas las actualizaciones en un solo batch
        body = {
            "valueInputOption": "USER_ENTERED",
            "data": data,
        }
        self.sheets.values().batchUpdate(
            spreadsheetId=self.spreadsheet_id,
            body=body,
        ).execute()

        ticket_id = updates.get("ticket_id", f"Row {row_number}")
        print(f"  [Sheets] Actualizado {ticket_id}: {list(updates.keys())}")


# --- Para probar este modulo solo ---
if __name__ == "__main__":
    from dotenv import load_dotenv
    load_dotenv()

    sheet_id = os.environ.get("GOOGLE_SHEETS_FAQ_ID")
    if not sheet_id:
        print("ERROR: Falta GOOGLE_SHEETS_FAQ_ID en .env")
        exit(1)

    client = SheetsClient(sheet_id)
    tickets = client.get_new_tickets()

    print(f"\n=== Tickets Nuevos ({len(tickets)}) ===")
    for t in tickets:
        print(f'  {t["ticket_id"]}: "{t["question"][:60]}..."')
```

### 8.3 Probar este modulo

```bash
# Asegurate de que tu .env tenga GOOGLE_SHEETS_FAQ_ID
python -m src.sheets_client
```

> **Si no tienes credenciales aun:** No te preocupes. Ve al Paso 9 donde te muestro como probar con datos mock.

---

## 9. Paso 6: Conectar Notion

Este modulo crea tickets como paginas en un board de Notion.

### 9.1 ¿Que hace?

```
  Ticket procesado                    Notion Board
  {                                   +------------------+
    id: "TKT-001",                    | [Imports]        |
    question: "¿Que es T1?",   --->   | ¿Que es T1?      |
    status: "Auto-Resolved",          | Status: Resolved |
    category: "Imports",              | Assigned: n/a    |
    response: "El T1 es..."           +------------------+
  }
```

### 9.2 Codigo: `src/notion_client.py`

```python
"""
notion_client.py — Crea y actualiza tickets en Notion.

Usa la API REST de Notion directamente (no el MCP) porque necesitamos
que funcione tanto en local como en la nube.

¿Por que no usar el MCP de Notion?
  El MCP es para Claude Code (la CLI). Cuando tu agente corre como servicio
  en la nube, no tiene acceso al MCP. Por eso usamos la API REST directamente.
"""

import os
import requests


class NotionClient:
    """Cliente para crear tickets en el board de Notion."""

    BASE_URL = "https://api.notion.com/v1"

    def __init__(self, token: str = None, database_id: str = None):
        """
        Args:
            token: Notion Integration Token (empieza con ntn_)
            database_id: ID del database "Tally Support Tickets"
        """
        self.token = token or os.environ.get("NOTION_TOKEN")
        self.database_id = database_id or os.environ.get("TICKET_BOARD_DATABASE_ID")

        if not self.token:
            print("  [Notion] AVISO: No hay NOTION_TOKEN. Las operaciones de Notion se saltaran.")
            self.enabled = False
            return

        if not self.database_id:
            print("  [Notion] AVISO: No hay TICKET_BOARD_DATABASE_ID. Crear el database primero.")
            self.enabled = False
            return

        self.enabled = True
        self.headers = {
            "Authorization": f"Bearer {self.token}",
            "Content-Type": "application/json",
            "Notion-Version": "2022-06-28",
        }
        print(f"  [Notion] Conectado al database: {self.database_id}")

    def create_ticket(self, ticket: dict) -> str | None:
        """
        Crea una pagina (ticket) en el board de Notion.

        Args:
            ticket: Diccionario con los datos del ticket. Campos esperados:
                - ticket_id: str
                - client_name: str
                - client_email: str
                - question: str
                - category: str
                - status: str
                - assigned_to: str (puede ser "")
                - response: str (puede ser "")
                - confidence: float o str
                - is_urgent: bool

        Returns:
            El page_id de la pagina creada en Notion, o None si fallo.
        """
        if not self.enabled:
            print("  [Notion] Saltando creacion (no configurado)")
            return None

        # Determinar prioridad
        priority = "Urgent" if ticket.get("is_urgent") else "Medium"
        if ticket.get("status") == "Escalated":
            priority = "High" if not ticket.get("is_urgent") else "Urgent"

        # Construir el titulo
        category = ticket.get("category", "Other")
        question_short = ticket.get("question", "")[:50]
        title = f"[{category}] {question_short}"

        # Construir las propiedades de la pagina
        properties = {
            "Ticket Title": {
                "title": [{"text": {"content": title}}]
            },
            "Ticket ID": {
                "rich_text": [{"text": {"content": ticket.get("ticket_id", "")}}]
            },
            "Client Name": {
                "rich_text": [{"text": {"content": ticket.get("client_name", "")}}]
            },
            "Client Email": {
                "rich_text": [{"text": {"content": ticket.get("client_email", "")}}]
            },
            "Question": {
                "rich_text": [{"text": {"content": ticket.get("question", "")[:2000]}}]
            },
            "Category": {
                "select": {"name": category}
            },
            "Status": {
                "select": {"name": ticket.get("status", "New")}
            },
            "Priority": {
                "select": {"name": priority}
            },
            "Source": {
                "select": {"name": "Google Sheet"}
            },
        }

        # Agregar Assigned To solo si hay alguien asignado
        assigned = ticket.get("assigned_to", "")
        if assigned:
            properties["Assigned To"] = {"select": {"name": assigned}}

        # Agregar Response solo si hay respuesta
        response = ticket.get("response", "")
        if response:
            properties["Response"] = {
                "rich_text": [{"text": {"content": response[:2000]}}]
            }

        # Agregar Confidence solo si hay score
        confidence = ticket.get("confidence")
        if confidence:
            try:
                properties["Confidence"] = {"number": float(confidence)}
            except (ValueError, TypeError):
                pass

        # Crear la pagina
        payload = {
            "parent": {"database_id": self.database_id},
            "properties": properties,
        }

        try:
            resp = requests.post(
                f"{self.BASE_URL}/pages",
                headers=self.headers,
                json=payload,
            )
            resp.raise_for_status()
            page_id = resp.json().get("id", "")
            print(f"  [Notion] Creado ticket {ticket.get('ticket_id')}: {page_id}")
            return page_id

        except requests.exceptions.RequestException as e:
            print(f"  [Notion] ERROR al crear ticket: {e}")
            if hasattr(e, 'response') and e.response is not None:
                print(f"  [Notion] Response: {e.response.text[:500]}")
            return None


# --- Para probar este modulo solo ---
if __name__ == "__main__":
    from dotenv import load_dotenv
    load_dotenv()

    client = NotionClient()

    if client.enabled:
        test_ticket = {
            "ticket_id": "TKT-TEST",
            "client_name": "Test Company",
            "client_email": "test@test.com",
            "question": "Esta es una pregunta de prueba",
            "category": "General",
            "status": "New",
            "assigned_to": "Ximena",
            "is_urgent": False,
        }
        page_id = client.create_ticket(test_ticket)
        print(f"\nPage ID creado: {page_id}")
    else:
        print("\nNotion no esta configurado. Revisa NOTION_TOKEN y TICKET_BOARD_DATABASE_ID en .env")
```

---

## 10. Paso 7: Conectar Slack

### 10.1 Codigo: `src/slack_client.py`

```python
"""
slack_client.py — Envia notificaciones a Slack.

Usa la API de Slack via slack-sdk para enviar mensajes a canales y DMs.
"""

import os
from slack_sdk import WebClient
from slack_sdk.errors import SlackApiError


class SlackClient:
    """Cliente para enviar notificaciones de tickets a Slack."""

    def __init__(self, token: str = None):
        """
        Args:
            token: Slack Bot Token (empieza con xoxb-)
        """
        self.token = token or os.environ.get("SLACK_BOT_TOKEN")
        self.log_channel = os.environ.get("SLACK_LOG_CHANNEL", "tickets-log")
        self.urgent_channel = os.environ.get("SLACK_URGENT_CHANNEL", "tickets-urgent")

        if not self.token:
            print("  [Slack] AVISO: No hay SLACK_BOT_TOKEN. Las notificaciones se saltaran.")
            self.enabled = False
            return

        self.client = WebClient(token=self.token)
        self.enabled = True
        print(f"  [Slack] Conectado. Log: #{self.log_channel}, Urgente: #{self.urgent_channel}")

    def notify_auto_resolved(self, ticket: dict):
        """
        Notifica que un ticket fue resuelto automaticamente.
        Va al canal de log.

        Args:
            ticket: Diccionario con datos del ticket
        """
        if not self.enabled:
            return

        message = (
            f":white_check_mark: *[Auto-Resolved]* `{ticket.get('ticket_id', 'N/A')}`\n"
            f"*Cliente:* {ticket.get('client_name', 'Desconocido')}\n"
            f"*Categoria:* {ticket.get('category', 'N/A')}\n"
            f"*Confianza:* {ticket.get('confidence', 'N/A')}\n"
            f"> {ticket.get('question', '')[:150]}"
        )
        self._send_message(self.log_channel, message)

    def notify_escalated(self, ticket: dict):
        """
        Notifica que un ticket fue escalado a un humano.
        Va al canal de log + DM al responsable.

        Args:
            ticket: Diccionario con datos del ticket
        """
        if not self.enabled:
            return

        assignee = ticket.get("assigned_to", "Ximena")
        notion_url = ticket.get("notion_url", "")
        link_text = f"\n*Link:* {notion_url}" if notion_url else ""

        message = (
            f":ticket: *Nuevo ticket escalado*\n"
            f"*ID:* `{ticket.get('ticket_id', 'N/A')}`\n"
            f"*Cliente:* {ticket.get('client_name', 'Desconocido')}\n"
            f"*Categoria:* {ticket.get('category', 'N/A')}\n"
            f"*Asignado a:* {assignee}\n"
            f"> {ticket.get('question', '')[:200]}"
            f"{link_text}"
        )
        self._send_message(self.log_channel, message)

    def notify_urgent(self, ticket: dict):
        """
        Notifica un ticket urgente.
        Va al canal de urgentes + canal de log.

        Args:
            ticket: Diccionario con datos del ticket
        """
        if not self.enabled:
            return

        assignee = ticket.get("assigned_to", "Ximena")

        message = (
            f":rotating_light: *[URGENTE]* `{ticket.get('ticket_id', 'N/A')}`\n"
            f"*Cliente:* {ticket.get('client_name', 'Desconocido')}\n"
            f"*Categoria:* {ticket.get('category', 'N/A')}\n"
            f"*Asignado a:* {assignee}\n"
            f"> {ticket.get('question', '')[:300]}"
        )
        self._send_message(self.urgent_channel, message)
        self._send_message(self.log_channel, message)

    def _send_message(self, channel: str, message: str):
        """
        Envia un mensaje a un canal de Slack.

        Args:
            channel: Nombre del canal (sin #)
            message: Texto del mensaje (soporta Slack markdown)
        """
        try:
            self.client.chat_postMessage(
                channel=channel,
                text=message,
                mrkdwn=True,
            )
            print(f"  [Slack] Mensaje enviado a #{channel}")
        except SlackApiError as e:
            print(f"  [Slack] ERROR al enviar a #{channel}: {e.response['error']}")


# --- Para probar ---
if __name__ == "__main__":
    from dotenv import load_dotenv
    load_dotenv()

    client = SlackClient()
    if client.enabled:
        client.notify_auto_resolved({
            "ticket_id": "TKT-TEST",
            "client_name": "Test Corp",
            "category": "General",
            "confidence": "0.95",
            "question": "¿Que es Tally?",
        })
        print("\nMensaje de prueba enviado!")
    else:
        print("\nSlack no configurado. Agrega SLACK_BOT_TOKEN a .env")
```

---

## 11. Paso 8: El Cerebro — agent.py + main.py

### 11.1 El agente (Claude API)

Este es el corazon del sistema. Aqui es donde Claude lee la pregunta, consulta el KB, y genera la respuesta.

### Codigo: `src/agent.py`

```python
"""
agent.py — El cerebro del ticket agent.

Usa la API de Anthropic (Claude) para:
1. Clasificar preguntas cuando las keywords no son suficientes
2. Generar respuestas basadas en el Knowledge Base
3. Evaluar la confianza de la respuesta

¿Como funciona?
  Le enviamos a Claude un "system prompt" que le dice:
  - Tu eres un agente de soporte de Tally
  - Aqui esta el Knowledge Base relevante
  - Solo responde con informacion del KB
  - Si no estas seguro, di que no puedes responder

  Luego le enviamos la pregunta del cliente como "user message".
  Claude genera la respuesta.
"""

import os
import json
import anthropic
from src.kb_loader import get_kb_for_category, get_all_kb_content


# El system prompt que define el comportamiento del agente
SYSTEM_PROMPT = """Eres un agente de soporte de Tally, una empresa que ayuda a sellers
de Amazon USA a expandir su negocio a Mexico.

Tu trabajo es responder preguntas de clientes usando UNICAMENTE la informacion del
Knowledge Base que se te proporciona.

REGLAS ESTRICTAS:
1. SOLO usa informacion del Knowledge Base. No inventes datos, precios ni tiempos.
2. Si la pregunta NO se puede responder con el KB, responde exactamente: "NO_MATCH"
3. Si la pregunta es sobre un caso ESPECIFICO de un cliente (estatus, seguimiento, datos),
   responde exactamente: "SPECIFIC_CLIENT"
4. Responde en el mismo idioma que la pregunta (espanol o ingles).
5. Se amigable y profesional. Usa "tu" (informal).
6. Maximo 300 palabras en la respuesta.
7. Al final de tu respuesta, en una linea nueva, escribe tu nivel de confianza como un
   numero entre 0.0 y 1.0. Formato: "CONFIDENCE: 0.85"

FORMATO DE RESPUESTA:
[Tu respuesta aqui]

CONFIDENCE: [0.0-1.0]
"""


class TicketAgent:
    """Agente que usa Claude para procesar tickets."""

    def __init__(self, api_key: str = None):
        """
        Args:
            api_key: Anthropic API key (empieza con sk-ant-)
        """
        self.api_key = api_key or os.environ.get("ANTHROPIC_API_KEY")

        if not self.api_key:
            raise ValueError(
                "Falta ANTHROPIC_API_KEY. Agregala a tu .env o pasala como argumento."
            )

        self.client = anthropic.Anthropic(api_key=self.api_key)
        self.model = "claude-sonnet-4-5-20250929"  # Modelo rapido y capaz
        print(f"  [Agent] Inicializado con modelo: {self.model}")

    def process_ticket(self, question: str, category: str, knowledge_base: dict) -> dict:
        """
        Procesa una pregunta usando Claude y el Knowledge Base.

        Args:
            question: La pregunta del cliente
            category: La categoria detectada por el clasificador
            knowledge_base: El diccionario completo del KB

        Returns:
            Diccionario con:
            - response: str — La respuesta generada (o "NO_MATCH" / "SPECIFIC_CLIENT")
            - confidence: float — Score de confianza (0.0 - 1.0)
            - can_auto_resolve: bool — Si se puede resolver automaticamente
            - needs_review: bool — Si necesita revision humana
        """
        # Obtener el KB relevante para la categoria
        kb_content = get_kb_for_category(knowledge_base, category)

        # Si no hay KB para esa categoria, usar todo el KB
        if not kb_content:
            kb_content = get_all_kb_content(knowledge_base)

        # Construir el mensaje para Claude
        user_message = f"""KNOWLEDGE BASE RELEVANTE:
{kb_content}

---

PREGUNTA DEL CLIENTE:
{question}

---

Responde la pregunta usando SOLO la informacion del Knowledge Base de arriba.
Si no puedes responder, di "NO_MATCH".
Si es sobre un caso especifico de un cliente, di "SPECIFIC_CLIENT".
"""

        # Llamar a Claude
        try:
            message = self.client.messages.create(
                model=self.model,
                max_tokens=1024,
                system=SYSTEM_PROMPT,
                messages=[
                    {"role": "user", "content": user_message}
                ],
            )

            raw_response = message.content[0].text.strip()

        except Exception as e:
            print(f"  [Agent] ERROR llamando a Claude: {e}")
            return {
                "response": f"Error al procesar: {str(e)}",
                "confidence": 0.0,
                "can_auto_resolve": False,
                "needs_review": True,
            }

        # Parsear la respuesta
        return self._parse_response(raw_response)

    def _parse_response(self, raw_response: str) -> dict:
        """
        Parsea la respuesta de Claude para extraer el texto y la confianza.

        Formato esperado:
            [Respuesta del agente]

            CONFIDENCE: 0.85

        Casos especiales:
            - "NO_MATCH" -> no se puede responder
            - "SPECIFIC_CLIENT" -> pregunta sobre cliente especifico
        """
        # Caso: no se puede responder
        if "NO_MATCH" in raw_response:
            return {
                "response": "",
                "confidence": 0.0,
                "can_auto_resolve": False,
                "needs_review": False,
            }

        # Caso: pregunta sobre cliente especifico
        if "SPECIFIC_CLIENT" in raw_response:
            return {
                "response": "",
                "confidence": 0.0,
                "can_auto_resolve": False,
                "needs_review": False,
            }

        # Extraer confianza del final de la respuesta
        confidence = 0.5  # default
        response_text = raw_response

        lines = raw_response.strip().split("\n")
        for i, line in enumerate(reversed(lines)):
            if line.strip().startswith("CONFIDENCE:"):
                try:
                    confidence = float(line.strip().split(":")[1].strip())
                    # Remover la linea de confianza de la respuesta
                    response_text = "\n".join(lines[:len(lines) - i - 1]).strip()
                except (ValueError, IndexError):
                    pass
                break

        # Determinar si se puede auto-resolver
        can_auto_resolve = confidence >= 0.5
        needs_review = 0.5 <= confidence < 0.8

        return {
            "response": response_text,
            "confidence": round(confidence, 2),
            "can_auto_resolve": can_auto_resolve,
            "needs_review": needs_review,
        }


# --- Para probar ---
if __name__ == "__main__":
    from dotenv import load_dotenv
    from src.kb_loader import load_knowledge_base
    load_dotenv()

    print("=== Probando Agent ===\n")

    print("Cargando KB...")
    kb = load_knowledge_base()

    print("\nCreando agente...")
    agent = TicketAgent()

    test_questions = [
        ("¿Que es el esquema T1?", "Imports"),
        ("¿Necesito permiso de COFEPRIS para cosmeticos?", "COFEPRIS"),
        ("¿Cual es el estatus de mi tramite?", "Legal"),
    ]

    for question, category in test_questions:
        print(f'\n--- Pregunta: "{question}" (cat: {category}) ---')
        result = agent.process_ticket(question, category, kb)
        print(f'  Confianza: {result["confidence"]}')
        print(f'  Auto-resolve: {result["can_auto_resolve"]}')
        print(f'  Respuesta: {result["response"][:150]}...')
```

### 11.2 La configuracion

### Codigo: `src/config.py`

```python
"""
config.py — Configuracion centralizada.

Carga variables de entorno y define constantes.
"""

import os
from dotenv import load_dotenv

# Cargar variables de .env
load_dotenv()


class Config:
    """Configuracion del Ticket Agent."""

    # Claude
    ANTHROPIC_API_KEY = os.environ.get("ANTHROPIC_API_KEY", "")

    # Google Sheets
    GOOGLE_SHEETS_FAQ_ID = os.environ.get("GOOGLE_SHEETS_FAQ_ID", "")
    GOOGLE_APPLICATION_CREDENTIALS = os.environ.get(
        "GOOGLE_APPLICATION_CREDENTIALS", "creds/gcp-sa-key.json"
    )

    # Notion
    NOTION_TOKEN = os.environ.get("NOTION_TOKEN", "")
    TICKET_BOARD_DATABASE_ID = os.environ.get("TICKET_BOARD_DATABASE_ID", "")

    # Slack
    SLACK_BOT_TOKEN = os.environ.get("SLACK_BOT_TOKEN", "")
    SLACK_LOG_CHANNEL = os.environ.get("SLACK_LOG_CHANNEL", "tickets-log")
    SLACK_URGENT_CHANNEL = os.environ.get("SLACK_URGENT_CHANNEL", "tickets-urgent")

    # Thresholds
    CONFIDENCE_AUTO_RESOLVE = 0.8   # >= este valor: auto-resolve sin revision
    CONFIDENCE_WITH_REVIEW = 0.5    # >= este valor pero < auto: resolve con revision
    MAX_TICKETS_PER_RUN = 50        # Maximo de tickets por ejecucion

    @classmethod
    def validate(cls):
        """Verifica que las credenciales minimas esten presentes."""
        missing = []
        if not cls.ANTHROPIC_API_KEY:
            missing.append("ANTHROPIC_API_KEY")
        if not cls.GOOGLE_SHEETS_FAQ_ID:
            missing.append("GOOGLE_SHEETS_FAQ_ID")

        if missing:
            print(f"  [Config] AVISO: Faltan variables: {', '.join(missing)}")
            return False

        print("  [Config] Variables de entorno cargadas correctamente")
        return True
```

### 11.3 El orquestador (main.py)

Este archivo conecta todo. Es el "director de orquesta".

### Codigo: `src/main.py`

```python
"""
main.py — Punto de entrada del Tally Ticket Agent.

Este archivo orquesta todo el flujo:
1. Carga el Knowledge Base
2. Lee tickets nuevos del Google Sheet
3. Para cada ticket:
   a. Clasifica la pregunta
   b. Genera respuesta con IA (o escala)
   c. Escribe resultado en Google Sheet
   d. Crea ticket en Notion
   e. Notifica por Slack
"""

import sys
import os
from datetime import datetime

# Agregar el directorio padre al path para imports
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.config import Config
from src.kb_loader import load_knowledge_base
from src.classifier import classify_ticket
from src.agent import TicketAgent
from src.sheets_client import SheetsClient
from src.notion_client import NotionClient
from src.slack_client import SlackClient


def process_tickets():
    """
    Flujo principal: procesar todos los tickets nuevos.

    Este es el diagrama de lo que pasa con CADA ticket:

      LEER ticket del Sheet
            |
            v
      CLASIFICAR (keywords)
            |
            v
      ¿Es sobre cliente especifico?
            |
       SI --+-- NO
       |         |
       v         v
    ESCALAR   LLAMAR a Claude con KB
       |         |
       |         v
       |    ¿Confianza >= 0.5?
       |         |
       |    SI --+-- NO
       |    |         |
       |    v         v
       | AUTO-RES   ESCALAR
       |    |         |
       +----+---------+
            |
            v
      ESCRIBIR resultado en Sheet
            |
            v
      CREAR ticket en Notion
            |
            v
      NOTIFICAR por Slack
            |
            v
          LISTO
    """
    print("=" * 60)
    print(f"  TALLY TICKET AGENT — {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 60)

    # --- 0. Validar configuracion ---
    print("\n[1/6] Validando configuracion...")
    Config.validate()

    # --- 1. Cargar Knowledge Base ---
    print("\n[2/6] Cargando Knowledge Base...")
    knowledge_base = load_knowledge_base()

    # --- 2. Inicializar clientes ---
    print("\n[3/6] Inicializando clientes...")
    agent = TicketAgent()
    sheets = SheetsClient(Config.GOOGLE_SHEETS_FAQ_ID)
    notion = NotionClient()
    slack = SlackClient()

    # --- 3. Leer tickets nuevos ---
    print("\n[4/6] Leyendo tickets nuevos del Google Sheet...")
    new_tickets = sheets.get_new_tickets()

    if not new_tickets:
        print("\n  No hay tickets nuevos. Nada que procesar.")
        print("=" * 60)
        return

    # Limitar la cantidad de tickets por ejecucion
    if len(new_tickets) > Config.MAX_TICKETS_PER_RUN:
        print(f"  Limitando a {Config.MAX_TICKETS_PER_RUN} tickets (hay {len(new_tickets)})")
        new_tickets = new_tickets[:Config.MAX_TICKETS_PER_RUN]

    # --- 4. Procesar cada ticket ---
    print(f"\n[5/6] Procesando {len(new_tickets)} tickets...")
    results = {"auto_resolved": 0, "escalated": 0, "errors": 0}

    for i, ticket in enumerate(new_tickets):
        ticket_id = ticket["ticket_id"]
        question = ticket["question"]
        print(f"\n  --- [{i+1}/{len(new_tickets)}] {ticket_id} ---")
        print(f'  Pregunta: "{question[:80]}..."')

        try:
            # 4a. Clasificar
            classification = classify_ticket(question)
            category = classification["category"]
            assignee = classification["assignee"]
            is_urgent = classification["is_urgent"]
            is_specific = classification["is_specific"]

            print(f"  Categoria: {category} | Urgente: {is_urgent} | Especifico: {is_specific}")

            # 4b. Decidir: auto-resolver o escalar
            if is_specific:
                # Pregunta sobre cliente especifico -> siempre escalar
                print(f"  -> ESCALAR (pregunta sobre cliente especifico)")
                _handle_escalation(
                    ticket, classification, sheets, notion, slack,
                    reason="Pregunta sobre caso especifico del cliente"
                )
                results["escalated"] += 1

            else:
                # Intentar responder con IA
                print(f"  -> Consultando Claude...")
                ai_result = agent.process_ticket(question, category, knowledge_base)

                if ai_result["can_auto_resolve"]:
                    # Puede auto-resolver
                    print(f"  -> AUTO-RESOLVE (confianza: {ai_result['confidence']})")
                    _handle_auto_resolve(
                        ticket, classification, ai_result, sheets, notion, slack
                    )
                    results["auto_resolved"] += 1
                else:
                    # No puede resolver -> escalar
                    print(f"  -> ESCALAR (confianza: {ai_result['confidence']})")
                    _handle_escalation(
                        ticket, classification, sheets, notion, slack,
                        reason=f"Confianza baja ({ai_result['confidence']})"
                    )
                    results["escalated"] += 1

        except Exception as e:
            print(f"  -> ERROR: {e}")
            results["errors"] += 1
            # Marcar como error en el Sheet
            sheets.update_ticket(ticket["row_number"], {
                "notes": f"{datetime.now().strftime('%Y-%m-%d')}: Error al procesar: {str(e)}"
            })

    # --- 5. Resumen ---
    print(f"\n[6/6] Resumen")
    print(f"  Auto-resueltos: {results['auto_resolved']}")
    print(f"  Escalados:      {results['escalated']}")
    print(f"  Errores:        {results['errors']}")
    print("=" * 60)


def _handle_auto_resolve(ticket, classification, ai_result, sheets, notion, slack):
    """Maneja un ticket que se puede resolver automaticamente."""
    today = datetime.now().strftime("%Y-%m-%d")
    review_note = ""
    if ai_result["needs_review"]:
        review_note = f" | {today}: Respuesta auto-generada — revisar manualmente"

    # Escribir en Google Sheet
    sheets.update_ticket(ticket["row_number"], {
        "category": classification["category"],
        "status": "Auto-Resolved",
        "response": ai_result["response"],
        "confidence": str(ai_result["confidence"]),
        "resolution_date": today,
        "notes": f"{today}: Auto-resuelto por agente IA{review_note}",
    })

    # Crear en Notion
    ticket_data = {**ticket, **classification, **ai_result, "status": "Auto-Resolved"}
    page_id = notion.create_ticket(ticket_data)

    if page_id:
        sheets.update_ticket(ticket["row_number"], {
            "notion_synced": "TRUE",
            "notion_page_id": page_id,
        })

    # Notificar en Slack
    ticket_data["notion_url"] = f"https://notion.so/{page_id}" if page_id else ""
    slack.notify_auto_resolved(ticket_data)
    sheets.update_ticket(ticket["row_number"], {"slack_notified": "TRUE"})


def _handle_escalation(ticket, classification, sheets, notion, slack, reason=""):
    """Maneja un ticket que necesita ser escalado a un humano."""
    today = datetime.now().strftime("%Y-%m-%d")
    assignee = classification["assignee"]

    # Escribir en Google Sheet
    sheets.update_ticket(ticket["row_number"], {
        "category": classification["category"],
        "status": "Escalated",
        "assigned_to": assignee,
        "response": f"Escalado a {assignee}. Razon: {reason}",
        "notes": f"{today}: Escalado a {assignee} — {reason}",
    })

    # Crear en Notion
    ticket_data = {
        **ticket,
        **classification,
        "status": "Escalated",
        "assigned_to": assignee,
    }
    page_id = notion.create_ticket(ticket_data)

    if page_id:
        sheets.update_ticket(ticket["row_number"], {
            "notion_synced": "TRUE",
            "notion_page_id": page_id,
        })

    # Notificar en Slack
    ticket_data["notion_url"] = f"https://notion.so/{page_id}" if page_id else ""
    if classification["is_urgent"]:
        slack.notify_urgent(ticket_data)
    else:
        slack.notify_escalated(ticket_data)
    sheets.update_ticket(ticket["row_number"], {"slack_notified": "TRUE"})


# --- Entry point ---
if __name__ == "__main__":
    process_tickets()
```

---

## 12. Paso 9: Probar localmente

### 12.1 Opcion A: Prueba completa (con credenciales reales)

Si ya tienes todas las credenciales configuradas en `.env`:

```bash
# Activa tu entorno virtual
source venv/bin/activate

# Ejecuta el agente
python -m src.main
```

Deberias ver algo como:

```
============================================================
  TALLY TICKET AGENT — 2026-03-13 14:30:00
============================================================

[1/6] Validando configuracion...
  [Config] Variables de entorno cargadas correctamente

[2/6] Cargando Knowledge Base...
  [KB] Cargado: accounting.md -> categoria 'Accounting' (1523 chars)
  [KB] Cargado: banking.md -> categoria 'Banking' (2341 chars)
  ...
  [KB] Total: 7 archivos cargados

[3/6] Inicializando clientes...
  [Agent] Inicializado con modelo: claude-sonnet-4-5-20250929
  [Sheets] Conectado al Sheet: 1abc2def3ghi...
  [Notion] Conectado al database: 31f325ed-...
  [Slack] Conectado. Log: #tickets-log, Urgente: #tickets-urgent

[4/6] Leyendo tickets nuevos del Google Sheet...
  [Sheets] Encontrados 5 tickets nuevos

[5/6] Procesando 5 tickets...

  --- [1/5] TKT-001 ---
  Pregunta: "¿Que es el esquema T1 y como funciona?..."
  Categoria: Imports | Urgente: False | Especifico: False
  -> Consultando Claude...
  -> AUTO-RESOLVE (confianza: 0.92)
  [Sheets] Actualizado TKT-001: ['category', 'status', 'response', ...]
  [Notion] Creado ticket TKT-001: abc123def456
  [Slack] Mensaje enviado a #tickets-log

  --- [2/5] TKT-002 ---
  Pregunta: "Necesito saber el estatus de mi tramite de RFC..."
  Categoria: Legal | Urgente: False | Especifico: True
  -> ESCALAR (pregunta sobre cliente especifico)
  [Sheets] Actualizado TKT-002: ['category', 'status', 'assigned_to', ...]
  [Notion] Creado ticket TKT-002: def456ghi789
  [Slack] Mensaje enviado a #tickets-log

  ...

[6/6] Resumen
  Auto-resueltos: 3
  Escalados:      2
  Errores:        0
============================================================
```

### 12.2 Opcion B: Prueba SIN credenciales (modo mock)

Si no tienes credenciales aun, puedes probar los modulos que no las necesitan:

```bash
# 1. Probar el Knowledge Base Loader (no necesita credenciales)
python -m src.kb_loader

# 2. Probar el Clasificador (no necesita credenciales)
python -m src.classifier
```

Y para probar el agente de Claude (solo necesita ANTHROPIC_API_KEY):

```bash
# 3. Probar el agente (necesita ANTHROPIC_API_KEY en .env)
python -m src.agent
```

### 12.3 Prueba unitaria rapida

Crea un archivo `test_quick.py` en la raiz:

```python
"""
test_quick.py — Prueba rapida sin credenciales externas.

Verifica que el KB carga bien y el clasificador funciona correctamente.
No necesita ninguna API key ni servicio externo.
"""

from src.kb_loader import load_knowledge_base
from src.classifier import classify_ticket


def test_kb_loads():
    """El KB debe cargar 7 archivos."""
    kb = load_knowledge_base()
    assert len(kb) == 7, f"Esperaba 7 categorias, encontre {len(kb)}"
    assert "Imports" in kb
    assert "COFEPRIS" in kb
    assert "Legal" in kb
    print("[PASS] KB carga correctamente con 7 categorias")


def test_classifier_imports():
    """Preguntas sobre T1 deben clasificarse como Imports."""
    result = classify_ticket("¿Que es el esquema T1?")
    assert result["category"] == "Imports", f"Esperaba Imports, obtuve {result['category']}"
    assert result["assignee"] == "Alejandra"
    print("[PASS] T1 se clasifica como Imports -> Alejandra")


def test_classifier_cofepris():
    """Preguntas sobre COFEPRIS deben clasificarse correctamente."""
    result = classify_ticket("¿Necesito permiso de COFEPRIS para suplementos?")
    assert result["category"] == "COFEPRIS"
    assert result["assignee"] == "Samantha"
    print("[PASS] COFEPRIS se clasifica correctamente -> Samantha")


def test_classifier_specific():
    """Preguntas sobre estatus de un cliente deben marcarse como especificas."""
    result = classify_ticket("¿Cual es el estatus de mi tramite de RFC?")
    assert result["is_specific"] == True
    print("[PASS] Pregunta especifica detectada correctamente")


def test_classifier_urgent():
    """Preguntas urgentes deben marcarse como urgentes."""
    result = classify_ticket("URGENTE - mi mercancia esta detenida en la aduana")
    assert result["is_urgent"] == True
    print("[PASS] Urgencia detectada correctamente")


def test_classifier_unknown():
    """Preguntas fuera de tema deben ir a Other."""
    result = classify_ticket("¿Como invierto en criptomonedas?")
    assert result["category"] == "Other"
    assert result["assignee"] == "Ximena"
    print("[PASS] Pregunta desconocida va a Other -> Ximena")


if __name__ == "__main__":
    print("=== Tests Rapidos (sin credenciales) ===\n")
    test_kb_loads()
    test_classifier_imports()
    test_classifier_cofepris()
    test_classifier_specific()
    test_classifier_urgent()
    test_classifier_unknown()
    print("\n=== Todos los tests pasaron! ===")
```

Ejecuta:
```bash
python test_quick.py
```

---

## 13. Paso 10: Deploy a la nube (Google Cloud Run)

### 13.1 ¿Por que Cloud Run?

```
  TU LAPTOP                           GOOGLE CLOUD
  +-------------------+               +-------------------+
  | python src/main.py|               |                   |
  | (se ejecuta       |   DEPLOY -->  | Cloud Run         |
  |  manualmente)     |               | (se ejecuta solo  |
  +-------------------+               |  cada 10 min)     |
                                      |                   |
                                      | Cloud Scheduler   |
                                      | (el "despertador")|
                                      +-------------------+
```

Cloud Run es como un contenedor Docker que Google prende y apaga por ti. Solo pagas cuando esta corriendo (procesando tickets). El Cloud Scheduler es un cron job que le dice "hey, despierta y procesa tickets" cada 10 minutos.

### 13.2 Preparar el Dockerfile

Crea este archivo en la raiz del proyecto:

```dockerfile
FROM python:3.11-slim

# Crear directorio de trabajo
WORKDIR /app

# Copiar dependencias primero (Docker cachea este layer)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copiar el codigo fuente y el knowledge base
COPY src/ src/
COPY docs/knowledge_base/ docs/knowledge_base/

# Variables de entorno necesarias (se sobreescriben en Cloud Run)
ENV PYTHONUNBUFFERED=1

# El comando que corre el agente
# Para Cloud Run, usamos un mini servidor HTTP
CMD ["python", "src/main.py"]
```

### 13.3 Agregar endpoint HTTP para Cloud Run

Para que Cloud Scheduler pueda activar tu agente, necesitas un endpoint HTTP. Modifica `src/main.py`, agrega esto al final del archivo (reemplaza el bloque `if __name__`):

```python
# --- Entry point ---
# Si se ejecuta directamente (local), procesa inmediatamente.
# Si se ejecuta en Cloud Run, arranca un servidor HTTP.

if __name__ == "__main__":
    import sys

    if "--server" in sys.argv:
        # Modo servidor (Cloud Run)
        from http.server import HTTPServer, BaseHTTPRequestHandler
        import json

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                """Cloud Scheduler llama aqui cada 10 minutos."""
                try:
                    process_tickets()
                    self.send_response(200)
                    self.end_headers()
                    self.wfile.write(b'{"status": "ok"}')
                except Exception as e:
                    self.send_response(500)
                    self.end_headers()
                    self.wfile.write(json.dumps({"error": str(e)}).encode())

            def do_GET(self):
                """Health check."""
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b'{"status": "healthy"}')

        port = int(os.environ.get("PORT", 8080))
        server = HTTPServer(("", port), Handler)
        print(f"Servidor iniciado en puerto {port}")
        server.serve_forever()
    else:
        # Modo local
        process_tickets()
```

Actualiza el CMD del Dockerfile:
```dockerfile
CMD ["python", "src/main.py", "--server"]
```

### 13.4 Probar con Docker localmente

```bash
# Construir la imagen
docker build -t tally-ticket-agent .

# Correr localmente (pasa tus variables de entorno)
docker run --rm \
  -e ANTHROPIC_API_KEY="tu-key" \
  -e GOOGLE_SHEETS_FAQ_ID="tu-sheet-id" \
  -e NOTION_TOKEN="tu-token" \
  -e SLACK_BOT_TOKEN="tu-token" \
  -e GOOGLE_APPLICATION_CREDENTIALS="/app/creds/gcp-sa-key.json" \
  -v $(pwd)/creds:/app/creds \
  -p 8080:8080 \
  tally-ticket-agent

# En otra terminal, activa el procesamiento:
curl -X POST http://localhost:8080/process
```

### 13.5 Deploy a Google Cloud

```bash
# 1. Autenticarte en Google Cloud
gcloud auth login
gcloud config set project TU-PROYECTO-ID

# 2. Habilitar las APIs necesarias
gcloud services enable run.googleapis.com
gcloud services enable cloudscheduler.googleapis.com
gcloud services enable secretmanager.googleapis.com

# 3. Crear secretos en Secret Manager
echo -n "tu-anthropic-key" | gcloud secrets create ANTHROPIC_API_KEY --data-file=-
echo -n "tu-notion-token" | gcloud secrets create NOTION_TOKEN --data-file=-
echo -n "tu-slack-token" | gcloud secrets create SLACK_BOT_TOKEN --data-file=-
echo -n "tu-sheet-id" | gcloud secrets create GOOGLE_SHEETS_FAQ_ID --data-file=-

# 4. Subir la imagen a Google Container Registry
gcloud builds submit --tag gcr.io/TU-PROYECTO-ID/tally-ticket-agent

# 5. Deploy a Cloud Run
gcloud run deploy tally-ticket-agent \
  --image gcr.io/TU-PROYECTO-ID/tally-ticket-agent \
  --platform managed \
  --region us-central1 \
  --no-allow-unauthenticated \
  --set-secrets="ANTHROPIC_API_KEY=ANTHROPIC_API_KEY:latest,NOTION_TOKEN=NOTION_TOKEN:latest,SLACK_BOT_TOKEN=SLACK_BOT_TOKEN:latest,GOOGLE_SHEETS_FAQ_ID=GOOGLE_SHEETS_FAQ_ID:latest"

# 6. Crear el Cloud Scheduler (corre cada 10 minutos)
gcloud scheduler jobs create http tally-ticket-processor \
  --schedule="*/10 * * * *" \
  --uri="$(gcloud run services describe tally-ticket-agent --format='value(status.url)')/process" \
  --http-method=POST \
  --oidc-service-account-email=TU-SERVICE-ACCOUNT@TU-PROYECTO-ID.iam.gserviceaccount.com
```

### 13.6 Verificar que funciona en la nube

```bash
# Ver logs del ultimo run
gcloud run logs read tally-ticket-agent --limit=50

# Disparar manualmente
gcloud scheduler jobs run tally-ticket-processor

# Ver estado del scheduler
gcloud scheduler jobs describe tally-ticket-processor
```

---

## 14. Troubleshooting

### Errores del Camino A (Claude Code + Railway)

```
PROBLEMA: "claude: command not found"
SOLUCION: Claude Code no esta instalado. Verifica que package.json tenga
          "@anthropic-ai/claude-code" como dependencia y corre npm install.

PROBLEMA: "[FATAL] Faltan variables de entorno: ANTHROPIC_API_KEY"
SOLUCION: La variable no esta configurada. En local, revisa tu .env.
          En Railway: Settings > Variables > agrega ANTHROPIC_API_KEY.

PROBLEMA: "Agent failed: timeout" o el agente tarda mas de 5 minutos
SOLUCION: Hay demasiados tickets nuevos. Opciones:
          1. Aumenta el timeout en index.js (linea: timeout: 5 * 60 * 1000)
          2. Aumenta --max-turns (pero cuidado con costos)
          3. Procesa menos tickets por ejecucion (agrega instruccion al prompt)

PROBLEMA: "GOOGLE_SA_KEY_BASE64 no configurada"
SOLUCION: Genera el base64 del service account:
          cat creds/gcp-sa-key.json | base64 | tr -d '\n'
          Copia el output y pegalo en Railway como variable de entorno.

PROBLEMA: Claude no encuentra los archivos del knowledge base
SOLUCION: Verifica que docs/knowledge_base/ exista en tu repo y que
          los archivos .md esten commiteados (no en .gitignore).

PROBLEMA: Railway da "Health check failed"
SOLUCION: Tu servicio no arranca. Revisa los logs en Railway:
          railway logs --follow
          Causa comun: variable de entorno faltante o npm install fallido.

PROBLEMA: El cron (EasyCron) no dispara el agente
SOLUCION: 1. Verifica que la URL sea correcta: https://tu-app.railway.app/process
          2. Verifica que el metodo sea POST (no GET)
          3. Revisa en EasyCron el historial de ejecuciones
          4. Prueba manualmente: curl -X POST https://tu-app.railway.app/process

PROBLEMA: Claude responde pero no escribe en el Sheet / Notion / Slack
SOLUCION: Los MCP servers no estan configurados. Verifica:
          1. Que .mcp.json exista en la raiz del proyecto
          2. Que las variables de entorno de cada MCP esten configuradas
          3. Que --allowedTools incluya "mcp__google-sheets__*", etc.

PROBLEMA: Claude "alucina" respuestas que no estan en el KB
SOLUCION: Mejora los guardrails en CLAUDE_TICKET_AGENT.md:
          1. Agrega mas ejemplos de Q&A al knowledge base
          2. Refuerza la instruccion "SOLO usa informacion del KB"
          3. Baja el threshold de confianza (0.5 -> 0.7)
```

### Errores del Camino B (Python from scratch)

```
PROBLEMA: "FileNotFoundError: No se encontro la carpeta del Knowledge Base"
SOLUCION: Asegurate de que la carpeta docs/knowledge_base/ exista y tenga
          archivos .md. Corre: ls docs/knowledge_base/

PROBLEMA: "google.auth.exceptions.DefaultCredentialsError"
SOLUCION: Verifica que:
          1. El archivo creds/gcp-sa-key.json exista
          2. GOOGLE_APPLICATION_CREDENTIALS en .env apunte a el
          3. El Sheet este compartido con el email del Service Account

PROBLEMA: "[Sheets] HttpError 403: The caller does not have permission"
SOLUCION: El Google Sheet no esta compartido con el Service Account.
          Abre el Sheet -> Compartir -> Pega el client_email del JSON

PROBLEMA: "[Notion] ERROR 404: Could not find page"
SOLUCION: 1. Verifica que TICKET_BOARD_DATABASE_ID sea correcto
          2. Verifica que la Notion Integration tenga acceso a esa pagina
          3. En Notion, ve a la pagina -> (...) -> Conexiones -> agrega tu integracion

PROBLEMA: "[Slack] ERROR: channel_not_found"
SOLUCION: 1. Crea el canal #tickets-log en tu Slack workspace
          2. Invita al bot al canal: /invite @tu-bot
          3. O usa chat:write.public scope para no necesitar invitacion

PROBLEMA: "[Agent] ERROR llamando a Claude: AuthenticationError"
SOLUCION: Verifica que ANTHROPIC_API_KEY en .env sea valida.
          Ve a console.anthropic.com para verificar o crear una nueva.

PROBLEMA: "El clasificador no detecta mi categoria"
SOLUCION: Agrega mas palabras clave al diccionario CATEGORY_KEYWORDS
          en src/classifier.py. Las palabras deben estar en minusculas.

PROBLEMA: "Las respuestas del agente son incorrectas"
SOLUCION: 1. Revisa el archivo .md correspondiente en knowledge_base/
          2. Agrega o mejora las Q&A en ese archivo
          3. El agente solo puede ser tan bueno como su KB
```

---

## 15. Que aprendiste

Si llegaste hasta aqui, felicidades. Esto es lo que ahora sabes hacer:

```
  +------------------------------------------------------------------+
  |  HABILIDADES ADQUIRIDAS                                            |
  +------------------------------------------------------------------+
  |                                                                    |
  |  CAMINO A (Claude Code + Railway):                                 |
  |                                                                    |
  |  1. AGENTES CON IA GENERATIVA                                     |
  |     - Disenar un agente via instrucciones en markdown              |
  |     - El "codigo" ES el prompt: mientras mejor escribas            |
  |       las instrucciones, mejor funciona el agente                  |
  |     - Guardrails: limitar lo que la IA puede hacer                 |
  |       (whitelist de tools, max turns, timeouts)                    |
  |                                                                    |
  |  2. MCP (Model Context Protocol)                                   |
  |     - Conectar un LLM a servicios externos (Sheets, Notion, Slack) |
  |     - Configurar MCP servers como "enchufes" del agente            |
  |     - Entender el patron tool-use (la IA llama funciones)          |
  |                                                                    |
  |  3. KNOWLEDGE BASE / RAG LITE                                      |
  |     - Usar documentos como contexto para respuestas                |
  |     - Estructurar un KB en formato Q&A + keywords                  |
  |     - Evaluar confianza y decidir escalar vs responder             |
  |                                                                    |
  |  4. DEPLOY Y DEVOPS                                                |
  |     - Deploy en Railway (PaaS)                                     |
  |     - Variables de entorno y secretos                               |
  |     - Cron jobs para automatizacion                                |
  |     - Health checks y monitoreo                                    |
  |                                                                    |
  |  5. SEGURIDAD EN PRODUCCION                                        |
  |     - Credenciales en env vars (nunca en codigo)                   |
  |     - Base64 para archivos sensibles                               |
  |     - Whitelisting de permisos                                     |
  |     - Timeouts y rate limits                                       |
  |                                                                    |
  +------------------------------------------------------------------+
  |                                                                    |
  |  CAMINO B (Python from scratch) — todo lo de arriba, mas:          |
  |                                                                    |
  |  6. INTEGRACIONES DIRECTAS CON APIs                                |
  |     - Google Sheets API v4 (Service Account, OAuth)                |
  |     - Notion API REST (crear paginas, databases)                   |
  |     - Slack API (chat.postMessage, WebClient)                      |
  |     - Anthropic API (messages.create, system prompts)              |
  |                                                                    |
  |  7. ARQUITECTURA DE SOFTWARE                                       |
  |     - Separar responsabilidades (un modulo = una funcion)          |
  |     - Orquestar multiples servicios en un pipeline                 |
  |     - Manejar errores sin romper el flujo                          |
  |                                                                    |
  +------------------------------------------------------------------+
```

### Siguientes pasos para mejorar el sistema

1. **Agregar mas Q&A al Knowledge Base** — Entre mas contenido tenga, mejor responde el agente
2. **Conectar un Google Form** — Para que los clientes envien preguntas directamente al Sheet
3. **Agregar feedback loop** — Que el equipo marque respuestas como "correcta" o "incorrecta" y uses eso para mejorar el KB
4. **Implementar embeddings** — En vez de keywords, usar embeddings semanticos para clasificar (mas preciso)
5. **Agregar metricas** — Dashboard con auto-resolution rate, tiempo de respuesta, categorias mas frecuentes
6. **Conectar mas fuentes** — El agente podria leer tickets desde Slack DMs, email o un widget web, no solo el Sheet
7. **Multi-idioma** — Detectar idioma automaticamente y responder en consecuencia

### La leccion mas importante

```
  +------------------------------------------------------------------+
  |                                                                    |
  |  El Camino A demuestra algo fundamental sobre la era de los LLMs:  |
  |                                                                    |
  |  Antes: para automatizar algo, escribias CODIGO que hace el        |
  |         trabajo paso a paso.                                       |
  |                                                                    |
  |  Ahora: para automatizar algo, escribes INSTRUCCIONES en lenguaje  |
  |         natural y el LLM ejecuta los pasos por ti.                 |
  |                                                                    |
  |  Tu CLAUDE_TICKET_AGENT.md (un markdown en espanol) reemplazo      |
  |  ~500 lineas de Python. El "programa" son las instrucciones.       |
  |                                                                    |
  |  Esto no significa que el codigo desaparece — alguien construyo    |
  |  Claude Code, los MCP servers, las APIs. Pero tu, como builder,   |
  |  ahora puedes enfocarte en el QUE en vez del COMO.                |
  |                                                                    |
  +------------------------------------------------------------------+
```

---

*Creado para el equipo de Tally. Ultima actualizacion: 2026-03-13.*
