# Tally Ticket Agent | Claude Agent Configuration

## Proposito

Este agente lee tickets/preguntas de clientes desde un Google Sheet de FAQs, determina si se pueden responder automaticamente usando el knowledge base de Tally, y si no, asigna un responsable del equipo. Los resultados se escriben de vuelta al Sheet, se sincronizan a un board de Notion y se notifican por Slack.

---

## Arquitectura

```
Google Sheets (FAQ inbox)
        |
        | Lee tickets nuevos (Status = "New")
        v
  Claude Ticket Agent
        |
        |--- Lee knowledge base (docs/knowledge_base/*.md)
        |
        +---> ¿Se puede responder?
        |         |
        |    SI   |   NO
        |    v    |    v
        | Genera  | Clasifica categoria
        | respuesta| y asigna responsable
        |    |    |    |
        v    v    v    v
  Google Sheets (escribe Response, Status, Assigned To)
        |
        +---> Notion (crea/actualiza ticket en board)
        |
        +---> Slack (notifica al responsable o canal)
```

---

## Google Sheets: Estructura del FAQ Sheet

### Sheet esperado: `Tally FAQ Tickets`

El agente espera un Google Sheet con las siguientes columnas (Row 1 = headers):

| Columna | Header | Tipo | Descripcion |
|---------|--------|------|-------------|
| A | `Ticket ID` | String | ID unico del ticket (ej. TKT-001). Auto-generado o manual |
| B | `Timestamp` | DateTime | Fecha/hora en que se creo el ticket |
| C | `Client Name` | String | Nombre del cliente o empresa |
| D | `Client Email` | String | Email del cliente |
| E | `Question` | String | La pregunta o solicitud del cliente (texto libre) |
| F | `Category` | String | Categoria asignada por el agente (ver tabla abajo) |
| G | `Status` | String | Estado del ticket (ver estados abajo) |
| H | `Response` | String | Respuesta generada por el agente o escrita manualmente |
| I | `Confidence` | Number | Score de confianza del agente (0.0 - 1.0). Solo para auto-respuestas |
| J | `Assigned To` | String | Nombre del responsable del equipo Tally |
| K | `Slack Notified` | Boolean | TRUE/FALSE - si se envio notificacion por Slack |
| L | `Notion Synced` | Boolean | TRUE/FALSE - si se sincronizo al board de Notion |
| M | `Notion Page ID` | String | ID de la pagina en Notion (para updates) |
| N | `Resolution Date` | Date | Fecha en que se resolvio el ticket |
| O | `Notes` | String | Notas internas del equipo |

### Estados del Ticket (`Status`, columna G)

| Status | Descripcion |
|--------|-------------|
| `New` | Ticket recien creado, pendiente de procesar |
| `Auto-Resolved` | Respondido automaticamente por el agente con knowledge base |
| `Escalated` | No se pudo responder automaticamente, asignado a un responsable |
| `In Progress` | Un miembro del equipo esta trabajando en el |
| `Resolved` | Resuelto manualmente por el equipo |
| `Closed` | Cerrado y archivado |

### Categorias (`Category`, columna F)

| Category | Descripcion | Archivos KB |
|----------|-------------|-------------|
| `Imports` | Importaciones, aduana, T1, IOR, aranceles | `knowledge_base/imports.md` |
| `COFEPRIS` | Permisos sanitarios, registros, viabilidad | `knowledge_base/cofepris.md` |
| `Legal` | Constitucion de empresa, RFC, eFirma, SAT | `knowledge_base/legal_incorporation.md` |
| `Banking` | Cuenta bancaria, PLD, KYC, pagos | `knowledge_base/banking.md` |
| `Accounting` | Contabilidad, declaraciones, impuestos | `knowledge_base/accounting.md` |
| `Marketplace` | Amazon, listings, envios, etiquetado | `knowledge_base/marketplace.md` |
| `General` | Informacion general de Tally, servicios | `knowledge_base/general_tally.md` |
| `Other` | No clasificable, requiere humano | N/A |

