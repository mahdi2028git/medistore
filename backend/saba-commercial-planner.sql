-- Private manager-verified plan revision. Apply only after PR118 demand schema.
CREATE TABLE IF NOT EXISTS saba_commercial_plan_state_v1 (
 shop TEXT NOT NULL CHECK(shop IN ('1','2')),
 month TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 revised_at INTEGER NOT NULL,
 context TEXT NOT NULL,
 assignments TEXT NOT NULL,
 PRIMARY KEY(shop,month)
);
