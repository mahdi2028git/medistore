import test from 'node:test'
import assert from 'node:assert/strict'
import readExcel from 'read-excel-file/node'
import {productionWorkbook} from '../shared/saba-production-export.mjs'
import {csvOrSheetPaste,readWarehouseRows,requiredRecipeCodes,stockRequirements,makeManagerContext} from '../shared/saba-commercial-manager-inputs.mjs'
const asOf='1405/10/04',shop='1',set='4010001',cut='2040001',material='1010001'
const source={shop,month:'1405/10',asOf,bomSource:'synthetic-source-hash',orders:[{id:'sample:1',code:set,name:'ست آزمایشی',unit:'ست',quantity:5,dueDate:'1405/10/30'}],goods:[{code:set,name:'ست آزمایشی',unit:'ست',variants:[{key:'synthetic-set',output:1,stage:'ست',materials:[{code:cut,name:'برش آزمایشی',unit:'عدد',quantity:1}]}]},{code:cut,name:'برش آزمایشی',unit:'عدد',variants:[{key:'synthetic-cut',output:1,stage:'برش',materials:[{code:material,name:'پارچه آزمایشی',unit:'متر',quantity:1.2}]}]},{code:material,name:'پارچه آزمایشی',unit:'متر',variants:[]}],reference:{rows:[{warehouse:'cut-warehouse',code:cut,unit:'عدد',balance:900,reconciled:true}]}}
const routes=[{code:set,formulaKey:'synthetic-set',warehouse:'finished-warehouse',resource:'packing',minimum:'3',maximum:'7',dailyTarget:'5',materials:[{code:cut,warehouse:'cut-warehouse'}]},{code:cut,formulaKey:'synthetic-cut',warehouse:'cut-warehouse',resource:'cutting',minimum:'10',maximum:'20',dailyTarget:'15',buffer:'2',materials:[{code:material,warehouse:'material-warehouse'}]}]
const draft={shop,asOf,confirmed:true,stockSource:'SYNTHETIC source',capacitySource:'SYNTHETIC capacity',fulfillmentSource:'SYNTHETIC fulfillment',routes,stock:[{warehouse:'finished-warehouse',code:set,unit:'ست',free:'0'},{warehouse:'cut-warehouse',code:cut,unit:'عدد',free:'2'},{warehouse:'material-warehouse',code:material,unit:'متر',free:'20.5'}],fulfilled:[{id:'sample:1',quantity:'0'}],extraCuts:[],closed:[]}
test('stock import accepts exact Persian CSV or pasted cells, preserves explicit zero',()=>{
 const rows=csvOrSheetPaste('انبار\tکد کالا\tواحد\tموجودی آزاد\n۱۱\t۲۰۴۰۰۰۱\tعدد\t۰\nمواد\t۱۰۱۰۰۰۱\tمتر\t۲۰٫۵')
 const imported=readWarehouseRows(rows)
 assert.equal(imported.ok,true);assert.equal(imported.rows[0].warehouse,'11');assert.equal(imported.rows[0].free,0);assert.equal(imported.rows[1].free,20.5)
 assert.equal(readWarehouseRows([['warehouse','code','unit','free'],['a',cut,'عدد','']]).ok,false)
 assert.equal(readWarehouseRows([['warehouse','code','unit','free'],['a',cut,'عدد','0'],['a',cut,'عدد','1']]).ok,false)
 assert.equal(readWarehouseRows([['warehouse','code','unit','free'],['a',cut,'عدد','1.2']]).ok,false)
 const csv=csvOrSheetPaste('warehouse,code,unit,free\n"a,b",2040001,عدد,1');assert.equal(csv[1][0],'a,b')
 assert.equal(csvOrSheetPaste('warehouse,code,unit,free\n"a,2040001,عدد,1'),null)
})
test('selected formula brings exact components, not historical balance or arbitrary set equivalence',()=>{
 assert.deepEqual(requiredRecipeCodes(source,routes).map(r=>r.code),[set,cut])
 assert.equal(stockRequirements(source,routes).length,3)
 const result=makeManagerContext(source,draft);assert.equal(result.ok,true)
 assert.equal(result.context.recipes[0].materials[0].code,cut);assert.equal(result.context.stock.find(x=>x.code===cut).free,2)
 assert.equal(result.context.buffer[0].quantity,2);assert.equal(result.context.fulfilled[0].quantity,0)
 const unknown=makeManagerContext(source,{...draft,stock:draft.stock.filter(x=>x.code!==cut)});assert.equal(unknown.ok,false);assert.equal(unknown.reason,'stock-required:'+cut)
 assert.equal(makeManagerContext(source,{...draft,confirmed:false}).ok,false)
 assert.equal(makeManagerContext(source,{...draft,fulfilled:[{id:'sample:1',quantity:''}]}).ok,false)
 const wrongRoute=[{...routes[0],materials:[{code:cut,warehouse:'wrong-warehouse'}]},routes[1]]
 assert.equal(makeManagerContext(source,{...draft,routes:wrongRoute}).reason,'material-warehouse-required:'+cut)
})

