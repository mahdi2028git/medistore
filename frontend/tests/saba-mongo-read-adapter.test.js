import test from 'node:test'
import assert from 'node:assert/strict'
import {sabaMongoReadMode,listSabaMongoPage,dailySabaMongoReceiptTotals,compareSabaMongoPage,runSabaMongoShadow,sabaMigrationManifest} from '../server/utils/saba-mongo-read-adapter.mjs'
const scope={workshop:'1',month:'1405/01',limit:2}
function receipt(i,over={}){
 return {_id:`saba:1405:1:100:${i}`,schemaVersion:1,recordRole:'operational_projection',workshop:'1',date:'1405/01/02',sourceAsOf:'1405/01/03',productCode:'1001',productName:'Synthetic product',sourceUnit:'عدد',displayUnit:'عدد',centerCode:'1002',stage:'Synthetic stage',orderId:'1',orderNumber:'1',fiscalPeriod:1,receiptHeaderId:'100',receiptItemId:String(i),receiptNumber:'1',warehouse:'Synthetic warehouse',receiptQuantity:10,finalEquivalent:1,...over}
}
function fake(rows,aggregate=[]){
 const calls=[]
 const db={collection(name){calls.push(['collection',name]);return {find(filter,opts){calls.push(['find',filter,opts]);return {sort(sort){calls.push(['sort',sort]);return this},limit(n){calls.push(['limit',n]);return this},async toArray(){return rows}}},aggregate(pipeline,opts){calls.push(['aggregate',pipeline,opts]);return {async toArray(){return aggregate}}}}}}
 return {db,calls}
}
test('default/off/typo live do not exercise Mongo; shadow is only available mode',async()=>{
 for(const env of [{},{SABA_MONGO_READ_MODE:'mongo'},{SABA_MONGO_READ_MODE:'live'}]){
  assert.equal(sabaMongoReadMode(env),'off')
  assert.deepEqual(await runSabaMongoShadow({env,db:{collection(){throw Error('must not run')}}}),{mode:'off'})
 }
 assert.equal(sabaMongoReadMode({SABA_MONGO_READ_MODE:'shadow'}),'shadow')
})
test('receipt page uses bounded projected keyset read and returns no unlisted field',async()=>{
 const x=fake([receipt(1,{privateBlob:'secret'}),receipt(2),receipt(3)])
 const result=await listSabaMongoPage(x.db,'receipts',scope)
 assert.equal(result.items.length,2);assert.equal(result.hasMore,true);assert.equal(result.items[0].privateBlob,undefined)
 assert.deepEqual(result.nextCursor,{date:'1405/01/02',id:'saba:1405:1:100:2'})
 assert.deepEqual(x.calls[0],['collection','production_receipts'])
 assert.equal(x.calls[1][1].workshop,'1');assert.equal(x.calls[1][1].recordRole,'operational_projection')
 assert.equal(x.calls[1][2].projection.privateBlob,undefined);assert.deepEqual(x.calls.at(-1),['limit',3])
 const y=fake([receipt(3)]);await listSabaMongoPage(y.db,'receipts',{...scope,cursor:result.nextCursor})
 assert.deepEqual(y.calls[1][1].$or,[{date:{$gt:'1405/01/02'}},{date:'1405/01/02',_id:{$gt:'saba:1405:1:100:2'}}])
})
test('authorization scope, invalid kind, max page size, cursor and invalid returned rows fail closed',async()=>{
 for(const s of [{...scope,workshop:'2'},{...scope,limit:101},{...scope,month:'1405/19'},{...scope,cursor:{date:'1405/02/01',id:'saba:1405:1:100:1'}}]){
  await assert.rejects(listSabaMongoPage(fake([receipt(1)]).db,'receipts',s))
 }
 await assert.rejects(listSabaMongoPage(fake([]).db,'constructor',scope))
 await assert.rejects(listSabaMongoPage(fake([receipt(2),receipt(1)]).db,'receipts',scope))
 await assert.rejects(listSabaMongoPage(fake([receipt(1),receipt(1)]).db,'receipts',scope))
 await assert.rejects(listSabaMongoPage(fake([receipt(1,{recordRole:'evidence_only'})]).db,'receipts',scope))
 await assert.rejects(listSabaMongoPage(fake([receipt(1,{recordRole:'evidence_only',finalEquivalent:1})]).db,'receipts',{...scope,role:'evidence_only'}))
})
test('daily total grouping is scoped exactly and held records cannot count',async()=>{
 const x=fake([], [{_id:'1405/01/02',quantity:70,count:3,sourceAsOf:'1405/01/03'}])
 assert.deepEqual(await dailySabaMongoReceiptTotals(x.db,{workshop:'1',month:'1405/01',productCode:'1001',displayUnit:'عدد'}),[{date:'1405/01/02',quantity:70,count:3,sourceAsOf:'1405/01/03'}])
 const match=x.calls[1][1][0].$match
 assert.deepEqual([match.workshop,match.recordRole,match.finalEquivalent,match.productCode,match.displayUnit],['1','operational_projection',1,'1001','عدد'])
 assert.deepEqual(x.calls[1][1].at(-1),{$limit:32})
 await assert.rejects(dailySabaMongoReceiptTotals(x.db,{workshop:'1',month:'1405/01',productCode:{$ne:''},displayUnit:'عدد'}))
})
test('shadow parity detects field/missing differences and never returns private rows',async()=>{
 const expected={items:[receipt(1),receipt(2)],hasMore:false,nextCursor:null}
 const a=await runSabaMongoShadow({env:{SABA_MONGO_READ_MODE:'shadow'},db:fake([receipt(1),receipt(2,{receiptQuantity:42})]).db,kind:'receipts',scope,expected})
 assert.deepEqual(a,{mode:'shadow',matched:false,expected:2,actual:2,missing:0,extra:0,changed:1,cursorMatch:true})
 const b=compareSabaMongoPage('receipts',scope,expected,{items:[receipt(1)],hasMore:false,nextCursor:null})
 assert.equal(b.missing,1)
 const c=await runSabaMongoShadow({env:{SABA_MONGO_READ_MODE:'shadow'},db:{collection(){throw Error('credential-secret')}},kind:'receipts',scope,expected})
 assert.deepEqual(c,{mode:'shadow',matched:false,reason:'unavailable_or_invalid'})
})
test('offline manifest digest deterministic, duplicate IDs and countable evidence rejected',async()=>{
 const a=receipt(1),b=receipt(2,{recordRole:'evidence_only',finalEquivalent:0})
 const first=await sabaMigrationManifest('receipts',[a,b]),second=await sabaMigrationManifest('receipts',[b,a])
 assert.deepEqual(first,second);assert.equal(first.count,2);assert.equal(first.counts.operational_projection,1);assert.equal(first.counts.evidence_only,1)
 assert.equal(first.sha256.length,64);assert.notEqual(first.sha256,(await sabaMigrationManifest('receipts',[a,{...b,receiptQuantity:11}])).sha256)
 await assert.rejects(sabaMigrationManifest('receipts',[a,a]))
 await assert.rejects(sabaMigrationManifest('receipts',[{...b,finalEquivalent:1}]))
})

test('canonical orders retain stable period ID and evidence is never read as operational',async()=>{
 const base={_id:'saba:1405:1:123',schemaVersion:1,recordRole:'operational_projection',workshop:'1',date:'1405/01/02',sourceAsOf:'1405/01/03',productCode:'1001',productName:'Synthetic order',sourceUnit:'عدد',displayUnit:'عدد',centerCode:'1002',stage:'Synthetic stage',fiscalPeriod:1,orderId:'123',orderNumber:'5',requestedQuantity:7};
 const x=fake([base]);const page=await listSabaMongoPage(x.db,'orders',scope);assert.equal(page.items[0].requestedQuantity,7);assert.equal(x.calls[0][1],'production_orders');
 await assert.rejects(listSabaMongoPage(fake([{...base,_id:'saba:1405:1:124'}]).db,'orders',scope));
 const ev={...base,recordRole:'evidence_only',sourceAsOf:null,stage:null,displayUnit:null};await assert.rejects(listSabaMongoPage(fake([ev]).db,'orders',scope));
 assert.equal((await listSabaMongoPage(fake([ev]).db,'orders',{...scope,role:'evidence_only'})).items.length,1);
})
