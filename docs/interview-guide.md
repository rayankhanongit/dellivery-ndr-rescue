# Rescue Desk in plain language

Study in three passes. First try the walkthrough in section 2. Then open each linked file and follow its inputs and outputs. Finally, close this document and answer section 10 aloud. Be clear about what you have personally checked and where you used AI assistance.

## 1. What problem does this solve?

A courier reaches a customer's building. The phone is switched off. The courier records a failure and leaves. A support agent may call hours later, after the parcel has begun its return trip. A seller can lose ₹150–₹200 on that trip. Rescue Desk puts a message in a web chat, helps the customer choose a valid next step and tells the courier's system what was agreed.

| Term | Meaning here |
|---|---|
| FDE | Forward deployed engineer. Learn how the client's team works, integrate with its software and measure the change. |
| COD | Cash on delivery. Payment is due when the parcel arrives. |
| NDR | Non-delivery report. One failed attempt, with a reason and a unique report ID. |
| AWB | Air waybill. The tracking number of the shipment. One shipment can have several reports. |
| RTO | Return to origin. The parcel goes back to the seller. |
| TMS | Transport management system. Its record is the one the courier acts on. |
| Tenant | A separate sandbox account with its own reports and secret API key. |
| API | An agreed format for two programs to exchange requests and answers. GET reads. POST submits information. JSON is the format used here. |
| Worker | A small JavaScript program running on Cloudflare. Each request can run on a different machine. |
| D1 | Cloudflare's database using SQLite. It keeps records after a Worker finishes. |
| Cron | A timer that asks the Worker to run a background task every minute. |
| Idempotency | Retrying the same business operation has the effect of doing it once. |
| PII | Information such as a phone number or street address that can identify someone. |

The public demo is a practice environment. The private pilot and evaluator use the actual sandbox. No parcel, real phone message, refund or payment is created by the demo.

## 2. Follow one delivery from failure to confirmation

