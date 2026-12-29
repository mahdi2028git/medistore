import test from 'node:test'
import assert from 'node:assert/strict'
import {productionProductKind,productionKindTotals} from '../shared/saba-production-product-kind.mjs'
test('product family does not mix cuts, sets or individual products',()=>{
 const rows=[{code:'2040027',name:'برش گان MRI',stage:'cut',unit:'عدد',quantity:7385},{code:'3060005',name:'ملحفه بدون کش',stage:'finished',unit:'عدد',quantity:900},{code:'3010026',name:'گان بیمار',stage:'finished',unit:'عدد',quantity:1050},{code:'4020002',name:'ست ملحفه و روبالشی',stage:'finished',unit:'ست',quantity:1200},{code:'4200007',name:'کیف چرمی',stage:'finished',unit:'عدد',quantity:40},{code:'4100008',name:'لباس مردانه',stage:'finished',unit:'عدد',quantity:60}]
 assert.deepEqual(rows.map(productionProductKind),['برش','ملحفه','گان','ست','کیف','لباس پارچه‌ای']);assert.equal(productionKindTotals(rows).length,6);assert.equal(productionKindTotals(rows).find(r=>r.label==='ست').quantity,1200)
})
