# Growth OS - Tally | Claude Agent Configuration

## Notion IDs

### Main Page
- **Growth OS - Tally**: `31e325ed-e0a3-80d7-9a45-d8b92ef66542`
  - URL: https://www.notion.so/tallylegals/Growth-Operating-System-31e325ede0a380d79a45d8b92ef66542

### Database
- **Client Tracker** (database): `31f325ed-e0a3-816d-8297-e5dd4c3e0171`
  - Data Source ID: `31f325ed-e0a3-819e-9cad-000b6849dcd6`
  - URL: https://www.notion.so/31f325ede0a3816d8297e5dd4c3e0171

### Support Pages (All Populated)
- **Weekly Growth Review**: `31f325ed-e0a3-8172-81b2-c66e7883e086`
  - Meeting Template: `31f325ed-e0a3-8126-9325-c5402e4d4b8f` — Weekly review format with metrics, tables, action items
  - Archive: `31f325ed-e0a3-81d2-bb8a-f474f2ea9a72` — Chronological meeting notes storage
- **Growth Metrics Dashboard**: `31f325ed-e0a3-81f8-a041-fdb5d65658b1` — Weekly Snapshot + Stopper Distribution tables
- **Retention Playbook**: `31f325ed-e0a3-8118-b347-cbdfb4c00743` — Escalation matrix + 5 stopper protocols
- **Growth OS Guide**: `31f325ed-e0a3-81b3-a059-f8537158dccc` — Full system documentation (91 blocks)

### Example Clients
- NutriMex Corp (Active): `31f325ed-e0a3-81df-b8f4-eda3124008aa`
- TechParts SA de CV (Blocked): `31f325ed-e0a3-8101-b528-d23912427b69`
- OrganicFoods LLC (In Follow-up): `31f325ed-e0a3-81af-b452-eed74af8ab73`

---

## Client Tracker Schema

### Property Map (for creating/updating clients)

| Property | Type | Valid Values |
|----------|------|-------------|
| Client Name | TITLE | Free text |
| Product Type | MULTI_SELECT | Legal Formation, Imports, Accounting, Marketplace Access, COFEPRIS, Banking |
| Pipeline Stage | SELECT | Active, Blocked, In Follow-up, Unblocked, Lost |
| Primary Stopper | SELECT | Regulatory, COFEPRIS, Logistics, Financial, Info Pending, Client Unresponsive, None |
| Stopper Detail | RICH_TEXT | Free text |
| First Shipment Status | SELECT | Not Started, Test Shipment Sent, Blocked by Amazon, Cleared, N/A |
| Sales Visibility | SELECT | High, Medium, Low |
| Marketplace Access | SELECT | Not Started, In Progress, Active, Blocked, N/A |
| Labeling Status | SELECT | Pending, In Review, Approved, Rejected, N/A |
| IOR Status | SELECT | Not Started, In Progress, Active, Blocked |
| SAT Validation | SELECT | Pending, Appointment Scheduled, RFC Obtained, eFirma Obtained, Blocked |
| Bank Type | SELECT | BBVA, Monex, Banco Base, Albo, Payoneer, Other, Pending |
| Bank Status | SELECT | No Bank, Interview Scheduled, PLD Review, Account Open, Token Received, Operational |
| Owner | SELECT | Marta, Ximena, Samantha, Alejandra, Karla, Juan, Unassigned |
| Email Sent | CHECKBOX | __YES__ / __NO__ |
| Call Made | CHECKBOX | __YES__ / __NO__ |
| Client Responded | CHECKBOX | __YES__ / __NO__ |
| Billing Started | CHECKBOX | __YES__ / __NO__ |
| Waiting for Info | CHECKBOX | __YES__ / __NO__ |
| Last Contact Date | DATE | date:Last Contact Date:start (ISO-8601) |
| Next Action Date | DATE | date:Next Action Date:start (ISO-8601) |
| Revenue | NUMBER | Float (dollar format) |
| Notes | RICH_TEXT | Free text |
| Client ID | RICH_TEXT | friendly_id from BigQuery (e.g., MX003888, AZ000123) |
| Days Since Contact | FORMULA | Auto-calculated from Last Contact Date |
| At Risk | FORMULA | true if Days Since Contact > 7 |
| Created | CREATED_TIME | Auto |
| Last Edited | LAST_EDITED_TIME | Auto |

