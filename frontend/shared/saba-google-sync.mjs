const keys=['id','shop','date','station','productCode','unit','approved','reportId','rowId'];
const encoder=new TextEncoder();
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
export const validSecret=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43,128}$/.test(s);
export async function authSync(secret,header){
 if(!validSecret(secret)||typeof header!=='string'||!header.startsWith('Bearer '))return false;
 const supplied=header.slice(7);if(!validSecret(supplied))return false;
 const [a,b]=await Promise.all([digest(secret),digest(supplied)]);let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
}
export async function parseGoogleSync(body){
 if(!body||Object.keys(body).sort().join(',')!=='records,source,version'||body.version!==1||body.source!=='saba-google-v29'||!Array.isArray(body.records)||body.records.length!==1)return null;
 const r=body.records[0];if(!r||Object.keys(r).sort().join(',')!==keys.slice().sort().join(',')||![1,2].includes(r.shop)||typeof r.date!=='string'||!/^14\d{2}\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])$/.test(r.date)||typeof r.station!=='string'||!['13','33','41','22','13-W2'].includes(r.station)||!(r.shop===1?r.station==='13':['33','41','22','13-W2'].includes(r.station))||typeof r.productCode!=='string'||!/^\d{7}$/.test(r.productCode)||!['عدد','ست','بسته'].includes(r.unit)||!Number.isInteger(r.approved)||r.approved<0||r.approved>999999999||![r.reportId,r.rowId].every(x=>typeof x==='string'&&/^[a-f0-9-]{32,36}$/.test(x))||r.id!==await digest(JSON.stringify([r.reportId,r.rowId])))return null;
 const canonical=Object.fromEntries(keys.map(k=>[k,r[k]]));return {record:canonical,hash:await digest(JSON.stringify(canonical))};
}
export const schema='CREATE TABLE IF NOT EXISTS saba_google_approved (id TEXT PRIMARY KEY, payload_hash TEXT NOT NULL, received INTEGER NOT NULL, shop INTEGER NOT NULL, report_date TEXT NOT NULL, product_code TEXT NOT NULL, unit TEXT NOT NULL, approved INTEGER NOT NULL, payload TEXT NOT NULL)';
export async function persistGoogleSync(db,parsed,now){
 const {record:r,hash}=parsed;
 await db.prepare(schema).run();
 const write=await db.prepare('INSERT INTO saba_google_approved(id,payload_hash,received,shop,report_date,product_code,unit,approved,payload) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(r.id,hash,now,r.shop,r.date,r.productCode,r.unit,r.approved,JSON.stringify(r)).run();
 if(write.meta?.changes===1)return {status:'accepted',id:r.id,hash};
 const prior=await db.prepare('SELECT payload_hash FROM saba_google_approved WHERE id=?').bind(r.id).first();
 if(prior?.payload_hash===hash)return {status:'duplicate',id:r.id,hash};return {status:'conflict'};
}