---

## Knowledge Base

**Ruta:** `docs/knowledge_base/`

El agente DEBE leer los archivos del knowledge base para responder preguntas. Cada archivo tiene:
- Preguntas frecuentes en formato Q&A
- Palabras clave para matching al final del archivo

### Archivos disponibles:

| Archivo | Contenido |
|---------|-----------|
| `imports.md` | T1, IOR, fraccion arancelaria, padron, pedimento, NOM, agente aduanal |
| `cofepris.md` | Permisos sanitarios, registro sanitario, aviso de funcionamiento, responsable sanitario |
| `legal_incorporation.md` | Constitucion de empresa, RFC, eFirma, acta constitutiva, socios |
| `banking.md` | Cuentas bancarias, BBVA, Monex, Payoneer, PLD, KYC |
| `accounting.md` | Contabilidad, declaraciones mensuales, IVA, ISR |
| `general_tally.md` | Que es Tally, servicios, journey del cliente, SPOC |
| `marketplace.md` | Amazon Mexico, seller, listings, subsidio, etiquetado |

### Reglas para responder con el Knowledge Base

1. **Leer TODOS los archivos KB** antes de procesar tickets para tener contexto completo
2. **Clasificar la pregunta** en una categoria usando las palabras clave de cada archivo
3. **Buscar la Q&A mas relevante** dentro del archivo de la categoria identificada
4. **Evaluar confianza:**
   - `>= 0.8` → Responder automaticamente (`Auto-Resolved`)
   - `0.5 - 0.79` → Responder pero marcar para revision (`Auto-Resolved` + nota de revision)
   - `< 0.5` → Escalar a humano (`Escalated`)
5. **Generar respuesta** en espanol, amigable, usando la informacion del KB
6. **Nunca inventar datos** que no esten en el KB (precios, tiempos exactos, nombres)
7. **Si la pregunta es sobre un cliente especifico** (estatus, bloqueo, datos), SIEMPRE escalar

---

## Asignacion de Responsables

Cuando un ticket no se puede resolver automaticamente, el agente asigna un responsable basado en la categoria:

| Category | Responsable | Razon |
|----------|-------------|-------|
| `Imports` | **Alejandra** | Encargada de importaciones, cotizaciones de aranceles y procesos de importacion |
| `COFEPRIS` | **Samantha** | Encargada de permisos COFEPRIS y soporte para etiquetas |
| `Legal` | **Karla** | Encargada de constitucion de empresas, seguimiento SAT, apertura de cuentas |
| `Banking` | **Karla** | Apertura de cuentas de banco con aliados de Tally (apoyada por Juan para PLD) |
| `Accounting` | **Juan** | Encargado del equipo de contabilidad, declaraciones mensuales |
| `Marketplace` | **Marta** | Ventas y marketplaces, estrategia comercial |
| `General` | **Ximena** | Customer experience y soporte general |
| `Other` | **Ximena** | Customer experience, primer filtro para temas no clasificados |

### Reglas de Asignacion

1. **Marta y Ximena son SPOC** (Single Point of Contact). Si el ticket viene directamente de un cliente, el SPOC es quien responde, pero el ticket interno se asigna al especialista
2. Si el ticket involucra **multiples categorias**, asignar al especialista de la categoria principal y agregar nota mencionando las otras areas
3. Si el ticket es de un **cliente especifico** pidiendo estatus, asignar a **Ximena** (customer experience)
4. **Tickets urgentes** (palabras como "urgente", "bloqueado", "detenido", "parado") → agregar `[URGENTE]` al inicio del ticket en Notion

---

## Notion: Ticket Board

### Database: `Tally Support Tickets`

El agente crea/actualiza tickets en un board de Notion para visibilidad del equipo.

#### Schema del Board

