import test from 'node:test'
import assert from 'node:assert/strict'
import {blankFlow,validateFlowSnapshot,parseGoogleMovementTSV,mergeDraftMovements,assertRetainedDrafts,draftStockView,calendar10,tenDaySuggestions,GOOGLE_MOVEMENT_HEADERS,GOOGLE_DAILY_HEADERS,parseGoogleDailyTSV,mergeObservations,GOOGLE_PATTERN_HEADERS,parseGooglePatternTSV,mergePatterns} from '../shared/saba-flow-review.mjs'
import {mayReviewSaba} from '../shared/saba-production-review.mjs'
const asOf='1405/10/02',base=blankFlow(asOf),r={source:'google-v24',date:asOf,workshop:'1',reportId:'r1',rowId:'x1',kind:'rawIssue',from:'11',to:null,sku:'1010001',quantity:34.5678,unit:'متر',status:'pending_review'}
const cut={...r,kind:'cutReceipt',to:'12',sku:'2040002',quantity:23,unit:'عدد',status:'pending_receipt'}
const movement=rows=>validateFlowSnapshot({...base,movements:rows})
const tsv=(head,rows)=>[head,...rows].map(x=>x.join('\t')).join('\n')
test('pending v24 sheet rows, exact units, route isolation, no automatic approval',()=>{
 const rows=parseGoogleMovementTSV(tsv(GOOGLE_MOVEMENT_HEADERS,[
 [asOf,'کارگاه ۱','r1','x1','خروج ماده مصرف‌شده','11','','1010001','۳۴٫۵۶۷۸','متر','پیشنهاد؛ نیاز به تأیید مدیر'],
 [asOf,'کارگاه ۱','r1','x1','تحویل برش به دوخت','11','12','2040002','۲۳','عدد','منتظر تأیید دریافت']
 ]),asOf)
 assert.deepEqual(rows,[r,cut])
 for(const bad of [{...cut,to:'22'},{...cut,from:'41',to:'42',workshop:'2'},{...r,status:'approved'},{...r,quantity:0},{...cut,quantity:.2},{...r,unit:'کیلوگرم'},{...cut,workshop:'2'},{...cut,sku:'1010001'},{...r,date:'1405/10/03'}])assert.throws(()=>movement([bad]))
 assert.throws(()=>movement([r,r]))
 assert.throws(()=>movement([r,{...cut,workshop:'2',from:'21',to:'22',sku:'2500002'}]))
 assert.throws(()=>validateFlowSnapshot({...base,company:'mihan'}))
 assert.doesNotThrow(()=>movement([{...cut,workshop:'2',from:'21',to:'22',sku:'2500002'},{...cut,workshop:'2',from:'31',to:'32',sku:'2030001',rowId:'x2'}]))
})
test('reimport is idempotent; changed or dropped existing draft forbidden',()=>{
 const first=mergeDraftMovements(base,[r,cut])
 assert.deepEqual(mergeDraftMovements(first,[r,cut]),first)
 assert.throws(()=>mergeDraftMovements(first,[{...r,quantity:50}]))
 assert.throws(()=>assertRetainedDrafts(first,movement([r])))
})
test('unknown opening quantity stays unknown and pending does not alter observed balance',()=>{
 const snap=validateFlowSnapshot({...base,movements:[r,cut],stock:[{date:asOf,workshop:'1',station:'11',sku:'1010001',name:'اسپان',source:'sepidar-verified',sourceRef:'receipt109',verified:true,unit:'متر',quantity:0}]})
 const view=draftStockView(snap)
 assert.equal(view.find(x=>x.sku===r.sku).observed,0)
 assert.equal(view.find(x=>x.sku===r.sku).pendingIssue,34.5678)
 assert.equal(view.find(x=>x.sku===cut.sku).observed,null)
 assert.equal(view.find(x=>x.sku===cut.sku).pendingReceipt,23)
})
const makeDaily=(changes={})=>{const row=Array(24).fill('');Object.assign(row,{0:'1405/10/01',1:'کارگاه ۱',2:'11',4:'rep1',5:'row1',6:'2040002',7:'برش گان',10:'100',11:'عدد'},changes);return row}
test('daily actual cut, explicit sewing, approved packing only; aggregate unique IDs and never mix stages',()=>{
 const lines=[makeDaily(),makeDaily({5:'row2',10:'15'}),
 makeDaily({2:'12',5:'row3',10:'83'}),
 makeDaily({2:'13',5:'row4',6:'3010001',10:'100',18:'100',19:'96'}),
 makeDaily({2:'13',5:'row5',6:'3010001',10:'300',18:'300',19:''}),
 makeDaily({2:'31',1:'کارگاه ۲',5:'row6',6:'2030001',10:'0'}),
 makeDaily({2:'41',1:'کارگاه ۲',5:'row7',6:'3100001',10:'200',19:'',22:'برش'}),
 makeDaily({2:'41',1:'کارگاه ۲',5:'row8',6:'3100001',10:'800',19:'110',22:'pack'})]
 assert.throws(()=>parseGoogleDailyTSV(tsv(GOOGLE_DAILY_HEADERS,lines),asOf,false))
 const result=parseGoogleDailyTSV(tsv(GOOGLE_DAILY_HEADERS,lines),asOf,true)
 assert.equal(result.find(r=>r.station==='11').quantity,115)
 assert.equal(result.find(r=>r.station==='11').evidence.length,2)
 assert.equal(result.find(r=>r.station==='12').quantity,83)
 assert.equal(result.find(r=>r.station==='13').quantity,96)
 assert.equal(result.find(r=>r.station==='31').quantity,0)
 assert.equal(result.find(r=>r.station==='41'&&r.stage==='cut').quantity,200)
 assert.equal(result.find(r=>r.station==='41'&&r.stage==='final').quantity,110)
 assert.throws(()=>parseGoogleDailyTSV(tsv(GOOGLE_DAILY_HEADERS,[lines[0],lines[0]]),asOf,true))
 const first=mergeObservations(base,result)
 assert.deepEqual(mergeObservations(first,result),first)
 assert.throws(()=>mergeObservations(first,[{...result[0],source:'meditoos',quantity:10}]))
})
test('pattern check uses exact reference and actual quantity; variance separate from real waste; unknown remains null',()=>{
 const rows=parseGooglePatternTSV(tsv(GOOGLE_PATTERN_HEADERS,[
 [asOf,'کارگاه ۱','11','r1','x1','2040002','1010001','100','1.47','مرجع دو نسخه','147','148','2','1','اختلاف'],
 [asOf,'کارگاه ۲','21','r2','x2','2500002','1120003','60','','','', '100','','','نامعلوم']
 ]),asOf)
 assert.equal(rows[0].expectedNetMeters,147)
 assert.equal(rows[0].varianceMeters,1)
 assert.equal(rows[0].wasteMeters,2)
 assert.equal(rows[1].metersPerUnit,null)
 assert.equal(rows[1].expectedNetMeters,null)
 assert.equal(rows[1].measuredNetMeters,100)
 const s=mergePatterns(base,rows)
 assert.deepEqual(mergePatterns(s,rows),s)
 assert.throws(()=>mergePatterns(s,[{...rows[0],metersPerUnit:2,expectedNetMeters:200,varianceMeters:-52}]))
 assert.throws(()=>validateFlowSnapshot({...base,patterns:[{...rows[0],expectedNetMeters:148}]}))
})
test('ten calendar days following basis; workdays only, three confirmed distinct dates, zero differs from unknown',()=>{
 assert.deepEqual(calendar10('1405/10/01','past').slice(0,2),['1405/09/22','1405/09/23'])
 assert.equal(calendar10('1405/09/30','next')[0],'1405/10/01')
 const dates=['1405/09/30','1405/10/01','1405/10/02']
 const obs=dates.map((date,i)=>({date,workshop:'1',station:'11',stage:'cut',sku:'2040002',name:'گان برش',source:'google-v24',sourceRef:'abc'+i,evidence:[{reportId:'abc'+i,rowId:'item'+i}],unit:'عدد',quantity:[100,80,0][i],verified:true}))
 const snap=validateFlowSnapshot({...base,observations:[...obs,{...obs[0],workshop:'2',station:'21',sku:'2500002',name:'کیف',sourceRef:'w2abc',evidence:[{reportId:'w2abc',rowId:'item'}]}],closures:[{date:'1405/10/05',workshop:'2',reason:'تعطیلی'}]})
 const plan=tenDaySuggestions(snap);assert.equal(plan.next.length,10)
 assert.equal(plan.rows.find(x=>x.workshop==='1').conservativeDaily,0)
 assert.equal(plan.rows.find(x=>x.workshop==='1').illustrativeQuantity,0)
 assert.equal(plan.rows.find(x=>x.workshop==='2').conservativeDaily,null)
 assert.ok(!plan.workdays['2'].includes('1405/10/05'))
 assert.ok(plan.workdays['1'].includes('1405/10/05'))
 assert.equal(tenDaySuggestions(base).rows.length,0)
 assert.throws(()=>validateFlowSnapshot({...base,observations:[{...obs[0],verified:false}]}))
})
test('access remains exclusive to active Saba planning manager',()=>{
 assert.equal(mayReviewSaba({status:'active',user:{id:2}},'planning_manager'),true)
 for(const [identity,role] of [[{admin:true,status:'active',user:{id:1}},'planning_manager'],[{status:'active',user:{id:2}},'warehouse_manager'],[{status:'pending',user:{id:1}},'planning_manager']])assert.equal(mayReviewSaba(identity,role),false)
})
