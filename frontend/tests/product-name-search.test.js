import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {rankProducts} from '../shared/product-name-search.mjs'
import {reportCatalog} from '../shared/saba-operator-report.mjs'
const rows=[
 {code:'2040022',name:'برش گان بیمار (اطفال) آبی نفتی 38گرم',model:'اسلیو'},
 {code:'2050010',name:'برش شلوار بیمار (MRI) آبی نفتی 25 گرم',gtin:'62600000000001',irc_code:'6430990262525945'},
 {code:'2050003',name:'برش شلوار بیمار (MRI) آبی نفتی 38 گرم'},
 {code:'2130007',name:'برش شان 60*60آبی نفتی دو لایه 38گرم'},
 {code:'2130006',name:'برش شان 150*160آبی نفتی دو لایه 38گرم'},
 {code:'2500002',name:'برش کیف چرمی عرفان و نیایش مردانه کرم'},
 {code:'1120003',name:'شرانگ عرض 140 کرم',description:'ماده مصرفی'},
 {code:'9000000',name:'نمونه',specs:[{label:'IRC',value:'6430990262525946'},{label:'مدل',value:'خصوصی'}],description:'کد نمونه 9000000'},
]
const ids=(q,a=rows)=>rankProducts(a,q).map(r=>r.code)
test('exact product identifiers rank before fallback; mixed terms must match the same product',()=>{for(const r of rows)assert.deepEqual(ids(r.code),[r.code]);assert.deepEqual(ids('۲۰۵۰۰۱۰'),['2050010']);assert.deepEqual(ids('62600000000001'),['2050010']);assert.deepEqual(ids('6430990262525945'),['2050010']);assert.deepEqual(ids('6430990262525946'),[]);assert.deepEqual(ids('نمونه 9000000'),['9000000']);assert.deepEqual(ids('2050010 38 گرم'),[]);assert.deepEqual(ids('2050010 25 گرم'),['2050010']);assert.deepEqual(ids('خصوصی'),['9000000']);assert.deepEqual(rankProducts(rows,'2050010',{retain:r=>r.code==='2040022'}).map(x=>x.code),['2050010','2040022']);})
test('Persian Arabic variants synonym and exact real attributes',()=>{assert.equal(ids('گان بيمار کودک ۳۸ گرم')[0],'2040022');assert.deepEqual(ids('شلوار ام آر آی ۲۵ گرم'),['2050010']);assert.deepEqual(ids('شان ۶۰×۶۰ نفتی ۳۸گرم'),['2130007']);assert.equal(ids('برش شرانگ نسكافه‌ای')[0],'2500002');assert.equal(ids('شرانگ نسکافه ای')[0],'1120003');})
test('bounded typo, full-text scoring, exact dimensions, no raw regex',()=>{assert.equal(ids('برش شلوار بیما ۲۵ گرم')[0],'2050010');assert.equal(ids('گان بیمار')[0],'2040022');assert.deepEqual(ids('شان 60×60 25 گرم'),[]);assert.deepEqual(ids('.* (a+)+'),[]);})
test('keep preexisting selection separately; never offer unrelated entries',()=>{assert.deepEqual(rankProducts(rows,'نام ناموجود',{retain:r=>r.code==='2040022'}).map(x=>x.code),['2040022']);assert.deepEqual(rankProducts(rows.slice(0,1),'شلوار'),[]);assert.equal(ids('').length,8);})
test('public planner and offline shell share engine bytes, offline uses no additional request',()=>{const engine=readFileSync(new URL('../shared/product-name-search.mjs',import.meta.url),'utf8'),publicEngine=readFileSync(new URL('../public/product-name-search.mjs',import.meta.url),'utf8'),offline=readFileSync(new URL('../public/offline.html',import.meta.url),'utf8');assert.equal(publicEngine,engine);assert.equal(offline.split('/* BEGIN PRODUCT NAME SEARCH MIRROR */\n')[1].split('/* END PRODUCT NAME SEARCH MIRROR */')[0],engine.replaceAll('export ',''));assert.match(offline,/rankProducts\(goods,query\)/);})

test('safe Persian aliases for perforated drape and pillow cover, never plain drape as perforated',()=>{const catalog=[{code:'1',name:'شان پرفوره ۶۰×۶۰'},{code:'2',name:'شان ساده ۶۰×۶۰'},{code:'3',name:'روبالشی'}];assert.deepEqual(rankProducts(catalog,'شان سوراخدار ۶۰×۶۰').map(x=>x.code),['1']);assert.deepEqual(rankProducts(catalog,'روکش بالش').map(x=>x.code),['3'])})

test('bare Persian sleeve lookup includes real patient sleeve protectors after literal product names',()=>{
 const catalog=[
  {code:'3090004',name:'دستپوش  بيمار آبي نفتي 38 گرم'},
  {code:'2180004',name:'برش دستپوش  بيمار آبي نفتي 38 گرم'},
  {code:'3090002',name:'دستپوش بیمار سفید 30 گرم'},
  {code:'1',name:'محافظ آستین آبی 38 گرم'},
  {code:'2',name:'دستکش جراحی'},
  {code:'3',name:'گان بیمار آبی 38 گرم'},
  {code:'4',name:'کاور آسيتن بیمار'},
 ];
 for(const q of ['استین','آستین','آستين']){
  const found=ids(q,catalog);
  assert.equal(found[0],'1');for(const code of ['3090004','2180004','3090002','4'])assert.ok(found.includes(code));
  assert.ok(!found.includes('2'));assert.ok(!found.includes('3'));
 }
 assert.deepEqual(ids('3090004',catalog),['3090004']);
 assert.deepEqual(ids('آستین ۳۰ گرم',catalog),[]);
 assert.deepEqual(ids('آستین ۳۸ گرم',catalog),['1']);
 assert.deepEqual(ids('3090004 آستین 30 گرم',catalog),[]);
 assert.ok(!ids('دستپوش',catalog).includes('1'));
 assert.deepEqual(ids('استین',catalog.slice(4,6)),[]);
})

test('native workshop station catalog keeps sleeve suggestions in the selected authorized stage',()=>{
 const snapshot={sourceDate:'1405/10/02',variants:[],catalog:[
  {code:'3090004',name:'دستپوش  بيمار آبي نفتي 38 گرم',group:309,active:true,unit:'عدد'},
  {code:'2180004',name:'برش دستپوش  بيمار آبي نفتي 38 گرم',group:218,active:true,unit:'عدد'},
  {code:'3090002',name:'دستپوش بیمار سفید 30 گرم',group:309,active:false,unit:'عدد'},
  {code:'4200001',name:'کیف بیمار',group:420,active:true,unit:'عدد'},
 ]};
 const options=(allowed,station)=>reportCatalog(snapshot,allowed).products.filter(p=>p.choices.some(c=>c.station===station&&c.stage===''));
 assert.deepEqual(ids('استین',options(['1'],'11')),['2180004']);
 assert.deepEqual(ids('آستین',options(['1'],'13')),['3090004']);
 assert.deepEqual(ids('استین',options(['2'],'13-W2')),['3090004']);
 assert.deepEqual(ids('استین',options(['2'],'22')),[]);
 assert.deepEqual(ids('استین',options(['2'],'11')),[]);
 assert.deepEqual(ids('استین',options([],'13')),[]);
})
