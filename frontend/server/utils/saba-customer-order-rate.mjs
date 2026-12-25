// One SQLite statement: either every rate bucket is still below the limit and
// all three are incremented, or none changes. A blocked IP/phone cannot burn
// the global budget or create more bucket rows.
export const reserveCustomerOrderRateSql="WITH limits(bucket,expires,cap) AS (VALUES(?,?,?),(?,?,?),(?,?,?)) INSERT INTO saba_customer_order_rate_v1(bucket,used,expires) SELECT bucket,1,expires FROM limits WHERE NOT EXISTS(SELECT 1 FROM limits l JOIN saba_customer_order_rate_v1 r ON r.bucket=l.bucket WHERE r.used>=l.cap) ON CONFLICT(bucket) DO UPDATE SET used=used+1"
export function customerOrderRateArgs(buckets){
 if(!Array.isArray(buckets)||buckets.length!==3||new Set(buckets.map(b=>b.key)).size!==3||buckets.some(b=>typeof b.key!=='string'||!Number.isSafeInteger(b.expires)||!Number.isSafeInteger(b.limit)||b.limit<1))throw Error('invalid rate buckets')
 return buckets.flatMap(b=>[b.key,b.expires,b.limit])
}
