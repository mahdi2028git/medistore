# Saba production storage: bounded read model and staged Mongo migration

This is **pre-cutover code**, not a live database switch. The checked-in module is read-only, defaults to off, and contains no live credentials or records. It is not called by current production routes.

## Single canonical source after the cutover

Keep one permanent collection per entity in the existing Saba database; do not make a new collection for every release. Stable ID, schema version and an append-only audit trail are distinct from software version. Do not copy raw input sheets into active records or treat an archive as current production.

- production_orders: stable ID saba:<fiscal-year>:<period>:<orderId>, one order header, exact product code/unit/quantity. Bounded requested material details may be embedded as a separate detail projection, never used as completed production. Source-only rows have recordRole:evidence_only; operational rows have recordRole:operational_projection.
- production_receipts: stable ID saba:<fiscal-year>:<period>:<receiptHeaderId>:<receiptItemId>, separate from order and material consumption. Preserve source unit, display unit, warehouse, stage and finalEquivalent. Held receipts must have finalEquivalent:0. Preserve unresolved source-vs-current conflicts with both values in restricted audit evidence, not silently replacing a current quantity.
- production_reports: one submission per idempotency key and workshop/date. Bounded report product/material rows belong together; larger raw scans/binary chunks remain in the private source archive. A pending/unverified report never creates a receipt or warehouse movement.
- Catalog, formula, consumption and movement records use exact source IDs and references; formula header summaries are not component formulas. Separate private source digests and evidence from canonical operational collections. Never add duplicate receipt and movement evidence to the same production total.
- Daily aggregates group approved, final-equivalent receipts by workshop, exact product code, display unit and date, and are recalculable. No arbitrary mixing of pieces, sets, metres or evidence-only records.

## Read pattern

frontend/server/utils/saba-mongo-read-adapter.mjs takes an already authenticated/scope-limited Mongo Db from a backend connection. It exposes fixed order and receipt projections only; never returns original documents or accepts an arbitrary collection/MQL filter. It uses month/workshop/role scope, 50 default / 100 maximum records, (date,_id) keyset cursor, explicit projection and bounded query time. Receipt daily totals run as a Mongo aggregation, not a bulk Worker loop.

Initial indexes after approval (confirm with explain before adding more):

    db.production_orders.createIndex({workshop:1,recordRole:1,date:1,_id:1})
    db.production_receipts.createIndex({workshop:1,recordRole:1,date:1,_id:1})
    db.production_receipts.createIndex({workshop:1,recordRole:1,finalEquivalent:1,productCode:1,displayUnit:1,date:1})

Add a report lookup index on workshop/date plus stable id when the report repository exists. Prefer an index supporting the actual query; do not mass-create overlapping indexes.

## Connection gate (secrets never in source control)

- Current Worker role remains API/backend. Cloudflare's current Node.js compatibility supports the native MongoDB driver (6.15+), via TCP/TLS. Hyperdrive is not a MongoDB proxy. The old Atlas Data API has reached end of life.
- First authorize a dedicated app database user with only read permissions to the intended Saba database/collections. Do not reuse the Atlas administrator, an IMED identity, or a broad workstation credential.
- Configure SABA_MONGODB_URI in the Worker secret manager, not a plain variable, chat, logs, public project, or browser. A URI alone is insufficient: authorize only a known stable egress or an existing private authenticated bridge. Cloudflare TCP source IPs are not covered by the published generic IP list. Do not open the database to all networks, introduce a paid service, or weaken TLS to obtain a successful connection.
- Where an approved direct connection is feasible, the Mongo driver must live on the private backend. For a low-traffic pilot, one client in the request can connect/close; plain Workers cannot reuse network I/O between requests. A future Durable Object with a small connection pool may reuse connections if latency and quotas warrant it. Keep credentials and collections inaccessible to the browser. No raw-data public endpoint.
- An existing always-on private bridge with stable approved network identity is an alternative; no dependency on a personal laptop. Its protocol must expose only authenticated, fixed, scoped operations. Do not store the connection URI in the public frontend.

Official docs: [MongoDB on Cloudflare Workers](https://developers.cloudflare.com/workers/databases/third-party-integrations/mongodb/), [TCP sockets](https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/), [Atlas Data API end of life](https://www.mongodb.com/docs/api/doc/atlas-data-api-v1).

## Staged operation and rollback

1. **Inventory/dry-run:** go through D1 and archived sources offline; reconcile exact fiscal period and stable IDs, classify rows by operational authority, retain discrepancies without choosing an unsupported value. Produce a restricted manifest of record counts, date bounds, evidence counts and canonical ID+field SHA-256 per scoped snapshot. The module provides an offline bounded sabaMigrationManifest; never calculate whole history in every web request.
2. **Approval-required additive backfill:** write only the exact manifest-approved canonical documents and indexes, with stable IDs and idempotent inserts. Check for an existing ID; compare canonical payload digest, do not overwrite a mismatch. Preserve current D1 values and original provenance. Do not count held evidence. Do not delete, rename, or disable D1 or existing source archives.
3. **Private read-only shadow:** secure connection and permission checks first. Add one explicit manager-only entry point in a separate reviewed PR. Set SABA_MONGO_READ_MODE=shadow only for a controlled pilot. Compare bounded D1 and Mongo pages and manifests; compare actual receipt/day totals by exact workshop/product/unit. The adapter returns only parity counters from shadow mode, never substitutes Mongo rows into the D1 answer. An invalid flag or unset connection remains off; errors reveal no secrets.
4. **Cutover:** separate authorization and PR after end-to-end ID, field, role and day totals parity, resolved or explicitly excluded conflicts, private authorization and latency/CPU checks. Define who owns writes and revision/audit/pending behavior before switching. Future reads/writes must have one canonical source; D1 may be retained temporarily read-only for rollback, never an uncoordinated dual-write source.
5. **Observe:** measure query counts/bytes, Worker CPU, p95 latency, database latency/connections and stage/workshop scope errors. Keep the existing backend path available until verified. A failed shadow comparison does not expose Mongo data or change operations.

This scaffold imposes no new production dependency, database write, migration, network change or price plan. Tests are synthetic and exercise disabled mode, bounded queries, scope, field/ID parity, and deterministic snapshot digests.
