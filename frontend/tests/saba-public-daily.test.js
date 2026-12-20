import test from 'node:test'
import assert from 'node:assert/strict'
import {parseDaily,insertSql} from '../shared/saba-public-daily.mjs'
const row={code:'۰۰۱۲',unit:'ست',good:0,waste:null,rework:1,packs:0,size:100}
const base={id:'11111111-1111-4111-8111-111111111111',date:'۱۴۰۴/۱۲/۲۹',shop:1,shift:'صبح',people:null,machines:0,power:0,other:null,setup:30,rows:[row]}
const parse=changes=>parseDaily({...base,...changes},'1405/01/01')
test('daily inbox preserves zeros, missing optional numbers and codes',()=>{
 for(const shop of [1,2]){
  const data=parse({shop})
  assert.equal(data.rows[0].code,'0012')
  assert.equal(data.date,'1404/12/29')
  assert.equal(data.power,0)
  assert.equal(data.other,null)
  assert.equal(data.rows[0].good,0)
 }
})
test('rejects extra fields, invalid dates, counts, duplicate models and unsafe submission shapes',()=>{
 for(const x of [{date:'1405/01/02'},{date:'1404/12/30'},{date:'1404/13/01'},{shop:3},{shop:'1'},{id:''},{shift:'abc'},{other:1411},{power:-1},{people:1.5},{status:'accepted'},{rows:[]},{rows:[row,{...row,code:'0012'}]},{rows:Array(13).fill(row)}])assert.equal(parse(x),null)
 for(const x of [{code:'x'},{code:'<script>'},{good:null},{good:'1'},{good:-1},{good:1.1},{unit:'کیلو'},{size:null},{name:'a'}])assert.equal(parse({rows:[{...row,...x}]}),null)
 assert.doesNotMatch(insertSql,/UPDATE|DELETE|REPLACE|capacity_monthly|orders|goods_master/i)
})