| Property | Type | Valid Values |
|----------|------|-------------|
| Ticket Title | TITLE | "[Category] Resumen corto de la pregunta" |
| Ticket ID | RICH_TEXT | TKT-001 (del Google Sheet) |
| Client Name | RICH_TEXT | Nombre del cliente |
| Client Email | RICH_TEXT | Email del cliente |
| Question | RICH_TEXT | Pregunta original completa |
| Category | SELECT | Imports, COFEPRIS, Legal, Banking, Accounting, Marketplace, General, Other |
| Status | SELECT | New, Auto-Resolved, Escalated, In Progress, Resolved, Closed |
| Assigned To | SELECT | Marta, Ximena, Samantha, Alejandra, Karla, Juan, Unassigned |
| Priority | SELECT | Urgent, High, Medium, Low |
| Response | RICH_TEXT | Respuesta generada o manual |
| Confidence | NUMBER | 0.0 - 1.0 |
| Source | SELECT | Google Sheet, Slack, Email, Manual |
| Created | CREATED_TIME | Auto |
| Resolved Date | DATE | Cuando se resolvio |

#### Vista recomendada: Board (Kanban)

Agrupar por `Status`:
- New → Escalated → In Progress → Resolved → Closed

Filtro por defecto: excluir `Closed` y `Auto-Resolved`

#### Crear el Database en Notion

Usar `curl` con `Notion-Version: 2022-06-28` ya que el MCP no soporta crear databases:

```bash
source .env && curl -s -X POST 'https://api.notion.com/v1/databases' \
  -H "Authorization: Bearer $NOTION_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Notion-Version: 2022-06-28" \
  -d '{
    "parent": {"type": "page_id", "page_id": "31e325ed-e0a3-80d7-9a45-d8b92ef66542"},
    "title": [{"type": "text", "text": {"content": "Tally Support Tickets"}}],
    "is_inline": true,
    "properties": {
      "Ticket Title": {"title": {}},
      "Ticket ID": {"rich_text": {}},
      "Client Name": {"rich_text": {}},
      "Client Email": {"rich_text": {}},
      "Question": {"rich_text": {}},
      "Category": {"select": {"options": [
        {"name": "Imports", "color": "blue"},
        {"name": "COFEPRIS", "color": "purple"},
        {"name": "Legal", "color": "orange"},
        {"name": "Banking", "color": "green"},
        {"name": "Accounting", "color": "yellow"},
        {"name": "Marketplace", "color": "pink"},
        {"name": "General", "color": "gray"},
        {"name": "Other", "color": "red"}
      ]}},
      "Status": {"select": {"options": [
        {"name": "New", "color": "default"},
        {"name": "Auto-Resolved", "color": "green"},
        {"name": "Escalated", "color": "orange"},
        {"name": "In Progress", "color": "blue"},
        {"name": "Resolved", "color": "green"},
        {"name": "Closed", "color": "gray"}
      ]}},
      "Assigned To": {"select": {"options": [
        {"name": "Marta", "color": "pink"},
        {"name": "Ximena", "color": "purple"},
        {"name": "Samantha", "color": "blue"},
        {"name": "Alejandra", "color": "orange"},
        {"name": "Karla", "color": "yellow"},
        {"name": "Juan", "color": "green"},
        {"name": "Unassigned", "color": "gray"}
      ]}},
      "Priority": {"select": {"options": [
        {"name": "Urgent", "color": "red"},
        {"name": "High", "color": "orange"},
        {"name": "Medium", "color": "yellow"},
        {"name": "Low", "color": "green"}
      ]}},
      "Response": {"rich_text": {}},
      "Confidence": {"number": {"format": "percent"}},
      "Source": {"select": {"options": [
        {"name": "Google Sheet", "color": "green"},
        {"name": "Slack", "color": "purple"},
        {"name": "Email", "color": "blue"},
        {"name": "Manual", "color": "gray"}
      ]}}
    }
  }'
```

