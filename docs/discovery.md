# Pilot discovery · Dellivery NDR Rescue

## The decision

Can a multilingual web chat reach people earlier than the calling desk and reduce avoidable returns without causing duplicate courier visits? Start with consenting pilot brands and a matched comparison group. The demo uses the supplied sandbox and synthetic browser sessions.

## People and current workflow

- A cash-on-delivery customer misses the courier, has a bad address, lacks cash, requests another day or declines the parcel. The courier records a non-delivery report (NDR).
- The 40-person Gurugram desk works down a spreadsheet by phone. The brief reports roughly 35% reach, sometimes after return processing starts. Agents need context, an exception queue and a way to intervene.
- A courier needs one correct instruction before the next route is built. A duplicate visit can trigger a penalty. The transport management system (TMS) is authoritative.
- The brand pays ₹150–₹200 for each return to origin (RTO). Operations wants fewer avoidable returns and a defensible cost per rescue. Legal requires privacy and prompt opt-out.

## Pilot boundary

Poll open reports in pages even if webhooks drop. Deduplicate by tenant and report. Target a first chat within 30 minutes of the failed attempt. A chat message appears in a private web room. A real handset notification requires channel integration. Offer today through three days ahead in India time, skip Sundays, and confirm the day and slot. For a correction, capture the house number, street, landmark and PIN, keep the existing city and check the PIN with the TMS. Request its prepaid link only after approval. Clarify disputed orders and confirm a return. Route uncertainty to a person.

Send one reminder after 30 minutes of silence and queue the case for the desk 60 minutes later. These timings are pilot assumptions. Stop all further contact after one STOP acknowledgement. Close abuse politely. No concessions, payment collection, route planning, real WhatsApp delivery or outbound voice in this pilot.

## Measurement

The 18% first-attempt failure share describes all COD shipments. The brief's 31% RTO baseline is a separate measure. Confirm cohort definitions with the client before comparing.

| Measure | Definition and target |
|---|---|
| First outreach | NDRs with first outreach within 30 minutes of attempt / eligible NDRs. Aim for every eligible report. Track ingestion delay separately. |
| Reach | Customers responding / contacted customers. Compare with phone reach only after aligning denominators. |
| RTO | Mature pilot cohort ending in return / all eligible shipments in that cohort. Target below 24% in four weeks, from 31%. |
| Re-attempt success | Successful deliveries on the re-attempt / completed re-attempts. Target above 70%. |
| Resolution time | Median first outreach to acknowledged outcome, under two hours. Also report unresolved share and p90. |
| Cost | Incremental channel, compute, support and monitoring spend / incremental deliveries recovered. Investigate above ₹10. |

A successful API write is an early indicator. Only a final delivery scan can establish delivery. Randomize eligible shipments within brand, reason and region between the existing desk and assisted workflow. Compare mature cohorts, keep opt-outs out of outreach, report absolute changes and confidence intervals. At 1,000 comparable shipments, a seven-point reduction would mean 70 fewer returns and ₹10,500–₹14,000 gross avoided freight before costs.

## Risks and week one

Start with shadow recommendations and desk review. Open a small live cohort only after validating opt-outs, retries, translations and courier cut-offs. Inspect wrong addresses and unnecessary returns daily with native speakers. Track duplicates, unsafe promises, contact after STOP, 429s, timeouts, unverified writes and queue age. Pause affected automation immediately on duplicate bookings or contact after STOP. Reconcile with dispatch and notify the desk. Agree on identity verification, retention, operating hours, consent, escalation staffing and rollback authority before real customer use.
