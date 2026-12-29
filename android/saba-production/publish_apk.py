#!/usr/bin/env python3
"""Generate a small production D1 publication. Pointer is last; old ready APK survives partial failures."""
import base64, hashlib, pathlib, sys
apk=pathlib.Path(sys.argv[1]).read_bytes()
if not 0<len(apk)<=262144 or apk[:2]!=b'PK': raise SystemExit('APK missing, invalid or too large for this production store')
sha=hashlib.sha256(apk).hexdigest()
chunks=[base64.b64encode(apk[i:i+12000]).decode() for i in range(0,len(apk),12000)]
sql=["CREATE TABLE IF NOT EXISTS saba_production_apk_parts(sha TEXT NOT NULL,idx INTEGER NOT NULL,data TEXT NOT NULL,PRIMARY KEY(sha,idx));","CREATE TABLE IF NOT EXISTS saba_production_apk_ready(id INTEGER PRIMARY KEY CHECK(id=1),sha TEXT NOT NULL,size INTEGER NOT NULL,part_count INTEGER NOT NULL);"]
# First clean unfinished old candidates, never the existing ready APK.
sql.append("DELETE FROM saba_production_apk_parts WHERE sha NOT IN (SELECT sha FROM saba_production_apk_ready) AND sha!='"+sha+"';")
sql += [f"INSERT INTO saba_production_apk_parts(sha,idx,data) VALUES('{sha}',{i},'{chunk}') ON CONFLICT(sha,idx) DO UPDATE SET data=excluded.data;" for i,chunk in enumerate(chunks)]
sql.append(f"INSERT INTO saba_production_apk_ready(id,sha,size,part_count) SELECT 1,'{sha}',{len(apk)},{len(chunks)} WHERE (SELECT COUNT(*) FROM saba_production_apk_parts WHERE sha='{sha}')={len(chunks)} ON CONFLICT(id) DO UPDATE SET sha=excluded.sha,size=excluded.size,part_count=excluded.part_count;")
sql.append("DELETE FROM saba_production_apk_parts WHERE sha NOT IN (SELECT sha FROM saba_production_apk_ready);")
pathlib.Path(sys.argv[2]).write_text("\n".join(sql)+"\n")
print('Verified size:',len(apk),'SHA256:',sha)
