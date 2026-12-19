import {sheetParts} from '../public/saba-details.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
test('private formula preview checks code, name and quantity and ignores packaging',()=>{
 const p={name:'گان نمونه',code:'3019999'}
 const row='3019999\tگان نمونه\t2049999\tبرش نمونه\t۱\t1059999\tپاکت\t1'
 assert.equal(sheetParts(row,p).length,1)
 assert.equal(sheetParts(row,{...p,name:'مدل دیگر'}),null)
 assert.equal(sheetParts(row,{...p,code:'123'}),null)
 assert.equal(sheetParts(row.replace('۱','=1'),p),null)
})