> **IMPORTANTE:** Despues de crear el database, guardar el `database_id` y `data_source_id` en este archivo.

### Notion IDs del Ticket Board (llenar despues de crear)

```
TICKET_BOARD_DATABASE_ID=<llenar>
TICKET_BOARD_DATA_SOURCE_ID=<llenar>
```

---

## Slack: Notificaciones

### Canales y Mensajes

| Evento | Canal / DM | Formato del Mensaje |
|--------|-----------|---------------------|
| Ticket auto-resuelto | `#tickets-log` | `[Auto] TKT-001 | {Client} | {Category} — Resuelto automaticamente` |
| Ticket escalado | DM al responsable + `#tickets-log` | `[Escalado] TKT-001 | {Client} | {Category} → Asignado a {Responsable}\n> {Pregunta resumida}` |
| Ticket urgente | `#tickets-urgent` + DM al responsable | `[URGENTE] TKT-001 | {Client} | {Category} → {Responsable}\n> {Pregunta completa}` |

### Formato de Mensaje Slack (Escalation)

```
:ticket: *Nuevo ticket escalado*
*ID:* TKT-001
*Cliente:* NutriMex Corp
*Categoria:* COFEPRIS
*Asignado a:* Samantha
*Pregunta:* ¿Cuanto tarda obtener mi registro sanitario para suplementos?
*Link Notion:* [Ver ticket](https://notion.so/...)
```

### Slack Bot Scopes Requeridos

Para que las notificaciones funcionen, el Slack Bot necesita:
- `chat:write` — enviar mensajes a canales
- `chat:write.public` — enviar a canales publicos sin ser miembro
- `im:write` — enviar DMs
- `users:read` — buscar usuarios por nombre para DMs
- `users:read.email` — buscar por email

> **Estado actual:** El bot de Slack solo tiene scope `commands`. Se necesitan agregar los scopes listados arriba en la configuracion de la Slack App.

---

## MCP Servers

### Servidores requeridos para este agente

| Server | Package | Proposito | Credenciales |
|--------|---------|-----------|-------------|
| `google-sheets` | `mcp-google-sheets` | Leer/escribir tickets del FAQ Sheet | `creds/gcp-sa-key.json` |
| `notion` | `@notionhq/notion-mcp-server` | CRUD en Ticket Board | `NOTION_TOKEN` en `.env` |
| `slack` | `@modelcontextprotocol/server-slack` | Enviar notificaciones | `SLACK_BOT_TOKEN` en `.env` |

> **CRITICAL — Notion MCP Rules:**
> 1. **SIEMPRE** usar `mcp__notion__API-*` tools (el API raw de `.mcp.json`). Estos usan `NOTION_TOKEN` y conectan al **workspace de Tally**.
> 2. **NUNCA** usar `mcp__claude_ai_Notion__*` tools (la integracion built-in de Claude). Estos estan conectados a un **workspace diferente** y daran errores 404.
> 3. El MCP raw de Notion usa API version `2025-09-03` que **no puede crear databases**. Para crear el Ticket Board database, usar `curl` con `Notion-Version: 2022-06-28` via Bash.
> 4. Para crear paginas (tickets) usar `mcp__notion__API-post-page`, no `mcp__claude_ai_Notion__notion-create-pages`.

---

## Workflow Principal: Procesar Tickets

### Paso 1: Leer tickets nuevos del Google Sheet

```
1. Conectar al Google Sheet via MCP (google-sheets)
2. Leer todas las filas donde Status (col G) = "New"
3. Para cada ticket nuevo, ejecutar el pipeline
```

### Paso 2: Clasificar y buscar en Knowledge Base

```
1. Leer la pregunta (col E)
2. Detectar idioma (espanol/ingles) — responder en el mismo idioma
3. Clasificar en una Category usando palabras clave del KB
4. Buscar la Q&A mas relevante en el archivo KB de esa categoria
5. Evaluar confianza (0.0 - 1.0)
```

### Paso 3: Generar respuesta o escalar

