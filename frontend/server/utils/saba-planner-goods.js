// Read both small source tables once. A correlated EXISTS on an unindexed snapshot
// was scanning ~654k D1 rows for one catalog request and exhausting the daily quota.
export async function readPlannerGoods(db){
 const [goods,snapshot]=await Promise.all([
  db.prepare("SELECT code,name,group_name,unit,active,saleable FROM goods_master ORDER BY code").all(),
  db.prepare("SELECT code FROM saba_sepidar_goods_snapshot").all()
 ])
 const codes=new Set((snapshot.results??[]).filter(r=>r.code!==null&&r.code!==undefined).map(r=>String(r.code)))
 return (goods.results??[]).map(g=>({...g,snapshot:g.code!==null&&g.code!==undefined&&codes.has(String(g.code))?1:0}))
}
