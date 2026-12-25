export function selectedBomIsVerified(context,snapshot){
 if(!snapshot||snapshot.schema!==1||snapshot.sourceSha256!==context.bomSource||!Array.isArray(snapshot.variants)||!Array.isArray(snapshot.catalog))return false
 for(const r of context.recipes){
  const original=snapshot.variants.find(f=>f.key===r.formulaKey),good=snapshot.catalog.find(g=>g.code===r.code)
  if(!original||!good||good.active!==true||original.productCode!==r.code||Number(original.outputQuantity)!==r.output||good.name!==r.name||(!['ست','عدد','قطعه','برش'].includes(r.unit))||r.unit==='ست'&&!/^40[12]/.test(r.code)||r.unit!=='ست'&&original.outputUnit!==r.unit||r.stage==='برش'&&!/^2\d{6}$/.test(r.code)||r.stage!=='برش'&&/^2\d{6}$/.test(r.code)||r.stage==='برش'&&(original.scope!=='cut-station'||original.workshop!==context.shop)||r.stage!=='برش'&&original.scope!=='whole-product'||r.materials.length!==original.materials.length)return false
  for(const m of r.materials){const exact=original.materials.find(x=>x.code===m.code);if(!exact||Number(exact.quantity)!==m.quantity||exact.unit!==m.unit||m.name!==undefined&&exact.name!==m.name)return false}
 }
 return true
}
