// Read-only gross BOM scenario. No demand, inventory reservation or quote writes.
const codeOK=c=>typeof c==='string'&&/^\d{7}$/.test(c)
const positive=x=>Number.isFinite(x)&&x>0
const round=x=>Math.round(x*1e6)/1e6
const normalize=x=>String(x??'').trim().replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15)).replace(/٫/g,'.')
export function scenarioQuantity(value,mode,pack){
 const s=normalize(value)
 if(!/^\d{1,7}$/.test(s)||!['unit','pack'].includes(mode))return null
 const n=Number(s), count=mode==='pack'?pack:1
 if(!Number.isSafeInteger(count)||count<=0||n<=0||n*count>1000000)return null
 return n*count
}
export function grossBom(bom,product,quantity){
 const fail=reason=>({ready:false,reason,materials:[],intermediates:[]})
 if(!product||!codeOK(product.code)||!Number.isSafeInteger(quantity)||quantity<1||quantity>1000000||!['1','2'].includes(String(product.shop))||bom?.schema!==1||!Array.isArray(bom.catalog)||!Array.isArray(bom.variants)||bom.catalog.length>2000||bom.variants.length>2000)return fail('مبنای فرمول معتبر نیست.')
 const catalog=new Map(bom.catalog.filter(x=>x.active===true&&codeOK(x.code)).map(x=>[x.code,x])),rows=new Map(),intermediate=new Map(),formulas=new Set()
 let work=0
 function expand(code,count,unit,parents){
  if(++work>5000||parents.length>10||parents.includes(code)||!positive(count)||count>1e10||!catalog.has(code))throw Error('مسیر فرمول نامعتبر یا ناقص است.')
  const good=catalog.get(code)
  if(good.unit!==unit&&!(parents.length===0&&unit==='ست'&&good.unit==='عدد'))throw Error('واحد فرمول با کالا سازگار نیست: '+code)
  if(/^1\d{6}$/.test(code)){
   const old=rows.get(code)
   if(old&&old.unit!==unit)throw Error('واحد مواد یکسان نیست.')
   rows.set(code,{code,name:good.name,unit,quantity:(old?.quantity||0)+count});return
  }
  const matches=bom.variants.filter(f=>f.productCode===code&&(f.scope==='whole-product'||(f.scope==='cut-station'&&String(f.workshop)===String(product.shop))))
  if(matches.length!==1)throw Error('فرمول فعال یکتا یا کامل برای '+code+' موجود نیست.')
  const f=matches[0],output=Number(f.outputQuantity)
  if(!positive(output)||f.outputUnit!==good.unit||!Array.isArray(f.materials)||!f.materials.length||f.materials.length>60||typeof f.key!=='string')throw Error('فرمول یا واحد نامعتبر: '+code)
  formulas.add(f.formulaCode+' نسخه '+f.version)
  if(parents.length){const prior=intermediate.get(code);intermediate.set(code,{code,name:good.name,unit,quantity:(prior?.quantity||0)+count})}
  for(const m of f.materials){
   const amount=Number(m.quantity)
   if(!codeOK(m.code)||!positive(amount))throw Error('مصرف ماده نامعتبر است.')
   expand(m.code,count*amount/output,m.unit,[...parents,code])
  }
 }
 try{expand(product.code,quantity,product.unit,[])}catch(e){return fail(e.message)}
 // Amounts in pieces cannot be purchased fractionally. Round only after summing
 // the same exact material across all branches. Fractional metre values remain.
 const finish=m=>({...m,theoreticalQuantity:round(m.quantity),quantity:m.unit==='عدد'?Math.ceil(round(m.quantity)):round(m.quantity)})
 return {ready:true,reason:'',materials:[...rows.values()].map(finish),intermediates:[...intermediate.values()].map(finish),formulas:[...formulas],source:bom.sourceFile||'',asOf:bom.sourceDate||''}
}
function numberInput(value,max,allowZero=true){
 if(value==null||normalize(value)==='')return null
 const s=normalize(value)
 if(!/^\d{1,14}(?:\.\d{1,6})?$/.test(s))return null
 const n=Number(s)
 return Number.isFinite(n)&&n>=0&&n<=max&&(allowZero||n>0)?n:null
}
export function costScenario(materials,rates,quantity,pack,other){
 if(!Array.isArray(materials)||!materials.length||!Number.isSafeInteger(quantity)||quantity<1)return null
 let known=0,all=true
 const lines=materials.map(m=>{
  const rate=numberInput(rates?.[m.code],1e10,false)
  const amount=rate===null?null:m.quantity*rate
  if(amount===null)all=false
  else known+=amount
  return {...m,rate,amount}
 })
 const extra=numberInput(other,1e14)
 const materialTotal=all?known:null
 // Other is an optional manager-entered aggregate for labor + overhead + waste,
 // not inferred from previous production valuation.
 const total=all&&extra!==null?known+extra:null
 return {lines,knownMaterialSubtotal:known,materialTotal,total,extra,costPerUnit:materialTotal===null?null:materialTotal/quantity,costPerPack:materialTotal===null||!pack?null:materialTotal/quantity*pack,totalPerUnit:total===null?null:total/quantity}
}
export function estimateScenarioTime(quantity,evidence,shiftHours){
 const shift=numberInput(shiftHours,24,false),mean=evidence?.summary?.mean,days=evidence?.summary?.days
 if(!Number.isSafeInteger(quantity)||quantity<1||!positive(mean)||!days)return null
 const match=evidence?.matched,measured=positive(match?.rate)&&!match.mismatched
 const rate=measured?match.rate:shift===null?null:mean/shift
 return {sampleDays:days,receiptQuantity:evidence.summary.quantity,receiptMean:mean,workdays:Math.ceil(quantity/mean),lowerWorkdays:positive(evidence.summary.lowerMean)?Math.ceil(quantity/evidence.summary.lowerMean):null,bestWorkdays:positive(evidence.summary.maximum)?Math.ceil(quantity/evidence.summary.maximum):null,rate,hours:rate?quantity/rate:null,measured,source:measured?'ساعت واقعی تأییدشده':'ساعت شیفت فرضی؛ نه زمان ثبت‌شده',isDeliveryPromise:false}
}