test('real XLSX round trip and exported historical balance cannot be imported as free stock',async()=>{
 const workbook=productionWorkbook([{name:'stock',rows:[['انبار','کد کالا','واحد','موجودی آزاد'],['11',cut,'عدد',0],['مواد',material,'متر',20.5]]}])
 const rows=await readExcel(Buffer.from(workbook))
 const loaded=readWarehouseRows(rows)
 assert.equal(loaded.ok,true)
 assert.equal(loaded.rows[0].free,0);assert.equal(loaded.rows[1].free,20.5)
 const oldHistoricalColumns=[['انبار','کد کالا','واحد','موجودی انبار'],['11',cut,'عدد',900]]
 assert.equal(readWarehouseRows(oldHistoricalColumns).reason,'stock-header-required')
 const noFree=makeManagerContext({...source,reference:{...source.reference,asOf:null,rows:[{warehouse:'cut-warehouse',code:cut,unit:'عدد',balance:900,reconciled:true}]}},{...draft,stock:draft.stock.filter(x=>x.code!==cut)})
 assert.equal(noFree.ok,false);assert.equal(noFree.reason,'stock-required:'+cut)
})

test('pending-only candidate may prepare route before acceptance without claiming fulfillment or demand',()=>{
 const prospective={...source,orders:[],candidates:[{code:set,name:'ست آزمایشی',unit:'ست',quantity:5,dueDate:'1405/10/30'}]}
 assert.deepEqual(requiredRecipeCodes(prospective,routes).map(r=>r.code),[set,cut])
 const r=makeManagerContext(prospective,{...draft,fulfilled:[]});assert.equal(r.ok,true)
 assert.equal(r.context.fulfilled.length,0);assert.equal(r.context.recipes.length,2)
})

test('optional verified per-worker productivity is preserved; extra final SKU creates no demand',()=>{
 const s={...source,orders:[],finalProducts:[{code:set,name:'ست آزمایشی',unit:'ست',hasFormula:true}]}
 const result=makeManagerContext(s,{...draft,fulfilled:[],extraProducts:[set],routes:[{...routes[0],workerDailyRate:'2'},routes[1]]})
 assert.equal(result.ok,true);assert.equal(result.context.recipes[0].workerDailyRate,2)
 assert.deepEqual(result.context.capacityProducts,[{code:set,unit:'ست'}]);assert.deepEqual(result.context.fulfilled,[])
 assert.equal(makeManagerContext(s,{...draft,fulfilled:[],extraProducts:[set],routes:[{...routes[0],workerDailyRate:'99'},routes[1]]}).reason,'worker-rate-invalid:'+set)
 assert.equal(makeManagerContext(s,{...draft,fulfilled:[],extraProducts:['9999999']}).reason,'final-product-invalid')
})