### Date Property Syntax
When setting date properties, use the expanded format:
```
"date:Last Contact Date:start": "2026-03-10"
"date:Last Contact Date:is_datetime": 0
"date:Next Action Date:start": "2026-03-15"
"date:Next Action Date:is_datetime": 0
```

### Checkbox Syntax
```
"Email Sent": "__YES__"
"Waiting for Info": "__NO__"
```

### Multi-Select Syntax (Product Type)
```
"Product Type": "[\"Imports\", \"Marketplace Access\"]"
```

---

## Team Structure & SPOC Model

> **Marta and Ximena are the Single Point of Contact (SPOC) with all clients.**
> Other team members are internal specialists who work behind the scenes. Clients only interact with Marta or Ximena.

| Person | Role | Area | Client-Facing? |
|--------|------|------|---------------|
| **Marta** | Ventas y Marketplaces | Sales, marketplace onboarding, commercial strategy | **Yes (SPOC)** |
| **Ximena** | Customer Experience y Soporte | Client support, follow-ups, issue resolution | **Yes (SPOC)** |
| **Samantha** | COFEPRIS | Sanitary permits, COFEPRIS registrations | No (internal) |
| **Alejandra** | Importaciones | Logistics, shipping, customs, IOR | No (internal) |
| **Karla** | SAT, Constitutiva, Legal Ops | RFC, eFirma, legal formation, regulatory | No (internal) |
| **Juan** | Contabilidad | Banking, PLD, accounting, financial ops | No (internal) |

### How the SPOC Model Works

1. **Owner field** = the SPOC responsible for the client (usually Marta or Ximena)
2. **Primary Stopper** = indicates which internal specialist is needed
3. When a client is Blocked, the **internal specialist** works on resolving the issue
4. **Marta or Ximena** communicates all updates to the client -- the client never talks to internal specialists directly
5. Internal specialists update Growth OS with their progress, and the SPOC relays to the client

### Stopper -> Internal Specialist Mapping

| Primary Stopper | Internal Specialist | What They Handle |
|----------------|--------------------|--------------------|
| Regulatory | **Karla** | RFC, eFirma, constitutiva, legal ops |
| COFEPRIS | **Samantha** | Sanitary permits, COFEPRIS registrations |
| Logistics | **Alejandra** | Imports, shipping, customs, IOR, Amazon |
| Financial | **Juan** | Banking, PLD, accounting, payments |
| Info Pending | **Marta or Ximena** (SPOC) | Request info directly from client |
| Client Unresponsive | **Marta or Ximena** (SPOC) | Escalate contact attempts |

> **Note**: COFEPRIS is separated from Regulatory because it has its own specialist (Samantha) and much longer timelines.

---

## Agent Commands

### Status Queries
- **Client status**: Search Client Tracker for a specific client, return all properties
- **Blocked clients**: Query all clients with Pipeline Stage = "Blocked"
- **At risk clients**: Query all clients where At Risk = true (Days Since Contact > 7)
- **Owner portfolio**: Query all clients for a specific Owner
- **Pipeline summary**: Count clients by Pipeline Stage
- **Revenue at risk**: Sum revenue for all At Risk clients

### Updates
- **Update client**: Update any property of a client page by page ID
- **Log contact**: Set Last Contact Date to today, mark Email Sent/Call Made, update Notes
- **Change stage**: Update Pipeline Stage and related fields (Primary Stopper, Stopper Detail)
- **Assign owner**: Change the Owner property
- **Bulk contact log**: Process multiple contact logs in a single request

### Reports
- **Weekly prep**: Generate pre-meeting report with metrics snapshot, blocked clients, at-risk clients
- **Stopper distribution**: Count blocked clients by Primary Stopper type
- **Owner workload**: Count clients per Owner by Pipeline Stage
- **Dashboard refresh**: Update Dashboard tables with fresh metrics from Client Tracker

### Cross-Platform Sync
- **Gmail -> Notion**: Search emails for a client, extract context, update Notes + Last Contact Date
- **Stripe -> Notion**: Pull subscription/revenue data, update Revenue and Pipeline Stage
- **Slack -> Notion**: Read channel messages, extract client updates, write to Notion (requires scopes)

### Weekly Review Prep (Full Workflow)
1. Fetch all clients from Client Tracker
2. Count by Pipeline Stage (Active, Blocked, In Follow-up, Lost)
3. List all At Risk clients (Days Since Contact > 7)
4. List all Blocked clients with Stopper Detail
5. List all clients with overdue Next Action Date
6. Create new page under Archive with Meeting Template format
7. Update Dashboard with fresh metrics
8. Format as meeting-ready summary

