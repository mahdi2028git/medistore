import test from 'node:test'
import assert from 'node:assert/strict'
import {combineTargetScopes,scopedTargetSaves} from '../shared/saba-target-scopes.mjs'
import {previewTargetImport} from '../shared/saba-target-import.mjs'
const month='1405/10'
const fixture=()=>[
 {shop:'1',month,canManage:true,revision:2,catalog:[{code:'4010001',name:'ست گان',basis:'ست',shop:'1',eligible:true},{code:'3010001',name:'گان',basis:'عدد',shop:'1',eligible:true}],rows:[{code:'4010001',unit:'ست',quantity:5}],heldCount:1},
 {shop:'2',month,canManage:true,revision:7,catalog:[{code:'4200001',name:'کیف',basis:'عدد',shop:'2',eligible:true}],rows:[{code:'4200001',unit:'عدد',quantity:1}]}
]
test('manager combined target catalog uses exact scoped eligible goods and separate revisions',()=>{
 const s=combineTargetScopes(fixture(),month);assert.equal(s.catalog.length,3);assert.equal(s.rows.length,2);assert.equal(s.heldCount,1)
 const batches=scopedTargetSaves(s,{'3010001':'4','4200001':'3'},{'3010001':true,'4200001':true})
 assert.deepEqual(batches.map(b=>[b.shop,b.revision,b.changedCodes]),[['1',2,['3010001']],['2',7,['4200001']]])
 assert.deepEqual(batches[0].rows,[{code:'3010001',unit:'عدد',quantity:4},{code:'4010001',unit:'ست',quantity:5}])
 assert.deepEqual(batches[1].rows,[{code:'4200001',unit:'عدد',quantity:3}])
 // On partial save, retry only still-touched scope, never resave succeeded shop.
 assert.deepEqual(scopedTargetSaves(s,{'4200001':'3'},{'4200001':true}).map(b=>b.shop),['2'])
 const preview=previewTargetImport([['کد کالا','نام محصول','تعداد هدف'],['4010001','ست گان',6],['4200001','کیف',3]],s.catalog)
 assert.equal(preview.errors.length,0);assert.equal(preview.rows.length,2)
 assert.equal(previewTargetImport([['کد کالا','نام محصول','تعداد هدف'],['1010001','اسپان',4]],s.catalog).errors.length,1)
})
test('unscoped, duplicate, raw and unauthorized responses cannot enter combined editor',()=>{
 for(const bad of [{shop:'2',eligible:true,code:'4010001'},{shop:'1',eligible:true,code:'4200001'},{shop:'2',eligible:false,code:'1010001'}]){
  const f=fixture();f[1].catalog=[bad];assert.throws(()=>combineTargetScopes(f,month))
 }
 const f=fixture();f[0].canManage=false;assert.throws(()=>combineTargetScopes(f,month),{statusCode:403})
 const s=combineTargetScopes(fixture(),month);assert.throws(()=>scopedTargetSaves(s,{'1010001':'2'},{'1010001':true}))
})
