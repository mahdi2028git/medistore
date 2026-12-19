const label=v=>typeof v==='string'?v.trim()||null:Number.isSafeInteger(v)?String(v):null
const qty=v=>{
 const n=typeof v==='string'&&/^\d+$/.test(v.trim())?Number(v):v
 return Number.isSafeInteger(n)&&n>=0?n:null
}

export function sabaReport(catalog,stock){
 const byId=new Map(stock.map(s=>[String(s.product_id),s]))
 const rows=catalog.map(p=>{
  const s=byId.get(String(p.id))
  byId.delete(String(p.id))
  return {id:String(p.id),code:label(p.code)??label(p.gtin),name:label(p.name),unit:label(p.unit),
   quantity:qty(s?.quantity),updated:label(s?.updated_at),warehouse:null}
 })
 for(const [id,s] of byId)rows.push({id,code:null,name:null,unit:null,quantity:qty(s.quantity),updated:label(s.updated_at),warehouse:null})
 return {source:'saba-livo',snapshot:stock.map(s=>label(s.updated_at)).filter(Boolean).sort().at(-1)??null,rows}
}

export function mihanReport(data){
 if(!['database','live'].includes(data?.source)||!Array.isArray(data.stock))return null
 const snapshot=label(data.summary?.snapshot)
 // Never return the graph, allocations, invoices, or customer data.
 const rows=data.stock.map(s=>({
  id:label(s.inventory_code),code:label(s.irc),name:label(s.item_name)??label(s.product_name),
  unit:label(s.unit_name)??label(s.unit),warehouse:label(s.warehouse_name),
  quantity:s.missing_from_snapshot?null:qty(s.remaining),updated:label(s.updated_at)??snapshot
 }))
 return {source:'mihan-imed-virtual',snapshot,rows}
}