---

## Conventions

- **Language**: Properties and stages in English, notes can be in Spanish
- **Dates**: ISO-8601 format (YYYY-MM-DD)
- **Revenue**: USD, no cents
- **Client ID**: friendly_id from BigQuery company_identity (e.g., MX003888)
- **Notes format**: "YYYY-MM-DD: [description of interaction or update]"

---

## Escalation Matrix

| Days No Response | Action | Channel | Responsible |
|-----------------|--------|---------|-------------|
| 3 days | Email reminder | Email | SPOC (Marta/Ximena) |
| 7 days | Direct phone call | Phone | SPOC (Marta/Ximena) |
| 14 days | Escalate to Team Lead | Internal meeting | Team Lead |
| 21 days | Escalate to Pablo | Direct meeting | Pablo |

---

## MCP Servers

Configured in `.mcp.json`. Credentials in `creds/` (gitignored).

> **CRITICAL -- Notion MCP Rules:**
> 1. **ALWAYS** use `mcp__notion__API-*` tools (the raw API from `.mcp.json`). These use `NOTION_TOKEN` and connect to the **Tally workspace**.
> 2. **NEVER** use `mcp__claude_ai_Notion__*` tools (Claude's built-in integration). These are connected to a **different workspace** and will return 404 errors for all Tally pages.
> 3. The raw Notion MCP uses API version `2025-09-03` which **cannot create databases**. To create a new database, use `curl` with `Notion-Version: 2022-06-28` via the Bash tool (see Workarounds section below).
> 4. For the same reason, when creating pages use `mcp__notion__API-post-page`, not `mcp__claude_ai_Notion__notion-create-pages`.

| Server | Package | Purpose | Credentials |
|--------|---------|---------|-------------|
| `notion` | `@notionhq/notion-mcp-server` | Client Tracker, pages, databases | `NOTION_TOKEN` in `.env` |
| `bigquery` | `mcp-server-bigquery` | Query `company_identity` for enrichment | `creds/gcp-sa-key.json` |
| `google-sheets` | `mcp-google-sheets` | Read/write client spreadsheets | `creds/gcp-sa-key.json` |
| `gmail` | `@dev-hitesh-gupta/gmail-mcp-server` | Read emails, search client context | `creds/gmail/credentials.json` + `token.json` |
| `slack` | `@modelcontextprotocol/server-slack` | Read messages, extract data for Notion | `SLACK_BOT_TOKEN` in `.env` |
| `stripe` | `@stripe/mcp@latest` | Customers, subscriptions, invoices, coupons | `STRIPE_SECRET_KEY` in `.env` |

### Stripe MCP Tools

| Tool | Purpose |
|------|---------|
| `list_customers` | List all Stripe customers |
| `list_subscriptions` | List active/past_due subscriptions |
| `list_invoices` | List invoices (revenue, discounts) |
| `list_coupons` | Verify SUBSIDY-AMAZON coupon |
| `search_stripe_resources` | Advanced search across Stripe objects |
| `get_stripe_account_info` | Account info and settings |

### Notion API Workarounds

**Creating databases** (not supported by MCP in API v2025-09-03):
```bash
source .env && curl -s -X POST 'https://api.notion.com/v1/databases' \
  -H "Authorization: Bearer $NOTION_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Notion-Version: 2022-06-28" \
  -d '{"parent":{"type":"page_id","page_id":"PAGE_ID"},"title":[{"type":"text","text":{"content":"DB Name"}}],"is_inline":true,"properties":{...}}'
```

**Rich content (headings, tables, callouts)** for Notion pages:
```bash
curl -s -X PATCH 'https://api.notion.com/v1/blocks/{page_id}/children' \
  -H "Authorization: Bearer $NOTION_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Notion-Version: 2022-06-28" \
  -d @/tmp/payload.json
```
Write JSON payload to a temp file first to handle unicode characters (emojis, special chars).

**Formula limitations**:
- Formulas referencing other formulas will fail at creation time
- Use raw expressions instead: `dateBetween(now(), prop("Last Contact Date"), "days")` inline
- Add formulas AFTER the database is created via PATCH, one at a time

### Data Architecture

```
Stripe (primary)           BigQuery (enrichment)          Gmail (context)
  |                           |                              |
  | customers                 | company_identity             | partner_emails
  | subscriptions             | friendly_id                  | email threads
  | invoices                  | partner_emails               | last contact
  | revenue                   | rfcs, legal_names            | conversation context
  |                           |                              |
  +---------------------------+------------------------------+
                              |
                        Claude Agent
                              |
                    Notion Client Tracker
                    (source of truth)
                              |
              +---------------+---------------+
              |               |               |
        Dashboard      Weekly Reports    Action Lists
```

### Workflows by MCP

**Notion** (source of truth):
- CRUD clients in Client Tracker
- Move statuses, assign owners, update priorities
- Generate daily action lists per owner
- Create weekly review pages under Archive
- Update Dashboard tables with fresh metrics

**Stripe** (primary client data):
- List customers with SUBSIDY-AMAZON coupon
- Get subscription status (active, past_due, canceled)
- Calculate revenue per customer from invoices
- Detect past_due subscriptions for At Risk flagging

**BigQuery** (enrichment):
- Query `stripe_analytics.company_identity` for friendly_id, partner_emails, rfcs
- Match Stripe customers to company_identity by email/name
- Provide Client ID (friendly_id) for Notion

**Gmail** (communication context):
- Search email history using partner_emails or company name
- Extract last contact date, conversation themes
- Pre-populate Notes with email context summary
- 19 tools: search, threads, drafts, labels, attachments

**Google Sheets** (operational data):
- Consolidate data from multiple sheets into central sheet
- Import/export clients between Sheets and Notion

**Slack** (team updates):
- Read messages from relevant channels (#growth, #clients, etc.)
- Extract client updates and push to Notion
- Search conversations by client name
- **Status**: Requires `channels:read` and `groups:read` scopes (currently only has `commands`)

---

## Import Pipeline

### Stripe -> BigQuery -> Gmail -> Notion

Used for bulk importing clients (e.g., ~196 SUBSIDY-AMAZON companies):

1. **Stripe**: `list_coupons` to confirm SUBSIDY-AMAZON, then `search_stripe_resources` for subscriptions with that coupon
2. **BigQuery**: For each customer, query `company_identity` to get `friendly_id`, `partner_emails`, `rfcs`
3. **Gmail**: For enriched companies, search email history using `partner_emails` to get last contact context
4. **Notion**: Create page in Client Tracker with all gathered data

### Revenue Tiers (for prioritization)
- **Tier 1** (>$5K revenue): ~12 companies -- assign owners immediately
- **Tier 2** ($1-5K): ~17 companies -- assign in first meeting
- **Tier 3** ($1-1K): ~32 companies -- assign gradually
- **Free tier** ($0): ~135 companies -- review in bulk

---

## Credentials Structure

```
creds/                          <- gitignored
|-- gcp-sa-key.json             <- Service account (BigQuery + Sheets)
+-- gmail/
    |-- credentials.json        <- OAuth app (client_id + client_secret)
    +-- token.json              <- Refresh token (pre-created with existing tokens)
```

---

## Documentation

- `docs/setup.md` - Full setup guide for all MCP servers
- `docs/env.example` - Environment variable template
- `docs/workflows.md` - Detailed technical workflow reference (how the system is built)
- `docs/newbie_guide.md` - Guia para el equipo (Spanish, non-tech friendly)

---

## Notion Pages Status

> **ALL POPULATED**: All 5 support pages have content (175 blocks total).
> - Meeting Template: 21 blocks (headings, metrics, tables, action items)
> - Dashboard: 8 blocks (2 native tables with placeholder data)
> - Retention Playbook: 52 blocks (escalation matrix + 5 protocols)
> - Growth OS Guide: 91 blocks (full system documentation)
> - Archive: 3 blocks (intro callout + explanation)
>
> Last updated: 2026-03-11.

---

## Future Integrations (Not Yet Built)
- **Stripe MCP**: Configured -- pending restart to activate and begin company import
- **Automated sync**: BigQuery -> Notion via Client ID
- **Relations**: Client Tracker <-> Pipeline Leads database
- **Multi-account Gmail**: Configure additional team accounts
- **Slack full access**: Requires `channels:read`, `groups:read` scopes
- **Google Sheets import**: Requires `GOOGLE_DRIVE_FOLDER_ID`
- **Tally Brain**: Centralized platform (Roadmap 2026)
