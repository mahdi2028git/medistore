import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {parse,compileScript,compileTemplate} from '@vue/compiler-sfc'
import {documentIdentity,priorProforma,proformaPreview,mergeProformaTargets,proformaCanonical,proformaIdentityFromRows} from '../shared/saba-proforma-target.mjs'
import {positionedProformaSheet} from '../shared/saba-proforma-pdf.mjs'
import {saveProformaTargets} from '../server/utils/saba-proforma-target.js'
const month='1405/10',shop='1',row={code:'3040005',name:'شان نمونه',unit:'عدد',quantity:200},catalog=[{...row,eligible:true,basis:'عدد',shop:'1'},{code:'4010003',name:'ست نمونه MRI',eligible:true,basis:'ست',shop:'1'},{code:'4100001',name:'لباس نمونه',eligible:true,basis:'عدد',shop:'2'}]
test('proforma strict document and original 61 guard',()=>{
 assert.deepEqual(documentIdentity('۰۶۱','۱۴۰۵/۱۰/۰۱'),{number:'61',date:'1405/10/01'})
 assert.deepEqual(proformaIdentityFromRows([['شماره سریال','۶۲'],['تاریخ','۱۴۰۵/۱۰/۰۲']]),{number:'62',date:'1405/10/02'})
 assert.ok(priorProforma(documentIdentity('61','1405/10/01')));assert.throws(()=>documentIdentity('','1405/10/01'));assert.throws(()=>documentIdentity('61','not date'))
})
test('Excel preview uses exact code/name/unit, sums duplicates, scope restrictions and rejects raw',()=>{
 const h=['شماره','کد کالا','شرح کالا','تعداد','واحد','قیمت'],x=[h,[1,row.code,row.name,'۱۰۰','عدد',1234],[2,row.code,row.name,100,'عدد',100]]
 assert.deepEqual(proformaPreview(x,catalog).rows,[{...row,shop}])
 assert.equal(proformaPreview([...x,[3,'1010121','اسپان',80,'عدد']],catalog).errors.length,1)
 assert.equal(proformaPreview([h,[1,'4100001','لباس نمونه',500,'عدد']],catalog,['1']).errors.length,1)
 assert.equal(proformaPreview([h,[1,row.code,row.name,10,'ست']],catalog).errors.length,1)
 assert.equal(proformaPreview([h,[1,row.code,'نام دیگر',10,'عدد']],catalog).errors.length,1)
 assert.equal(mergeProformaTargets([{...row,quantity:100}], [row])[0].quantity,300)
 assert.throws(()=>mergeProformaTargets([{...row,quantity:1000000}],[row]))
})
test('positioned PDF table reads code/name/quantity/unit columns, not prices, errors on unreadable page',()=>{
 const t=(str,x,y)=>({str,transform:[1,0,0,1,x,y],width:0})
 const pages=[[t('کد کالا',400,100),t('شرح کالا',300,100),t('تعداد',200,100),t('واحد',150,100),t('قیمت',30,100),t(row.code,400,80),t(row.name,300,80),t('200',200,80),t('عدد',150,80),t('999999',30,80)]]
 assert.deepEqual(proformaPreview(positionedProformaSheet(pages),catalog).rows,[{...row,shop}])
 assert.throws(()=>positionedProformaSheet([[t('تصویر',100,20)]]))
})
function dbFake(){
 const sql=new DatabaseSync(':memory:')
 function prepare(query){let args=[];const s={bind(...a){args=a;return s},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}},async first(){return sql.prepare(query).get(...args)??null}};return s}
 return {sql,prepare,async batch(stmts){sql.exec('BEGIN');try{const result=[];for(const s of stmts)result.push(await s.run());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}}
}
test('atomic additive save, same document and content dedupe, revision conflict, no double count or raw writes',async()=>{
 const db=dbFake(),arg={shop,month,doc:documentIdentity('62','1405/10/02'),expectedRevision:0,addition:[row]}
 assert.equal((await saveProformaTargets(db,{...arg,doc:documentIdentity('61','1405/10/01')})).status,'already')
 assert.equal((await saveProformaTargets(db,arg)).status,'saved')
 assert.equal((await saveProformaTargets(db,arg)).status,'already')
 assert.equal((await saveProformaTargets(db,{...arg,doc:documentIdentity('63','1405/10/02'),expectedRevision:1})).status,'already')
 assert.equal((await saveProformaTargets(db,{...arg,addition:[{...row,quantity:400}]})).status,'duplicate')
 const next={...arg,doc:documentIdentity('64','1405/10/03'),addition:[{...row,quantity:300}]}
 assert.equal((await saveProformaTargets(db,next)).status,'conflict')
 assert.equal((await saveProformaTargets(db,{...next,expectedRevision:1})).status,'saved')
 assert.equal(JSON.parse(db.sql.prepare('SELECT rows_json FROM saba_manual_production_targets_v1').get().rows_json)[0].quantity,500)
 assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM saba_proforma_target_import_v1').get().n,2)
})
test('manager-only additive entry is in targets page; legacy import remains and no file sent',()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8'),s=read('../components/SabaProformaTargets.vue'),page=read('../pages/saba-product-targets.vue'),api=read('../server/api/planning/saba-proforma-target.js')
 const {descriptor,errors}=parse(s);assert.deepEqual(errors,[]);const script=compileScript(descriptor,{id:'proof'});assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'SabaProformaTargets.vue',id:'proof',compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
 assert.match(page,/SabaProformaTargets v-if="!isPast"/);assert.match(page,/applyTargetFile/);assert.match(s,/افزودن قطعی به هدف ماه/);assert.match(api,/!scope.manager\|\|scope.staffReadOnly/);assert.match(api,/getRequestHeader\(event,'origin'\)/);assert.match(api,/normalizeManualTargets/)
})
