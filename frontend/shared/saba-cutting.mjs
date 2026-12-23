import {normalizeSimpleCut} from './saba-sepidar-report.mjs'
import {solar,digits} from './saba-survey.mjs'
const clean=v=>typeof v==='string'?v.trim():''
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000
const meter=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=10000000&&Math.abs(v*1000-Math.round(v*1000))<0.00001
const sku=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,32}$/.test(v)
export const stations=[
 {code:'11',workshop:'1',name:'انبار برش‌کار البسه یک‌بار مصرف',cut:true,packing:false},
 // Internal work station authorized by production manager; not a change to Sepidar warehouse activation.
 {code:'12',workshop:'1',name:'ایستگاه داخلی چرخ‌کار البسه یک‌بار مصرف (نیمه‌ساخته)',cut:false,packing:false,internal:true},
 {code:'13',workshop:'1',name:'انبار دوخت و بسته‌بندی البسه یک‌بار مصرف',cut:false,packing:true},
 {code:'13-W2',warehouseCode:'13',workshop:'2',name:'ایستگاه مستقل دوخت و بسته‌بندی یک‌بار مصرف کارگاه ۲',cut:false,packing:true,disposableOnly:true,internal:true},
 {code:'21',workshop:'2',name:'انبار برش کیف (نیمه‌ساخته)',cut:true,packing:false},
 {code:'22',workshop:'2',name:'انبار دوخت و بسته‌بندی کیف',cut:false,packing:true,bagOnly:true},
 {code:'31',workshop:'2',name:'انبار برش و گلدوزی البسه پارچه‌ای',cut:true,packing:false},
 {code:'32',workshop:'2',name:'انبار دوخت و دکمه البسه پارچه‌ای',cut:false,packing:false},
 {code:'33',workshop:'2',name:'انبار اتو و بسته‌بندی البسه پارچه‌ای',cut:false,packing:true},
 {code:'41',workshop:'2',name:'انبار برش و بسته‌بندی رول ملحفه',cut:true,packing:true,rollOnly:true}
]
export const units=['عدد','ست','قطعه','بسته','متر','جفت']
const stationBy=code=>stations.find(x=>x.code===code)
export function stationAccess(actor,role,affiliation){
 const active=!actor?.admin&&actor?.status==='active'&&Number.isSafeInteger(actor.user?.id)
 const manager=active&&role==='planning_manager',workshop=affiliation==='workshop1'?'1':affiliation==='workshop2'?'2':null
 const allowed=active?(manager?['1','2']:workshop?[workshop]:[]):[]
 return {allowed,team:!!(manager||(active&&workshop&&role==='workshop_lead')),approve:!!(manager||(active&&workshop&&role==='workshop_lead'))}
}
// Compatibility helper for prior cutting unit suite.
export function cutAccess(actor,role,affiliation){
 const a=stationAccess(actor,role,affiliation),read=a.allowed.includes('1')
 return {read,write:read,team:read&&a.team}
}
// Use the canonical goods code/group. A set-like label without a verified 401/402 group is not assumed.
export function productKind(code,group){
 const g=clean(group).normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim()
 if(/^401\d{4}$/.test(code))return g.replace(/\s/g,'')==='ستگانها'?'gown-set':'unknown'
 if(/^402\d{4}$/.test(code))return g.replace(/\s/g,'')==='ستملحفهها'?'sheet-set':'unknown'
 return /(^|\s)ست(\s|$)/.test(g)?'unknown':'individual'
}
export const componentNames=kind=>kind==='gown-set'?['گان','کلاه','شلوار']:kind==='sheet-set'?['ملحفه','روبالشتی']:[]
const familyGroup=group=>clean(group).normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,'')
const disposableGroups={'301':'گانها','302':'شلوارها','303':'کلاهها','304':'شانها','305':'روبالشتیها','306':'ملحفه','309':'دستپوش','311':'محصولاتاسپان(سایر)','401':'ستگانها','402':'ستملحفهها'}
export function isDisposableSku(code,group){return /^\d{7}$/.test(code)&&Object.hasOwn(disposableGroups,code.slice(0,3))&&familyGroup(group)===disposableGroups[code.slice(0,3)]}
export function isBagSku(code,group){return /^420\d{4}$/.test(code)&&familyGroup(group)==='کیفبیمار'}
export function stationProductAllowed(station,code,group,packing){
 if(station?.disposableOnly&&(!isDisposableSku(code,group)||(packing&&/^302\d{4}$/.test(code))))return false
 if(station?.bagOnly&&!isBagSku(code,group))return false
 if(station?.rollOnly&&packing&&!isRollSku(code,group))return false
 return true
}
export function isRollSku(code,group){return ['3100001','3100002'].includes(code)&&clean(group).normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,'')==='رولملحفه'}
export function normalizePacking(raw,kind){
 const packCount=raw.packCount,unitsPerPack=raw.unitsPerPack,looseConfirmedUnits=raw.looseConfirmedUnits
 if(!count(packCount)||unitsPerPack!==null&&(!count(unitsPerPack)||unitsPerPack<1)||packCount>0&&unitsPerPack===null||looseConfirmedUnits!==null&&!count(looseConfirmedUnits))return null
 const packedQuantity=packCount*(unitsPerPack??0)+(looseConfirmedUnits??0)
 if(!count(packedQuantity)||packedQuantity===0)return null
 const names=componentNames(kind),packingFlags=[]
 let completeSets=null,components=[]
 if(names.length){
  if(!count(raw.completeSets)||!Array.isArray(raw.components)||raw.components.length!==names.length)return null
  if(raw.completeSets<packedQuantity)packingFlags.push('تعداد بسته‌شده بیش از تعداد ست کامل ثبت شده است.')
  for(const name of names){
   const items=raw.components.filter(x=>x?.name===name)
   if(items.length!==1||items[0].perSet!==null&&!count(items[0].perSet)||items[0].good!==null&&!count(items[0].good))return null
   const {perSet,good}=items[0]
   if(perSet===0&&good!==null&&good!==0)packingFlags.push('تعداد جزء ثبت شده اما نیاز آن جزء در هر ست صفر است.')
   components.push({name,perSet,good})
  }
  const required=components.filter(c=>c.perSet>0)
  if(components.every(c=>c.perSet!==null)&&required.length<2)packingFlags.push('حداقل دو جزء متفاوت برای ست لازم است.')
  const known=required.filter(c=>c.good!==null)
  if(known.length&&raw.completeSets>Math.min(...known.map(c=>Math.floor(c.good/c.perSet))))packingFlags.push('تعداد ست کامل بیش از سقف اجزای شمارش‌شده است.')
  completeSets=raw.completeSets
 }else if(raw.completeSets!==null||!Array.isArray(raw.components)||raw.components.length)return null
 if(raw.recordType==='packing-approval'&&packingFlags.length)return null
 return {packCount,unitsPerPack,looseConfirmedUnits,packedQuantity,completeSets,components,packingFlags}
}
const rounded=n=>Math.round(n*1000)/1000
// Consumption is stored as the total including recorded waste. Net-only entries
// must be converted once before validation. A missing measured waste is not zero.
export function grossConsumption(consumed,waste,includesWaste=true){
 if(!meter(consumed)||(!includesWaste&&!meter(waste)))return null
 const gross=includesWaste?consumed:rounded(consumed+waste)
 return meter(gross)?gross:null
}
// Theoretical material-equivalent waste/shortage, never final output or measured waste.
// Use integer millimetres for the exact material reconciliation, no manual rounding.
export function quantityBalance(r){
 if(r.recordType!=='handoff'||!stationBy(r.station)?.cut||!['عدد','قطعه','برش'].includes(r.unit)||!count(r.deliveredCount)||!meter(r.consumedMeters)||!meter(r.rollPieceStandardMeters)||r.rollPieceStandardMeters<=0)return null
 const total=Math.round(r.consumedMeters*1000),standard=Math.round(r.rollPieceStandardMeters*1000),difference=total-r.deliveredCount*standard
 return {grossMeters:total/1000,theoreticalCount:total/standard,expectedMeters:r.deliveredCount*standard/1000,wasteEquivalent:difference>=0?difference/standard:null,wasteEquivalentMeters:difference>=0?difference/1000:null,shortageEquivalent:difference<0?-difference/standard:null,shortageMeters:difference<0?-difference/1000:null}
}
export function rollYield(r){
 const variable=Array.isArray(r.variableRollMeters)&&r.variableRollMeters.length>0
 const n=variable?r.variableRollMeters.length:count(r.rollCount)?r.rollCount:0
 const tooMany=n>1000
 const lengths=tooMany?[]:variable?r.variableRollMeters:Array.from({length:n},()=>r.rollMeters)
 const complete=!tooMany&&count(r.rollCount)&&r.rollCount===lengths.length&&lengths.every(meter)
 const standard=meter(r.rollPieceStandardMeters)&&r.rollPieceStandardMeters>0?Math.round(r.rollPieceStandardMeters*1000):null
 const scraps=Array.isArray(r.rollScrapMeters)?r.rollScrapMeters:[]
 const rows=lengths.map((length,i)=>{
  const mm=meter(length)?Math.round(length*1000):null
  const pieces=mm!==null&&standard!==null?Math.floor(mm/standard):null
  return {index:i+1,lengthMeters:mm===null?null:mm/1000,theoreticalPieces:pieces,theoreticalResidueMeters:pieces===null?null:(mm-pieces*standard)/1000,actualScrapMeters:meter(scraps[i])?scraps[i]:null}
 })
 const sum=key=>complete&&rows.every(x=>x[key]!==null)?rounded(rows.reduce((a,b)=>a+b[key],0)):null
 return {rows,tooMany,complete,totalLengthMeters:sum('lengthMeters'),theoreticalPieces:standard===null?null:sum('theoreticalPieces'),theoreticalResidueMeters:standard===null?null:sum('theoreticalResidueMeters'),actualScrapMeters:sum('actualScrapMeters')}
}
export function fabricBalance(r){
 const variable=Array.isArray(r.variableRollMeters)&&r.variableRollMeters.length>0
 const loaded=variable?rounded(r.variableRollMeters.reduce((a,b)=>a+b,0)):meter(r.rollMeters)&&count(r.rollCount)?rounded(r.rollCount*r.rollMeters):r.rollCount===0?0:null
 const complete=loaded!==null&&count(r.rollCount)&&(variable?r.variableRollMeters.length===r.rollCount:r.rollCount===0?loaded===0:meter(r.rollMeters))
 const theoretical=count(r.cutLengths)&&meter(r.cutLengthMeters)?rounded(r.cutLengths*r.cutLengthMeters):null
 const outside=meter(r.outsideWasteMeters)?r.outsideWasteMeters:null
 const gross=theoretical!==null&&outside!==null?rounded(theoretical+outside):null
 const returned=meter(r.returnedMeters)?r.returnedMeters:null
 const extra=r.cutBalanceVersion===2?(meter(r.extraInputMeters)?r.extraInputMeters:null):0
 const withExtra=complete&&extra!==null?rounded(loaded+extra):null
 const net=withExtra!==null&&returned!==null&&withExtra>=returned?rounded(withExtra-returned):null
 const baseline=gross??theoretical
 return {rollTotal:loaded,...(r.cutBalanceVersion===2?{loadedWithExtraMeters:withExtra,fabricBalanceStatus:net===null||theoretical===null?'pending':'calculated'}:{}),theoreticalMeters:theoretical,theoreticalGrossMeters:gross,netFabricMeters:net,balanceDifferenceMeters:net!==null&&baseline!==null?rounded(net-baseline):null}
}
export function validateStationRow(raw,dateLimit,access){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 const station=stationBy(raw.station);if(!station||station.workshop!==raw.workshop||!access?.allowed.includes(station.workshop))return null
 const date=solar(raw.date),productCode=clean(raw.productCode),materialCode=clean(raw.materialCode)
 const reportReference=digits(clean(raw.reportReference)).normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').toLowerCase()
 const mode=raw.recordType,unit=clean(raw.unit),id=clean(raw.id)
 if(!date||date>dateLimit||!sku(productCode)||materialCode&&!sku(materialCode)||!units.includes(unit)||!/^[a-f0-9-]{36}$/i.test(id)||!/^[-\p{L}\p{N}._/]{1,64}$/u.test(reportReference))return null
 if(!stationProductAllowed(station,productCode,raw.productGroup,mode==='packing-approval'||mode==='packing-report'))return null
 const common={id,workshop:station.workshop,station:station.code,...(station.warehouseCode?{warehouseCode:station.warehouseCode}:{}),date,productCode,unit,reportReference,source:'website',recordType:mode}
 if(mode==='packing-approval'||mode==='packing-report'){
  if(!station.packing||(station.rollOnly&&unit!=='عدد')||(mode==='packing-approval'&&!access.approve)||raw.deliveredCount!==null||raw.approvedCount!==null)return null
  const kind=productKind(productCode,raw.productGroup)
  if(kind==='unknown'||(kind==='individual'&&unit==='ست')||(kind!=='individual'&&unit!=='ست'))return null
  const packing=normalizePacking(raw,kind)
  if(!packing)return null
  return {...common,productKind:kind,materialCode:null,deliveredCount:null,approvedCount:mode==='packing-approval'?packing.packedQuantity:null,consumedMeters:null,wasteMeters:null,cutLengths:null,rollCount:null,rollMeters:null,variableRollMeters:[],confirmedByLead:mode==='packing-approval',...packing}
 }
 if(mode!=='handoff'||!count(raw.deliveredCount)||raw.approvedCount!==null)return null
 const simple=raw.cutBalanceVersion===3?normalizeSimpleCut(raw):null
 if(raw.cutBalanceVersion===3)return station.cut&&simple?{...common,...simple,materialCode:materialCode||null,approvedCount:null,rollCount:null,rollMeters:null,variableRollMeters:[],confirmedByLead:false}:null
 const numeric=(v,fn)=>v===null||fn(v)
 if(!numeric(raw.cutLengths,count)||!numeric(raw.rollCount,count)||!numeric(raw.consumedMeters,meter)||!numeric(raw.wasteMeters,meter)||!numeric(raw.rollMeters,meter))return null
 const version=raw.cutBalanceVersion,partial=version===2,balance=version===1||partial
 if(balance&&(!station.cut||(!partial||raw.cutLengthMeters!=null)&&!meter(raw.cutLengthMeters)||(!partial||raw.returnedMeters!=null)&&!meter(raw.returnedMeters)||raw.outsideWasteMeters!=null&&!meter(raw.outsideWasteMeters)||partial&&raw.extraInputMeters!=null&&!meter(raw.extraInputMeters)||raw.cutLengths>0&&raw.cutLengthMeters===0))return null
 if(station.cut&&!partial&&[raw.cutLengths,raw.rollCount,raw.wasteMeters].includes(null))return null
 if(station.cut&&!balance&&raw.consumedMeters===null)return null
 const variable=raw.variableRollMeters
 if(!Array.isArray(variable)||variable.length>1000||variable.some(v=>!meter(v))||variable.length&&raw.rollMeters!==null||!partial&&!variable.length&&raw.rollCount>0&&raw.rollMeters===null)return null
 const rollDetail=raw.rollPieceStandardMeters!=null||Array.isArray(raw.rollScrapMeters)&&raw.rollScrapMeters.some(x=>x!=null)
 if(rollDetail&&(!station.cut||raw.rollPieceStandardMeters!=null&&(!meter(raw.rollPieceStandardMeters)||raw.rollPieceStandardMeters<=0)||raw.rollScrapMeters!=null&&(!Array.isArray(raw.rollScrapMeters)||raw.rollScrapMeters.length>1000||raw.rollScrapMeters.some(x=>x!==null&&!meter(x))||raw.rollScrapMeters.length>Math.max(variable.length,raw.rollCount??0))))return null
 const fabric=balance?fabricBalance(raw):null
 const consumed=raw.consumedMeters??fabric?.netFabricMeters??null
 if(balance&&consumed!==null&&!meter(consumed)||balance&&!partial&&consumed===null)return null
 return {...common,materialCode:materialCode||null,deliveredCount:raw.deliveredCount,approvedCount:null,consumedMeters:consumed,...(balance?{cutBalanceVersion:version,cutLengthMeters:raw.cutLengthMeters??null,returnedMeters:raw.returnedMeters??null,outsideWasteMeters:raw.outsideWasteMeters??null,...(partial?{extraInputMeters:raw.extraInputMeters??null}:{}),manualConsumedMeters:raw.consumedMeters,consumptionSource:raw.consumedMeters!==null?'reported':consumed===null?'pending':'derived'}:{}),...(rollDetail?{rollPieceStandardMeters:raw.rollPieceStandardMeters??null,rollScrapMeters:raw.rollScrapMeters??[]}:{}),wasteMeters:raw.wasteMeters,cutLengths:raw.cutLengths,rollCount:raw.rollCount,rollMeters:raw.rollMeters,variableRollMeters:variable,confirmedByLead:false}
}
export function validateCutRow(raw,dateLimit){
 if(!raw||raw.station!=='11'||raw.workshop!=='1')return null
 const v=validateStationRow({...raw,reportReference:raw.id,recordType:'handoff',unit:'قطعه',deliveredCount:raw.cutCount,approvedCount:null},dateLimit,{allowed:['1'],approve:false})
 return v&&{...v,cutCount:v.deliveredCount}
}
export function cutCheck(r){
 if(r.cutBalanceVersion===3)return {rollTotal:null,flags:[]}
 if(r.recordType==='packing-approval'||r.recordType==='packing-report')return {rollTotal:null,flags:r.packingFlags||[]}
 const variable=Array.isArray(r.variableRollMeters)&&r.variableRollMeters.length>0
 const rollTotal=variable?r.variableRollMeters.reduce((a,b)=>a+b,0):r.rollMeters!==null&&r.rollCount!==null?r.rollCount*r.rollMeters:r.rollCount===0?0:null
 const flags=[]
 const quantity=quantityBalance(r)
 const detail=r.rollPieceStandardMeters!=null||Array.isArray(r.rollScrapMeters)&&r.rollScrapMeters.some(x=>x!==null)?rollYield(r):null
 if(detail?.rows.some(x=>x.actualScrapMeters!==null&&x.lengthMeters!==null&&x.actualScrapMeters>x.lengthMeters))flags.push('دورریز واقعی یک طاقه از طول ثبت‌شده همان طاقه بیشتر است؛ بررسی شود.')
 if(variable&&r.variableRollMeters.length!==r.rollCount)flags.push('تعداد طاقه با طول‌های جداگانه همخوان نیست.')
 if((r.rollCount===null||r.rollCount===0)&&(rollTotal>0||r.rollMeters>0))flags.push('طول طاقه بدون تعداد طاقه ثبت شده است.')
 if(r.wasteMeters!==null&&r.consumedMeters!==null&&r.wasteMeters>r.consumedMeters)flags.push('ضایعات از مقدار مصرف واقعی بیشتر است؛ بررسی شود.')
 if([1,2].includes(r.cutBalanceVersion)){
  const b=fabricBalance(r),available=r.cutBalanceVersion===2?b.loadedWithExtraMeters:b.rollTotal
  if(available!==null&&r.returnedMeters>available)flags.push('برگشتی از کل متراژ ورودی بیشتر است.')
  if(b.netFabricMeters===null)flags.push(r.cutBalanceVersion===2?'تراز مصرف خالص نیازمند تکمیل متراژ طاقه، اضافه آورده‌شده یا برگشتی است.':'مصرف خالص از اطلاعات طاقه و برگشتی قابل محاسبه نیست.')
  if(r.cutBalanceVersion===2&&b.theoreticalMeters===null)flags.push('تعداد کل قد یا طول هر قد نامعلوم است؛ تراز نظری نیازمند تکمیل است.')
  if(r.outsideWasteMeters!==null&&r.wasteMeters!==null&&r.outsideWasteMeters>r.wasteMeters)flags.push('ضایعات خارج از قد از کل ضایعات بیشتر است؛ بررسی شود.')
  if(b.balanceDifferenceMeters!==null&&Math.abs(b.balanceDifferenceMeters)>0.001)flags.push(r.outsideWasteMeters===null?'اختلاف با متراژ خام قدها (ضایعات خارج از قد نامعلوم است).':'مصرف خالص طاقه با متراژ قدها + ضایعات جداگانه خارج از قد اختلاف دارد؛ بررسی شود.')
  const consumptionDifferenceMeters=b.netFabricMeters!==null&&r.consumedMeters!==null?rounded(r.consumedMeters-b.netFabricMeters):null
  if(consumptionDifferenceMeters!==null&&Math.abs(consumptionDifferenceMeters)>0.001)flags.push('مصرف دستی با متراژ خالص واقعی اختلاف دارد؛ مقدار دستی بدون تغییر حفظ شد.')
  return {...b,consumptionDifferenceMeters,...(detail?{rollYield:detail}:{}),...(quantity?{quantityBalance:quantity}:{}),flags}
 }
 if(rollTotal!==null&&r.consumedMeters!==null&&Math.abs(r.consumedMeters-rollTotal)>0.001)flags.push('طول طاقه‌ها با مصرف واقعی برابر نیست؛ مقدار باقیمانده یا ورودی را بررسی کنید.')
 return {rollTotal:rollTotal===null?null:Math.round(rollTotal*1000)/1000,...(detail?{rollYield:detail}:{}),...(quantity?{quantityBalance:quantity}:{}),flags}
}
export function normalizeStored(row){
 if(row.recordType)return row
 return {...row,recordType:'handoff',unit:'برش',source:'website',reportReference:null,deliveredCount:row.cutCount,approvedCount:null}
}