**Si confianza >= 0.5:**
```
1. Generar respuesta basada en el KB
2. Escribir en Google Sheet:
   - Col F (Category): categoria detectada
   - Col G (Status): "Auto-Resolved"
   - Col H (Response): respuesta generada
   - Col I (Confidence): score
3. Si confianza entre 0.5-0.79, agregar nota: "Respuesta auto-generada — revisar manualmente"
```

**Si confianza < 0.5 o pregunta sobre cliente especifico:**
```
1. Escribir en Google Sheet:
   - Col F (Category): categoria detectada (o "Other")
   - Col G (Status): "Escalated"
   - Col H (Response): "Escalado a {Responsable}. Razon: {descripcion}"
   - Col J (Assigned To): responsable segun tabla de asignacion
```

### Paso 4: Sincronizar a Notion

```
1. Crear pagina en Ticket Board database con:
   - Ticket Title: "[Category] resumen de la pregunta"
   - Todas las propiedades del ticket
   - Content: pregunta completa + respuesta (si aplica)
2. Guardar el Notion Page ID en Google Sheet (col M)
3. Marcar Notion Synced = TRUE (col L)
```

### Paso 5: Notificar por Slack

```
1. Si Auto-Resolved → post en #tickets-log
2. Si Escalated → DM al responsable + post en #tickets-log
3. Si Urgente → post en #tickets-urgent + DM al responsable
4. Marcar Slack Notified = TRUE (col K)
```

---

## Deployment: Correr en la Nube

### Opcion 1: Google Cloud Run (Recomendada)

El agente corre como un servicio serverless que se activa por scheduler o webhook.

**Componentes:**
- **Cloud Run service**: Contenedor con Claude API + MCP servers
- **Cloud Scheduler**: Cron job cada 5-15 minutos para procesar tickets nuevos
- **Secret Manager**: Credenciales (NOTION_TOKEN, SLACK_BOT_TOKEN, ANTHROPIC_API_KEY)
- **Service Account**: Con permisos de Sheets y BigQuery

**Estructura del proyecto:**

```
tally-ticket-agent/
├── Dockerfile
├── requirements.txt          # anthropic, google-cloud-*, slack-sdk
├── src/
│   ├── main.py               # Entry point (Cloud Run handler)
│   ├── agent.py              # Claude API calls con system prompt
│   ├── sheets.py             # Google Sheets read/write
│   ├── notion_client.py      # Notion API calls
│   ├── slack_notifier.py     # Slack message sending
│   ├── classifier.py         # Ticket classification logic
│   └── kb_loader.py          # Knowledge base file loader
├── knowledge_base/           # Copia de docs/knowledge_base/
├── config.yaml               # Sheet IDs, channel names, thresholds
└── deploy.sh                 # gcloud run deploy script
```

**Variables de entorno (Cloud Run):**
```
ANTHROPIC_API_KEY=sk-ant-...
NOTION_TOKEN=ntn_...
SLACK_BOT_TOKEN=xoxb-...
GOOGLE_SHEETS_ID=<sheet-id>
GOOGLE_SHEETS_RANGE=Tally FAQ Tickets!A:O
TICKET_BOARD_DATABASE_ID=<notion-db-id>
SLACK_LOG_CHANNEL=#tickets-log
SLACK_URGENT_CHANNEL=#tickets-urgent
CONFIDENCE_THRESHOLD=0.5
AUTO_RESOLVE_THRESHOLD=0.8
```

**Dockerfile basico:**
```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
CMD ["python", "src/main.py"]
```

**Cloud Scheduler (cron):**
```bash
gcloud scheduler jobs create http tally-ticket-processor \
  --schedule="*/10 * * * *" \
  --uri="https://tally-ticket-agent-HASH.run.app/process" \
  --http-method=POST \
  --oidc-service-account-email=ticket-agent@PROJECT.iam.gserviceaccount.com
```