1. Open the [demo](https://dellivery-rescue.rayankhanongit.workers.dev). Search for DEMO10482. This customer was unreachable. A fresh demo starts with eight cases, two completed examples and one evening proposal awaiting confirmation.
2. Click **Customer chat**. Check the proposed day and evening slot. The demo picks tomorrow unless that falls on Sunday, in which case it picks the day after tomorrow. The browser sends a correction when you type “Morning instead”.
3. The browser sends text to the Worker. The Worker reserves the conversation so that two replies cannot edit it at once. It reads the saved language, previous messages and any incomplete answer.
4. The agent finds a date and a slot. It works in India time. It saves a proposal and repeats it to the customer. At this point there is **no booking**.
5. Look for the corrected morning proposal. Check that the date stays the same. Type “Yes”. Only now can the agent save an approved request and call the TMS adapter.
6. The demo adapter simulates success. In the pilot the adapter sends a real POST to the TMS with an idempotency key. If acknowledged, the agent records the outcome, closes the chat and updates the inbox. Refresh the desk if needed.
7. The demo now shows three confirmed rescue actions across eight contacts. Three divided by eight is 37.5%, displayed as 38%. A courier scan is still needed to know whether any package arrived.

8. Open **Insights**. Three recovery actions at a 50% assumed prevention rate represent 1.5 expected avoided returns in a scenario. Multiply by ₹150 and ₹200 to get ₹225–₹300. Moving the slider changes only the estimate. It never changes orders or claims a verified saving.

Try the same idea with an address. Use DEMO10483 and send “Flat 8, Lake Road, near Main Gate, PIN 999999”. Send “110016” after the rejection. The draft preserves the address while replacing only the PIN. Confirm, then read the activity history. This example tests both field collection and the difference between six digits and a serviceable location.

### How to read the code

A function is a named operation. Inputs appear in parentheses. A return value goes back to the caller. Some functions also change a record, send a request or draw a screen. A function marked async can wait for a result with await. An arrow such as `x => x.awb` is a short function. In a list, map transforms each entry, filter keeps matches, find picks the first match and some asks if any item matches. A regular expression searches text for patterns. The optional operator ?. safely reads a field that might be missing. The operator ?? chooses a fallback when a value is absent.

In these files `s` usually means a shipment, `c` a conversation, `p` an action, `io` the functions available to talk to storage and the TMS, and `env` the bindings supplied by Cloudflare. Most agent functions edit c directly. The Worker then saves the updated object.

## 3. File map and setup

| File | Open it to understand |
|---|---|
| [README.md](../README.md) | How to run, configure, evaluate and deploy. It also records AI assistance and limitations. |
| [ARCHITECTURE.md](../ARCHITECTURE.md) | The diagram, storage layout, failure handling and design trade-offs. |
| [docs/discovery.md](discovery.md) | What the client said, which decisions are assumptions and how to measure improvement. |
| [docs/verification.md](verification.md) | Which checks ran, their results and what those results cannot prove. |
| [docs/interview-guide.md](interview-guide.md) | This reading guide and the practice questions. |
| [.gitignore](../.gitignore) | Keeps private inputs, environment files, tool state and installed dependencies out of new Git commits. It cannot erase a secret already committed. |
| [.env.example](../.env.example) | Lists safe placeholders. Actual keys stay in local private files or Worker secrets. |
| [package.json](../package.json) | Names the project, selects JavaScript modules and defines test, eval, dev and deploy commands. Wrangler runs the Worker. Prettier formats code. |
| [package-lock.json](../package-lock.json) | npm's generated list of exact versions, package locations and integrity checks. npm ci uses it for a reproducible install. |
| [wrangler.jsonc](../wrangler.jsonc) | Maps requests to src/worker.js, static files to public, D1 to DB, the timer to every minute, and the grader flag to true. Deployment needs the correct database ID. |
| [schema.sql](../schema.sql) | Creates tables, indexes and the initial feed cursor. Reapplying the schema keeps existing rows. |
| [public/_headers](../public/_headers) | Static page rules limit resource loading, block framing and avoid sending the page URL as a referrer. |

The remaining files contain the program and tests. Sections 4–9 cover them in execution order. Installed packages, generated cache files and private credentials are outside the repository.

### The five database tables

- **chats** holds one record per tenant and report. Its id is a random conversation identifier. Its JSON data holds messages and decisions. due tells the timer when to check again. updated helps reject stale changes. lease is the deadline for a temporary editing lock. Two indexes speed up upcoming work and the inbox.
- **secrets** stores an evaluator credential in encrypted form because later evaluation requests carry only the conversation ID. Losing the separate encryption key would prevent reading old credentials.
- **pace** records the next time each tenant can call the sandbox. This works even when two Workers run in different locations.
- **sync** remembers the next feed page and when the last sweep finished. INSERT OR IGNORE avoids resetting the cursor.
- **suppression** records a tenant-specific digest of a contact who opted out. An identifier derived from a phone is still sensitive. Raw phone numbers are unnecessary for matching.

## 4. Entry point and storage · [src/worker.js](../src/worker.js)

Start with the exported fetch and scheduled functions. The rest of the file supports them.

| Function | Inputs, result and side effects |
|---|---|
| fetch | Cloudflare supplies a request and environment. Calls route and turns errors into small JSON responses without printing user input or credentials. |
| route | Checks method, origin, JSON type, size and access. Routes to a room, grader, demo or desk handler. A public session ID scopes a demo. A separate bearer key opens the pilot. |
| json | Takes a body and status. Builds a response with caching disabled, so a shared browser cache should not retain the transcript. |
| messages | Converts one answer to the grader's array shape. Silence becomes an empty array, including after STOP. |
| b64 / bytes | Convert binary values to storage-friendly text and back. Encoding alone provides no secrecy. |
| vault | Uses the private VAULT_KEY and AES-GCM to encrypt an evaluator key with a fresh random starting value, or decrypt it for a later turn. The browser never needs this secret. |
| query | Takes SQL and separate values. Binds the values as data, preventing a customer's words from becoming SQL instructions. The caller chooses first, all or run. |
| real | Connects a tenant's key to the TMS client and supplies a callback to reserve a rate-limit slot before every attempt. |
| insert | Stores a new chat. The unique tenant and report pair prevents a second opener when a report is repeated. |
| contact | Takes the shipment and tenant key. Normalizes the phone to its final ten digits and computes a tenant-specific digest. Missing phone returns null. |
| begin | Takes AWB and key, looks up the NDR, builds its opener, checks suppression, stores the encrypted key and returns the saved conversation ID and first message. |
| channel | Chooses the simulated or real adapter. The real path decrypts a stored evaluator key or uses the configured pilot key, checks its scope and returns PIN and write functions. |
| change | Claims a conversation by ID and optional scope for up to three minutes. Calls the supplied action, saves its result and releases the lease. A competing writer gets 409. |
| save | Defined inside change so it remembers this row and its lease. Saves the JSON, a retry or reminder deadline and optional release. It checks for STOP and records suppression before contacting the TMS. |
| operator | Accepts takeover, release or a permitted template. Taking control cancels the pending proposal. Closed and in-flight cases are protected. |
| list | Returns up to 50 rows in update order for one scope. Pilot search filters by AWB, brand, city, status and reason before pagination. It removes the contact digest from the response. |
| insights | Reads the tenant identifier and asks D1 for counts grouped by reason, outcome and elapsed-time band. Returns a small table without customer text. Unlike list, it includes every page in that workspace. |
| scheduled | Runs without a browser. Checks due cases, advances reminders, retries pending writes, expires old demo sessions and polls pilot pages. Cursor updates and inserts share a batch so an interrupted import can safely restart. |

The anonymous callbacks inside route hand the selected case to turn or operator. The callbacks in scheduled extract case IDs, turn feed rows into new conversations and flatten their fields into groups of SQL values. A timer update checks the previous updated value and requires an unlocked record. This protects a customer reply that arrived while a reminder was being prepared.

## 5. Conversation decisions · [src/agent.js](../src/agent.js)

Think of three stages. **draft** contains incomplete information. **pending** contains exactly what the customer has been asked to confirm. **outbox** contains an approved change that needs a confirmed TMS result. They answer different questions, so they must not be merged.

| Function or setting | What it does and why |
|---|---|
| brands and policy | Select the brand's tone, languages and permitted changes. Wakefit has a formal opener. The default is friendly. A disallowed operation goes to the desk. |
| log | Appends an event, role and time to the case timeline. This is application data, separate from infrastructure logs. |
| reply | Adds a customer-visible message as agent or operator and returns the same text to the caller. |
| start | Converts an NDR, new ID and timestamp into a waiting case. It chooses a reason-specific opener, handles a “not ordered” courier note and schedules a first reminder. |
| tick | Takes a case and time. Skips answered, early, closed and manual cases. Sends one reminder when due. The following due check hands off without another message. |
| language | Looks for Devanagari, Tamil, familiar Roman Hindi words and English cues. Keeps the previous language on short ambiguous input such as a PIN. |
| dateAt | Adds the India offset of 5 hours 30 minutes and a day offset to an instant, returning a calendar date in YYYY-MM-DD format. |
| validDate | Checks that the proposed date equals one of today through day three and is not Sunday. Used at proposal and again before writing. |
| schedule | Extracts an ISO date, weekday or relative day and one of three slots. “Day after tomorrow” must be checked before “tomorrow”. It returns partial fields too. |
| parseAddress | Copies the previous draft, reads a PIN, separates a landmark and keeps a numbered address line. It accepts markers like “near”, “ke paas” and “அருகில்”. The original city is kept. |
| affirmative | A pattern for explicit acknowledgements in four language styles. An unrelated yes cannot authorize a write without a pending proposal. |
| isStop | Recognizes STOP and common opt-out phrases. Distinguishes a complaint like “stop wasting my time” from an opt-out command. |
| summary | Combines localized action text with a proposed slot or corrected address for read-back. |
| propose | Enforces brand and payment eligibility, saves the proposal and requests a separate confirmation. No TMS change occurs here. |
| handoff | Sends a short review message, pauses automation, cancels reminders and clears pending approval. |
| close | Records closure time and state, disables the timer and clears the outstanding question. |
| commit | Sends a saved outbox action. On acknowledgement, records the outcome. On temporary failure it keeps the outbox for retry. A permanent rejection needs an operator. STOP suppresses further conversation locally even if the provider fails. |
| turn | Coordinates one incoming customer message. It enforces opt-out, manual mode, abuse and promise rules, evaluates confirmation, then extracts actions and incomplete fields. It can ask a question, check a PIN, save and commit a write, hand off or remain silent. |

Read turn from top to bottom. Early returns matter. For example, if a customer sends STOP during takeover, the opt-out branch runs before the manual-mode branch. If someone asks for a discount while a return is awaiting approval, the proposal is cleared. A later “Yes” cannot accidentally confirm that return.

### Language and intelligence

[**src/copy.js**](../src/copy.js) contains languages and phrases. Every phrase has four columns in the same order. **say** takes a conversation and phrase key, finds the selected language column and returns the approved sentence. Unknown keys use a delivery-focused fallback. Fixed text keeps monetary promises out of the agent's own copy.

[**src/model.js**](../src/model.js) is a small local text classifier. **vector** splits words into overlapping groups of three characters. For example, “slot” contains “slo” and “lot”. It counts the groups and normalizes the counts so a longer sentence does not win simply because it is longer. At startup, **exemplars** keeps a vector for every example. Earlier versions averaged examples of one type together. A rare Tamil phrase could be diluted by several English phrases. **classify** compares the input with each phrase and keeps the best score for each intent. Multiplying corresponding normalized values and adding them produces cosine similarity. A perfect match scores 1. The best score has to beat the runner-up by at least 0.08. The minimum score is 0.46 for prepaid and return suggestions and 0.34 otherwise. These are heuristics, not probabilities. The default response redirects to delivery options. Similarity can suggest a question, never approve its own action.

[**src/language.js**](../src/language.js) prepares a customer's message. **digits** turns Hindi or Tamil numerals into standard digits and joins a PIN like 110 016. **normalize** standardizes punctuation, spelling, Hindi and Tamil weekdays, time abbreviations and written day counts. It also recognizes explicit corrections. The address parser receives the original spelling with digit normalization only. **uncertain** detects competing dates, incompatible slots, negated instructions and conflicting actions. It clears the old draft through turn and asks for one clear choice. The phrase list in copy.js supplies the localized clarification. This does not cover every way someone might contradict themselves.

This is a hybrid of local natural-language classification, explicit extraction and a state machine. It has no generative model or paid inference call. A classifier can choose a question. It cannot independently commit a return. The trade-off is limited coverage of unfamiliar wording. A next experiment would use a held-out set of paraphrases and native-speaker review.

[**src/demo.js**](../src/demo.js) provides **serviceable**, which checks membership in the demonstration PIN list, and **demo**, which builds eight cases using start. Its asynchronous map creates synthetic conversations. An initial evening proposal is prepared for the first case. Two others go through turn with a no-operation write function and adjusted example times so the dashboard has meaningful starting metrics. Real evaluation does not use these PINs or fake acknowledgements.

## 6. Talking to the transport system · [src/tms.js](../src/tms.js)

| Function | Explanation |
|---|---|
| wait | Resolves a promise after a number of milliseconds. It lets the Worker wait without a busy loop. |
| problem | Creates a safe error with an HTTP status and permanent flag. Callers can distinguish invalid input from a temporary outage. |
| digest | Converts a string into a stable SHA-256 hexadecimal identifier. The same input produces the same result. This is used for scope and deduplication. |
| reserve | Atomically reserves a request slot in D1. Consecutive slots are spaced by 2,100 ms. Sixty seconds divided by 2.1 is about 28.6, leaving margin below 30 requests per minute. An excessive queue gets 429. |
| client | Takes the key, pacing function and optional network and sleep functions. Returns a set of methods sharing those settings. Tests replace network calls and waiting with local functions. |
| request | Adds bearer authorization and, for writes, the idempotency key. Uses a 12-second request timer. Retries temporary errors up to five total attempts, with growing delays and a small random extra delay to avoid simultaneous retries. Cancels its timer in finally. |
| page | Requests one open-NDR page, optionally filtered by AWB. Returns the rows and next page number. A null next page ends a sweep. |
| lookup | Calls page for one AWB and verifies an exact match. An empty or mismatched result yields 404. |
| pin | Queries the serviceability endpoint. Only an explicit true is accepted. A network error asks the customer to retry. |
| write | Converts the confirmed action to a path and exact body. Builds a stable write key, then calls request. |
| shipment | Reads the final shipment for smoke-test verification. Its result contains the provider's timeline. |

| Internal decision | POST after /v1/shipments/{awb}/ | Body fields |
|---|---|---|
| reattempt | reattempt | date, slot, note |
| address_update | address | line1, landmark, city, pincode |
| prepaid | payment-mode | mode set to prepaid |
| rto | rto | reason |
| opt_out | opt-out | Empty object |

### The interview's most important failure case

A customer confirms Tuesday evening. The Worker saves the action, sends it and the TMS books a visit. The response never arrives. The Worker cannot infer whether the booking succeeded. It computes the same idempotency key from the report, AWB, operation and payload on every retry. The TMS recognizes a duplicate and should return the earlier result. A fresh key on every retry would defeat this protection.

There are three safeguards. A database uniqueness constraint prevents duplicate intake. The lease protects simultaneous edits. The provider key protects the external effect across crashes. These solve different problems. If the TMS stops honoring keys, the application alone cannot guarantee one courier visit. Pause automatic replay and reconcile the shipment timeline with dispatch.

## 7. The operator interface

[**public/index.html**](../public/index.html) provides the page structure, search controls, metrics, inbox, chat, details, activity and login dialog. [**public/style.css**](../public/style.css) supplies layout, responsive breakpoints, focus outlines, message bubbles and status colours. A media query changes the three-panel layout into a vertical mobile flow.

[**public/desk.js**](../public/desk.js) connects the interface to the API.

| Function | Browser behaviour |
|---|---|
| $ | Finds an element by its HTML id. |
| esc | Escapes special characters so dynamic text is displayed as text instead of executable HTML. |
| hour / reason | Format a timestamp in India time and translate a failure code into an inbox label. |
| badge | Chooses a status colour and escapes the displayed state. |
| api | Sends a request with the browser's session ID and, for the pilot, operator authorization. Returns parsed JSON or raises an error for the screen. |
| metrics | Counts loaded contacts and acknowledged outcomes, computes the rescue percentage and calculates the median resolution time. For two middle values it averages them. |
| showView | Responds to Inbox and Insights buttons. Fetches the workspace summary on demand, updates the active navigation and preserves the existing inbox. Reopen Insights to refresh the snapshot. |
| render | Applies search and filters, selects a matching case and redraws the conversation, room link, timeline and details. It skips rebuilding an unchanged conversation to protect typing. |
| compose | Chooses demo customer input, confirmation chips, approved operator templates or a closed-state message. In the pilot the customer must use the separate room. Its submit callbacks call send. |
| load | Fetches the list, initializes a fresh demo if necessary, fetches extra requested pages, then updates metrics, UI and sync time. The internal pageAt helper chooses the pilot search or demo endpoint for a given offset. |
| run | Prevents overlapping browser actions, catches connection errors and resets the busy flag even on failure. |
| send | Captures the selected case ID, submits a message or operator action, then reloads the list. |

The list click handler changes the selected ID. Search and both dropdowns call render. For pilot searches, reloadFilters waits briefly for typing to pause and requests matching cases from the entire tenant. Refresh calls load. Load more increases the page limit. The pilot button opens the dialog and its form saves the key in the current tab's session storage. Cancel closes the dialog. New demo clears the session and reloads. The interval callback refreshes visible, idle views. The private key should stay on a trusted device.

### How to explain the charts

[**public/insights.js**](../public/insights.js) runs in the browser. **summarize** adds the counts from SQL. Successful recovery actions are retry, address correction and prepaid switch. A confirmed return is resolved but excluded from recovery. **fmt** formats numbers with Indian digit grouping. **bars** converts a count into a percentage of the appropriate denominator. **drawReport** builds the reason chart, ring of outcomes, time bands and slider. Its inner **estimate** function reads the assumed percentage, calculates both ends of the freight range and updates the output without another request.

The inbox tiles describe loaded cases, including the selected pilot filters. Insights covers the whole workspace. The four resolution bands are under 15 minutes, 15–59 minutes, 60–119 minutes and at least 120 minutes. A closed abuse case or STOP does not count as a resolved delivery outcome.

The screenshots are separate static documentation files. [docs/images/inbox.png](images/inbox.png) shows the active chat, [docs/images/insights.png](images/insights.png) shows the calculation, and [docs/images/inbox-phone.png](images/inbox-phone.png) and [docs/images/insights-phone.png](images/insights-phone.png) show the narrow layouts. They contain fictional demo data.

## 8. The customer interface

[**public/chat.html**](../public/chat.html) is a separate chat page with a message area and form. [**public/chat.js**](../public/chat.js) reads a random conversation ID from the URL fragment. **refresh** fetches the room, creates message elements using text content, scrolls to the latest message and hides the form on closure. The form's onsubmit function prevents a normal page reload, disables duplicate sending, posts the text, refreshes and restores the input. A ten-second interval checks for operator messages when visible.

Try takeover with both tabs open. The customer can still type while automation is paused. The operator is restricted to approved templates so they cannot accidentally offer compensation. Anyone holding the private room link can reply. Real deployments need verified customer identity and expiring links.

## 9. Tests and evidence

[**scripts/eval.js**](../scripts/eval.js) runs from top to bottom. It reads one JSON conversation per line, creates a case using a fixed Monday and feeds in customer turns. Its fake pin accepts valid-length PINs. Its fake write records the proposed result and counts mutations. For empty conversations it advances the clock. The comparison checks the action and applicable fields against gold labels only after running the case. It counts successes and divides the supplied run cost by confirmed rescue proxies. It reports failures by case ID, keeping customer text out of output.

[**scripts/smoke.js**](../scripts/smoke.js) checks the public URL. The **post** helper sends JSON, checks HTTP success and verifies the messages array. With explicit shell variables for a disposable shipment, the script opens a conversation, chooses the next valid morning, confirms twice and reads the TMS timeline. It asserts the exact slot and one booking. This changes sandbox state.

[**test/agent.test.js**](../test/agent.test.js) uses **fixture** to create an isolated case, fake PIN lookup, list of recorded writes and send helper. Its 13 named test callbacks cover dates, corrections, PIN recovery, STOP, reminders, cancelled proposals, abuse, languages, brand permissions, classifier routing, lost replies, delayed recovery and permanent errors. The lost-reply fake throws once, then returns 500 and 429 before succeeding. A Set checks that every attempt reused the same key.

[**test/worker.test.js**](../test/worker.test.js) uses **setup** to create a temporary in-memory SQLite database. Its prepare and bind methods adapt SQL to the D1 shape. first returns one row, all returns many, run executes a change, and batch executes a list. The local post function creates a fake HTTP request. Four tests exercise the evaluator and opt-out across shipments, pagination and reminders, session isolation with operator control and private grouped analytics. The open helper starts a case with a fake key. Mock fetch callbacks return artificial reports and record requested operations. These tests never require a paid API.

[**test/challenge.test.js**](../test/challenge.test.js) holds 32 original cases in a table. Each row supplies messages, an expected action and optional expected fields. The test callback records every write, rejects actions taken before approval and checks the final slot, address or safe response. The first run passed 14. Examples that failed included two competing days, split PINs and negative corrections. After fixes all 32 pass. They are now regression tests. You cannot describe them as unseen evidence.

[**test/insights.test.js**](../test/insights.test.js) has four test callbacks. They check the recovery denominator, zero cases, disputed charges and Roman Tamil replies. The additional API test in worker.test.js opens two demo sessions and verifies that querying one returns only eight scoped records summarized without raw messages.

[**scripts/probe.js**](../scripts/probe.js) is a separate offline experiment. Each of four language patterns is paired with each of three slots on each of seven days. Its fake write function records the proposed payload. It checks that confirmation is required, the next date is correct and a Sunday never results in a booking. That gives 84 combinations. It tests calendar behavior across languages. It cannot tell us how well the agent understands an arbitrary new sentence.

Read [the verification record](verification.md) before quoting numbers. 300/300 means the supplied cases passed under the stated assumptions. There was no independent holdout. 183 positive actions are a proxy. The application cannot infer successful deliveries from those writes alone.

## 10. Rehearse the conversation with the interviewer

**Why did you choose this scope?** The client loses money when a recoverable delivery goes back. The high-value path is timely contact, confirmation and one correct TMS change. A web chat lets us test that path without telecom charges or collecting real payments. Voice would require consent, a provider and separate failure handling.

**How much money could this save?** If two comparable groups of 1,000 shipments differ by seven percentage points in RTO, the difference is 70 returns. At ₹150–₹200 each, that is ₹10,500–₹14,000 gross avoided freight. Subtract support, infrastructure and channel spend. This is an illustration, not a measured pilot outcome.

**Why not ask an LLM to make the entire decision?** The date window, PIN lookup, opt-out priority and confirmation requirement have exact rules. Keep them testable. Local language matching helps with routing and avoids transmitting raw text to another provider. It can miss an unfamiliar phrase, so uncertain cases need clarification and a human route.

**What happens if a customer types STOP twice?** The first turn records local suppression, calls the opt-out operation and acknowledges once. Later turns return an empty array. Test this during human mode and during an outage.

**Why does the dashboard say rescued when the payment link is unpaid?** The tile is an operational indicator of a confirmed recovery action. Payment and delivery require separate downstream evidence. In a rollout I would report link sent, paid, dispatched and delivered as separate stages.

**What broke when the inputs changed?** One customer sentence contained both “not morning” and “evening instead”. The parser previously preferred the first slot word it recognized. The correction rule now extracts the replacement and asks for confirmation. If the customer gives two alternatives without choosing, the bot asks again. Demonstrate this by typing “Tuesday morning or Wednesday evening” and then “Yes”. Check that nothing is booked.

**Why use local inference?** The entire similarity calculation fits inside the free Worker. It has no inference API bill and sends no addresses or phone numbers to a model provider. It is a small example-based classifier with limited understanding of new phrasing. The safest response to unclear input is a follow-up question or human review.

**What would you improve first?** Compare actual delivery scans with commitments, add verified access and retention controls, reduce timer backlog, and test natural customer language on unseen cases. Use customer corrections and operator overrides to find systematically misunderstood requests.

### Role-play with the operations head

> I’m sorry we sent the courier at the wrong time. I’ll pause retries on this case and ask dispatch to check the active manifest before we create any new visit. I’ll compare the customer's last confirmed date and slot with the saved action, its write key and the TMS timeline. If we interpreted the date incorrectly, we’ll reconfirm with the customer and coordinate a single correction with dispatch. If the same action appears twice, I’ll check whether the retry used the same key and whether the TMS deduplicated it. I’ll report the affected shipments and next update time, then add a regression test before reopening that flow.

Do not claim the API can cancel a booked visit. No cancellation endpoint was supplied. A human dispatcher must coordinate that correction. Preserve the timeline and avoid blaming the customer or courier.

### What to measure in week one

- Days 1–2: shadow the desk. Compare suggested actions with human decisions. Check contact delay, data accuracy, opt-out compliance and messages in each language.
- Days 3–4: start a small controlled cohort. Track response rate, operator overrides, duplicate bookings, unverified writes, reminder delay, serviceability rejection and time to resolve.
- Days 5–7: compare against the existing desk by brand and reason. Report unresolved cases separately. Review delayed outcomes after delivery scans mature. Investigate cost per incremental delivery above ₹10.
- Stop the affected automation on duplicate bookings, inappropriate promises or outreach after opt-out. Review with dispatch and legal before restarting.

### Three lines for the submission form

Rescue Desk helps customers resolve failed deliveries in English, Hinglish, Hindi and Tamil through a web chat.\
A local intent classifier and confirmation rules run on Cloudflare Workers with D1, safe TMS retries and an operator inbox.\
The dashboard estimates freight savings. Next I would validate them against delivery scans and a control group.

### Before signing the form

Run the tests, repeat the demo and explain the difference between an NDR, an approved action and a delivered parcel without looking here. Make one small change yourself and predict which tests should change. Describe the substantial AI assistance accurately. Only sign a declaration that you can truthfully make.
