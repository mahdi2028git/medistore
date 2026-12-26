import test from 'node:test'
import assert from 'node:assert/strict'
import {customerProduct,publicCatalog} from '../server/utils/catalog-control.js'

const row={id:999001,name:'گان بیمار اسلیو آبی نفتی 38 گرم اسپان',label:'بسته 10 عددی',kind:'gtin',registration_status:'approved',gtin:'6260000000000',visible:true,price_rial:15000,profile:{description:'تست'}}
test('cached projection preserves public output and isolates caller mutations',()=>{
 const expected=customerProduct(row)
 const [first]=publicCatalog([row])
 assert.deepEqual(first,expected)
 assert.ok(first.specs.length)
 first.specs[0].value='mutation'
 first.name='mutation'
 assert.deepEqual(publicCatalog([row]),[expected])
})
test('visibility, approval, profile and price always use current D1 row',()=>{
 publicCatalog([row])
 assert.deepEqual(publicCatalog([{...row,visible:false}]),[])
 assert.deepEqual(publicCatalog([{...row,registration_status:'pending'}]),[])
 const changed={...row,price_rial:20000,profile:{name:'نام جدید',description:'توضیح جدید'}}
 assert.deepEqual(publicCatalog([changed]),[customerProduct(changed)])
 assert.equal(publicCatalog([changed])[0].name,'نام جدید')
 assert.equal(publicCatalog([changed])[0].price_rial,20000)
 assert.equal(publicCatalog([row])[0].price_rial,15000)
})
