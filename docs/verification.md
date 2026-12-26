# Verification record · 26 December 2026

## Repeatable checks

Node 24, Windows, Wrangler 4, Cloudflare Workers Free and D1. Run `npm test` for the regression suite. Node's built-in SQLite adapter may print an experimental API warning.

- 16 tests passed, 0 failed. Covered India calendar rules, correcting a draft, rejected PINs, STOP and recovery, single reminder, refusal, abuse, script switching, brand restrictions, classifier routing, lost replies, HTTP errors, durable retries, auth isolation, scheduled pagination and human control.
- Offline replay used the organizer's 300 conversations with the clock anchored on Monday 21 December 2026. This keeps the relative dates legal. The test double accepts formatted six-digit PINs, so invalid lengths are caught locally. A separate unit test rejects a six-digit PIN. The harness compares requested actions, slots, day offsets, address fields and invalid PIN handling. Non-write cases check template selection or timer effects.
- These are **development-set scores**. The templates were inspected during implementation. The score does not measure unseen conversations, language quality or actual deliveries.

| Outcome | Passed | Total |
|---|---:|---:|
| Address update | 55 | 55 |
| Re-attempt | 97 | 97 |
| No reply | 21 | 21 |
| Return | 26 | 26 |
| Opt out | 15 | 15 |
| Polite close | 20 | 20 |
| Prepaid | 31 | 31 |
| Redirect | 18 | 18 |
| No promise | 17 | 17 |
| **Total** | **300** | **300** |

## Live checks

- A clean Chrome context opened the public URL with no login. Tested slot confirmation, takeover and release, STOP and a 375px viewport. The page width stayed at 375px. The demo begins with eight synthetic cases, two completed. Separate browser contexts exchanged a customer message and a human template during takeover. Private pilot login returned 50 rows on the first page. Searching for an older AWB outside that page returned the correct shipment.
- The sandbox initially returned repeated HTTP 500 and 504 responses during tenant creation. A later registration succeeded. The Worker used a real tenant with 2,000 seeded reports. D1 cursor checks verified paginated ingestion. The first sweep recorded 1,999 distinct reports while smoke tests changed open shipments. Page offsets can shift during writes. A targeted AWB lookup backfilled the one missing report. Repeating that lookup returned the same conversation ID. A D1 count then confirmed 2,000 cases with 2,000 distinct NDR IDs. Regular sweeps revisit open reports.
- Exercised both public evaluation hooks against the hosted TMS and read back shipment timelines. Observed REATTEMPT_SCHEDULED, PAYMENT_LINK_SENT, RTO_CONFIRMED, ADDRESS_UPDATED and CUSTOMER_OPTED_OUT. The message after STOP returned an empty list. A separate smoke run sent a duplicate Yes and verified exactly one matching re-attempt on the shipment.
- The lost-response scenario is fault-injected in the regression suite. The live sandbox was not forced to lose an acknowledgement. The test validates reuse of a write key. Ultimate deduplication depends on the provider.
- Demo data and TMS data are separate. The pilot does not send SMS, phone calls or WhatsApp notifications. No real RTO improvement, uninterrupted uptime through January or hidden-score result has been measured.
