# Meditoos / Saba persistence migration (draft, no cutover)

Target: keep the existing Vue frontend and Cloudflare Worker API contracts.
MongoDB becomes primary persistence only after a secure runtime connection,
read/write verification, and explicit migration approval.

## Current evidence

- D1 catalogue correlated snapshot lookup scanned ~654,063 rows per call.
  PR105 replaced it with two linear reads and indexed date ranges. Do not drop
  existing D1 tables or retry full scans during quota exhaustion.
- Private Mongo `production_calendar_days_v1` has 106 indexed workshop/day
  documents containing 305 exact historical orders and 293 exact receipts
  through 1405/09/29. This is a materialized read model, not the canonical write
  store. No raw customer data was copied.
- Exact receipt rollups match all 55 existing receipt-history rows. Historical
  order rollups match 56/57 Mehr–Azar aggregate rows; one W2 discrepancy requires
  reconciliation, and Shahrivar is outside the daily snapshot coverage.
- The deployed Worker does not currently have a Mongo connection/driver, URI,
  secure gateway token or service binding. Atlas M0 network access is restricted;
  do not broaden the allowlist, expose a URI, or assume unlimited quotas.

## Canonical data boundaries

| Domain | Proposed private collection/model | Existing source and rule |
|---|---|---|
| Catalogue | goods, company + stable SKU | D1 goods_master and raw imported snapshots; one canonical identifier, raw snapshots retained |
| Production orders | production_orders, scoped header with bounded product/BOM lines and revision | Historical exact order IDs retained; intended day orders are distinct from actual reports; no stock movement |
| Reports | production_reports, source identity + bounded rows + approval status | Historical receipts, website, inbox and Google sources remain distinct; no duplicate source identity or inferred actuals |
| Plans | production_plans, workshop/month revision | Existing verified settings and demand/stock assumptions; separate from actual reports |
| Calendar | production_calendar_days_v1 materialized read model | Indexed workshop/date aggregate; rebuild from canonical order/report data after verification, not dual authoritative writes |
| Stock/formulas | separate stock movements, formula master and raw archives | Preserve precise units, original identifiers and source provenance; no estimated stock from calendar |
| Authentication/IMED | existing separate scoped data | Do not move or weaken authentication, mix Saba/Mihan company stock, or change IMED actions as a calendar side effect |

Use deterministic identifiers, unique source identities, scoped indexes
(company/workshop/date or source), strict server-side catalogue/date validation,
revision-based optimistic concurrency and explicit statuses. Cancel planned
orders through a status change (retain audit history); irreversible deletion
requires separate authorization.

## Migration gates

1. **Secure connection:** provision an explicitly authorized backend gateway on
   an existing allowlisted TLS-capable host, with a least-privilege Mongo account
   restricted to required collections; private Worker service binding or
   HTTPS/token secret. No credentials in Git/browser, no broad network exposure.
2. **Read-only parity:** compare indexed Mongo timeline response with D1
   order/receipt source counts, actual stage quantities, units, cutoff dates and
   missing records. The optional gateway adapter is disabled by default; retain
   D1 fallback. Fix the one order aggregate discrepancy before forecast cutover.
3. **Canonical import:** map company-scoped catalogue and immutable historical
   records, dry-run counts and duplicate IDs, then insert only missing records
   after approval. Keep original archive and D1 tables intact.
4. **CRUD preview:** test existing API contract against synthetic stores, then
   a specifically approved private test collection. Validate role, scope, date,
   working-day and catalogue policy, duplicate source identity, revisions,
   pending/approved reports, and no stock side effects. The included repository
   is an isolated prototype; it is not wired into live routes.
5. **Controlled cutover:** select one domain at a time; stop writes during
   migration verification, reconcile final deltas, switch the server repository
   behind a flag, verify real authorized read/write journeys, and retain a
   rollback path. Do not silently duplicate writes across databases.
6. **After verification:** monitor Atlas M0 storage/throughput and Worker
   latency, keep cache/read models correctly invalidated, and retire duplicate
   projections only with explicit user approval and recoverable backups.

No production CRUD, delete, migration cutover, paid resource, credentials,
or runtime network changes are performed by this draft.
