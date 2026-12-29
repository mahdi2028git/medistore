-- Additive storage only. Reservations are not stock movements and do not alter Kardex.
CREATE TABLE IF NOT EXISTS saba_final_cut_reservation_v1 (
 request_id TEXT NOT NULL,code TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),
 source_sha TEXT NOT NULL,PRIMARY KEY(request_id,code)
);
CREATE INDEX IF NOT EXISTS saba_final_cut_reservation_code_v1 ON saba_final_cut_reservation_v1(code);