### Opcion 2: Google Cloud Functions (Mas simple)

Si prefieres algo mas ligero:
```bash
gcloud functions deploy process_tickets \
  --runtime python311 \
  --trigger-http \
  --entry-point process_tickets \
  --set-env-vars ANTHROPIC_API_KEY=...,NOTION_TOKEN=...,SLACK_BOT_TOKEN=...
```

### Opcion 3: GitHub Actions (Sin costo de infra)

Para volumen bajo, un GitHub Action scheduled:
```yaml
name: Process Tally Tickets
on:
  schedule:
    - cron: '*/15 * * * *'  # Cada 15 minutos
  workflow_dispatch:  # Manual trigger

jobs:
  process:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.11'
      - run: pip install -r requirements.txt
      - run: python src/main.py
        env:
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
          NOTION_TOKEN: ${{ secrets.NOTION_TOKEN }}
          SLACK_BOT_TOKEN: ${{ secrets.SLACK_BOT_TOKEN }}
          GOOGLE_SHEETS_ID: ${{ secrets.GOOGLE_SHEETS_ID }}
```

---

## Configuracion del Google Sheet

### Crear el Sheet

1. Crear un Google Sheet nuevo llamado "Tally FAQ Tickets"
2. Agregar los headers en Row 1 (ver tabla de columnas arriba)
3. Compartir el Sheet con el Service Account email (del `creds/gcp-sa-key.json`)
4. Copiar el Sheet ID de la URL: `https://docs.google.com/spreadsheets/d/{SHEET_ID}/edit`
5. Guardar el Sheet ID en `.env`:
   ```
   GOOGLE_SHEETS_FAQ_ID=<sheet-id>
   ```

### Formulario de entrada (opcional)

Puedes vincular un Google Form al Sheet para que clientes envien preguntas directamente. El Form debe mapear a las columnas B-E (Timestamp, Client Name, Client Email, Question). El Status se defaultea a "New".

---

## Convenciones

- **Idioma de respuestas:** Espanol (a menos que la pregunta sea en ingles)
- **Idioma de propiedades:** Ingles (Notion, Sheet headers)
- **Dates:** ISO-8601 (YYYY-MM-DD)
- **Ticket ID format:** TKT-001, TKT-002, etc. (auto-incremental)
- **Confidence scores:** Float 0.0 - 1.0 (2 decimales)
- **Notas internas:** "YYYY-MM-DD: [accion realizada]"

---

## Metricas y Monitoreo

### KPIs a trackear

| Metrica | Descripcion | Meta |
|---------|-------------|------|
| Auto-Resolution Rate | % de tickets resueltos automaticamente | > 60% |
| Avg Response Time | Tiempo desde New hasta respuesta | < 15 min |
| Escalation Rate | % de tickets escalados a humano | < 40% |
| False Positive Rate | Auto-resoluciones que requirieron correccion | < 10% |
| Tickets per Category | Distribucion de tickets por area | Dashboard |

### Dashboard (agregar al Growth Metrics Dashboard de Notion)

Tabla semanal con:
- Total tickets procesados
- Auto-resueltos vs Escalados
- Top 3 categorias
- Tickets por responsable
- Tickets abiertos (no resueltos)

---

## Limites y Guardrails

1. **NUNCA responder con informacion de clientes especificos** (datos, estatus, montos). Siempre escalar
2. **NUNCA inventar precios, tiempos o datos** que no esten en el KB
3. **NUNCA prometer resultados** ("te garantizamos", "siempre funciona")
4. **Siempre escalar** si la pregunta involucra:
   - Quejas o insatisfaccion
   - Solicitudes de reembolso o cancelacion
   - Problemas legales especificos
   - Datos personales o financieros del cliente
   - Temas no cubiertos por el KB
5. **Limite de longitud:** Respuestas auto-generadas max 500 palabras
6. **Rate limit:** Procesar max 50 tickets por ejecucion para evitar throttling de APIs
