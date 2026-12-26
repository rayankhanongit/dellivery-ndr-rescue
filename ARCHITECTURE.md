# How Rescue Desk works

```mermaid
flowchart LR
  T[Sandbox TMS] -->|open NDR pages| C[Minute scheduler]
  C --> W[Cloudflare Worker]
  E[Evaluation POST] --> W
  W --> A[Conversation state machine]
  A --> L[Local intent classifier and language templates]
  A -->|check PIN or confirmed action| R[Rate limited TMS client]
  R -->|Bearer and stable write key| T
  W <--> D[(D1)]
  D -->|Grouped counts only| I[Recovery insights]
  I --> O
  O[Operator inbox] <--> W
  H[Private customer web chat] <--> W
  W -->|public demo only| S[Simulated adapter]
```

## Two ways to start

The scheduler polls two pages of up to 50 open events per minute using a server-side pilot key. It saves each page and the next cursor together, then waits five minutes after the last page. Each full pass over 2,000 rows takes about 20 minutes under ideal conditions. Polling avoids reliance on the unreliable webhook. Changing page offsets can skip events until the next pass. Backlogs and outages can miss the 30-minute objective.

An evaluator supplies an AWB and sandbox key. The Worker requests a filtered open report, checks the exact AWB and reuses its conversation on duplicate intake. The desk's pilot login is scoped to the configured tenant. Evaluator tenants stay isolated. The unauthenticated demo creates eight synthetic conversations per random browser session, including two completed examples. It exercises the same state transitions with simulated write acknowledgements and a short PIN allowlist.

## Storage and ownership

| D1 table | Key and contents | Purpose |
|---|---|---|
| chats | UUID primary key, unique scope + shipment, JSON data, due, updated, lease | One NDR per tenant, ordered transcript, decision, reminder timer and in-flight action. Shipment uses the NDR ID with AWB fallback. |
| secrets | Scope to encrypted credential | Resolve an evaluator key on subsequent turns. AES-GCM with random IV and a separate Worker secret. |
| pace | Tenant to next available millisecond | Atomic reservation across Worker instances. |
| sync | Single pilot cursor and last completed time | Resume pagination. |
| suppression | Tenant-specific contact digest | Skip known opted-out contacts where phone is supplied. |

Scope is a key digest or a demo session namespace. The phone is discarded after calculating the suppression identifier. The case data contains times, brand, AWB, city, reason, language, messages, draft, pending proposal, outbox, outcome and human-control flags. A single JSON document makes a turn easy to save atomically. Longer transcripts would benefit from normalized event rows, snapshotting and retention limits.

## Decision and write path

1. Customer input enters the Worker. Check STOP first, including in human mode. Suppress post-closure messages. Detect script and common Roman Hindi words. Apply safety checks, parse structured fields and use a local character trigram classifier for ambiguous routing. Score each example separately. For an uncertain match, ask for clarification or redirect. Native digits and time phrases are normalized separately from the original address.
2. Draft fields survive incomplete turns. Read the TMS PIN service before offering an address change. A proposal is a question. A separate affirmative answer authorizes its write. The outbox is saved before the network call. A changed request invalidates the earlier proposal.
3. Reserve one request every 2.1 seconds per tenant across all isolates. Reject excessive queue depth. Retry temporary network errors, 429s and 5xx up to five attempts with exponential delays and jitter. Honor numeric Retry-After values. Client redirects are disabled to protect the credential.
4. The idempotency key hashes the NDR, AWB, operation and canonical payload. A lost response and a later outbox replay use the same key. The sandbox must deduplicate it. Permanent errors go to the desk. Temporary uncertainty stays pending. An expired date requires review. A STOP failure suppresses locally even while the external update is pending.
5. Release the lease after saving. An overlapping turn gets 409. After a crash, a lease expires in three minutes. A timer updates a conversation only if its version is unchanged and it is unlocked. The scheduled handler checks up to 24 due cases per minute, including at most two outbox replays. Reminders can lag during bursts. A successful TMS response closes the action. Payment links and address updates can leave the shipment itself in NDR.

## Reading the dashboard

The inbox calculates a median and counts from loaded rows. Insights issues an on-demand GET /api/insights. A bound scope restricts the SQL query to the current demo or pilot. D1 groups by failure reason, final action and elapsed-time bucket. Only these fields and counts leave the aggregate endpoint. The browser draws a snapshot across the entire scope. Changing the scenario slider requires no server request.

Potential freight avoided = confirmed recovery actions × assumed prevention share × ₹150–₹200. The share starts at 50% for illustration. Returns, opted-out customers and unresolved chats never enter the recovery numerator. The time chart includes acknowledged returns. No financial outcome is recorded in the TMS.

## Trade-offs and failure boundaries

- Local similarity matching and explicit rules keep sensitive text in the Worker. Decisions are explainable and require no inference credits. Unfamiliar dialects, conflicting intents and unusual address formats can need manual review.
- A web chat supports real two-way testing in separate browser tabs. There is no push notification or proof that a customer read the message. The dashboard refreshes every 15 seconds in demo mode or 60 seconds in pilot mode when visible, with drafts protected. Customer chat checks every ten seconds.
- Private room URLs are bearer capabilities. Anyone with a link can reply. Operator replies are approved templates. This is a sandbox, with no production identity verification, role hierarchy or compliance certification. Free-tier quotas can interrupt service. The demo expires inactive sessions after about a day. Production would require retention enforcement for pilot data, key rotation, stronger access controls, abuse limits and a dead-letter queue.
- Timeline rows represent business events. Network retries are internal. Acknowledged outcomes are operational proxies. Add final delivery scans and reconciliation against courier manifests before estimating real savings.
- The live deployment uses plain browser JavaScript, CSS and a Worker. No framework build server, paid database, external LLM or phone service runs in the request path.
