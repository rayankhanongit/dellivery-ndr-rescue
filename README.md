# Dellivery NDR Rescue

[Open Rescue Desk](https://dellivery-rescue.rayankhanongit.workers.dev) · [Architecture](ARCHITECTURE.md) · [Discovery](docs/discovery.md) · [Interview guide](docs/interview-guide.md) · [Test record](docs/verification.md)

A missed courier visit becomes a two-way conversation. Rescue Desk helps customers choose a new slot, correct an address, switch from cash to prepaid or confirm a return in English, Hindi, Hinglish and Tamil. Built for the [AccioJob India AI Open](https://acciojob.com/aiopen) FDE Build track.

| Live sandbox | Automated checks | Pilot replay | Calendar sweep |
|---|---|---|---|
| 5 write paths verified | 53 passed | 300/300 supplied cases | 84/84 scenarios |

[See what was tested](docs/verification.md). The replay uses development examples. The calendar sweep varies the day, slot and language. Neither score predicts live delivery success.

![Rescue Desk with a pending evening slot, customer conversation and event timeline](docs/images/inbox.png)

## Try it in 90 seconds

1. Open the live site. No credentials are required. Each browser session gets eight fictional examples. Demo writes are simulated. Avoid personal information.
2. Find **DEMO10482**, choose **Morning instead** and see the evening proposal change. Reply **Yes**. The demo recovery rate moves from 25% to 38%. Open **Insights** and move the slider to see how the assumed return prevention rate changes the estimate.
3. Find **DEMO10483**. Send `Flat 8, Lake Road, near Main Gate, PIN 999999`, correct it to `110016` and confirm. Demo serviceability uses a short fixture list. Evaluator and pilot requests use the sandbox PIN endpoint.
4. On an open shipment, click **Customer chat** to open a separate customer tab. Choose **Take over** in the desk, send an approved operator reply and switch back. Click **Resume agent** to restore automation. Send **STOP** from the customer tab to opt out.
5. Use **New demo** for a fresh session. The two completed examples are seeded fixtures. **Pilot login** is private and unnecessary for grading. With a configured operator key it opens the live sandbox inbox. Actions there can change sandbox shipments.

## From a customer reply to a courier instruction

```mermaid
flowchart LR
  T[Open reports] --> Q[Operator inbox]
  Q <--> C[Customer chat]
  C --> D{Clear intent?}
  D -->|No| H[Clarify or hand off]
  D -->|Yes| V[Validate date or PIN]
  V --> A{Confirmed?}
  A -->|Correction| C
  A -->|Yes| O[Save pending write]
  O -->|Same key on retries| S[Sandbox TMS]
  S --> L[Timeline and Insights]
```

STOP takes a separate path and suppresses further outreach immediately. The classifier runs locally on the Worker. A predicted intent alone cannot authorize a shipment change.

## What did the desk recover?

**Insights** groups all reports in the current workspace, including cases outside the inbox's loaded pages. The savings slider models avoided freight at ₹150–₹200 per return. Only final delivery scans and a comparison cohort can establish real savings.

![Recovery insights with an interactive freight estimate, failure reasons, outcomes and resolution times](docs/images/insights.png)

<details>
<summary>Mobile screenshots</summary>

[Shipment inbox](docs/images/inbox-phone.png) · [Recovery insights](docs/images/insights-phone.png)
</details>

## Feature status

| Area | Implementation |
|---|---|
| M1 | [Discovery note](docs/discovery.md) with workflow, cohort metrics and risks |
| M2 | Paginated polling, key-specific pacing, backoff, durable pending actions and stable idempotency keys |
| M3 | English, Hindi, Hinglish and Tamil, reasons and follow-ups, address and PIN checks, return, re-attempt and prepaid confirmation, reminder and handoff |
| M4 | Five sandbox mutations, per-case transcript and event history |
| M5 | Search, filters, live refresh, separate customer chat, template-based human control and loaded-case metrics and workspace-wide analytics |
| M6 | No external prompts or raw application logs, approved response copy, local suppression plus TMS opt-out |
| G1 / G2 | Offline harness and proxy cost, per-brand tone, language and action configuration in src/agent.js |
| Bonus | Live serviceability lookup and native Hindi and Tamil scripts. Outbound voice is out of scope. |

## Run locally

Use Node.js 24 and npm. The lockfile pins the toolchain. Local development uses Wrangler and a local D1 database.

```sh
npm ci
npx wrangler d1 execute dellivery-rescue --local --file schema.sql
npm test
npm run dev
```

Open the local URL Wrangler prints. Demo mode needs no secrets. For sandbox use, copy [.env.example](.env.example) to **.dev.vars** in the root. Keep the file private.

| Variable | Purpose |
|---|---|
| ENABLE_EVAL | String `true` enables the exact evaluation endpoints. Enabled on the submission deployment in wrangler.jsonc. Set to `false` after evaluation. |
| VAULT_KEY | Base64 encoding of 32 random bytes for encrypting evaluator keys. Required for evaluator starts. Keep stable across deploys. |
| OPS_KEY | Long random secret for the private pilot desk. Separate from the TMS key. |
| TMS_KEY | Optional pilot key from the [sandbox](https://d2fx6o52qv8n2b.cloudfront.net/). POST JSON with a name to /v1/sandbox/tenants. Only a configured pilot is polled. |

Generate separate random values locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`. Do not share output, commit private files or put keys in browser URLs. The database ID in Wrangler configuration is a resource identifier. Replace it with your own for a fork.

## Grader API

Send JSON with Content-Type application/json. Use a sandbox key and an open AWB belonging to it. The message request waits for the agent's write attempts. Test with synthetic shipments only.

```http
POST /api/eval/conversations
{"awb":"<open AWB>","tms_api_key":"<sandbox key>"}

200
{"conversation_id":"<id>","messages":[{"text":"..."}]}

POST /api/eval/conversations/{id}/messages
{"text":"Tomorrow evening"}

200
{"messages":[{"text":"..."}]}
```

If tomorrow is Sunday, choose another valid day. Confirm separately. Closed conversations can return an empty messages list. A 409 can indicate an overlapping turn. A missing or closed NDR can return 404. Retry temporary failures with backoff. Never assume success from a timeout.

## Evaluation and cost

Extract the supplied sample file outside Git and run the command below. Without a path, npm run eval reads .private/pack/sample_conversations.jsonl. The pack and keys are excluded.

```sh
npm run eval -- /path/to/sample_conversations.jsonl
node scripts/probe.js
node scripts/smoke.js
```

Smoke checks the live site's HTTP status. **When both TMS_KEY and SMOKE_AWB are in the shell environment, it schedules a real sandbox retry** and verifies one timeline entry. Use only a fresh disposable NDR with no previous retry. The script targets this submission's Worker.

The harness counts acknowledged reschedules, address corrections and payment-link requests as rescue proxies. With zero incremental provider fees and 183 such sample outcomes, the incremental service cost is ₹0 per proxy. Set RUN_COST_INR to model operating costs. Real cost per incremental delivery needs a control group and final scans. Labour, devices and internet are excluded.

## Deploy a fork on Cloudflare Free

Use a free account, authenticate with Wrangler and choose a unique Worker name. Keep the free plan. Create the D1 database once and update the database ID in wrangler.jsonc. Apply the schema to that database. Deploy and provision private secrets using Wrangler's interactive prompts. Set only the secrets you need.

```sh
npx wrangler login
npx wrangler d1 create dellivery-rescue
npx wrangler d1 execute dellivery-rescue --remote --file schema.sql
npm run deploy
npx wrangler secret put VAULT_KEY
npx wrangler secret put OPS_KEY
npx wrangler secret put TMS_KEY
```

The one-minute scheduled trigger runs on Cloudflare after deployment. No local computer is needed for hosting. Confirm the script URL, secret bindings, database and scheduled events in the dashboard. Monitor the [Worker limits](https://developers.cloudflare.com/workers/platform/limits/) and [D1 free quotas](https://developers.cloudflare.com/d1/platform/pricing/). A free deployment can stop serving requests when quotas are exhausted. There is no uptime guarantee. For a production rollout, see the limitations in [ARCHITECTURE.md](ARCHITECTURE.md).

## AI usage log

An AI coding assistant provided substantial help with this project.
