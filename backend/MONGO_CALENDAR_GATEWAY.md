# Private calendar read adapter

The calendar history adapter is optional and disabled by default. It preserves the
existing authenticated timeline response (`historical`, `observedCapacity`,
`received`, and the unified reports projection). No frontend change is needed.

- The verified Mongo read model is **saba_meditoos.production_calendar_days_v1**,
  indexed by workshop/date. It is an additive historical snapshot, not an
  authoritative live order or stock ledger.
- The gateway host must already be authorized by the Atlas network policy and
  use a TLS Mongo connection with a read-only account restricted to the calendar
  collection. Do not copy a Mongo URI into Git, browser storage, or public assets.
- Inject the established database handle into `createCalendarGateway` in
  `saba-mongo-calendar-gateway.mjs`, and mount its request handler at
  `GET /v1/calendar` on an approved private HTTPS backend.
- Give the Worker a private `SABA_MONGO_CALENDAR_TOKEN` (at least 32 characters)
  and either a configured service binding `SABA_MONGO_CALENDAR_GATEWAY` or the
  approved HTTPS endpoint `SABA_MONGO_CALENDAR_URL` ending in `/v1/calendar`.
  Never put the token in a URL or browser.
- The Worker checks manager authentication **before** reading the gateway,
  validates workshop/date/source scope and exact record identities, and does
  not use a gateway when its configuration is absent or invalid. Existing D1
  remains the fallback.
- The authoritative order and receipt sources, live report queues, and planned
  order/settings writes remain unchanged. The gateway is read-only. The calendar
  snapshot does not contain complete earlier order history needed to replace all
  month-order forecasts; do not switch forecast inputs without reconciliation.

## Activation gate

Before setting any production gateway configuration, verify the approved backend
host can connect with TLS under existing Atlas access restrictions, check the exact
106 day / 305 order / 293 receipt snapshot counts, test the selected workshop/day
against known receipts, verify anonymous denial, and compare the timeline
payload to the current source. Do not claim Mongo is active until this is proven.

No new host, credentials, network allowlist, paid plan, or runtime database
connection is created by these source changes.
