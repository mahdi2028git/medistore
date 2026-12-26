import test from 'node:test'
import assert from 'node:assert/strict'
import {previewTargetImport} from '../shared/saba-target-import.mjs'
const goods=[{code:'4019999',name:'ست فرضی',basis:'ست',eligible:true},{code:'1019999',name:'پارچه فرضی',basis:'متر',eligible:false}]
test('Excel target preview accepts only exact eligible codes/names and nonnegative integer goal; rejects duplicates and wrong workshop',()=>{
 const h=['کد کالا','نام محصول','تعداد هدف'];const r=previewTargetImport([h,['۴۰۱۹۹۹۹','ست فرضی','۱۲۳']],goods);assert.deepEqual(r.rows,[{code:'4019999',name:'ست فرضی',unit:'ست',quantity:123}]);assert.deepEqual(r.errors,[])
 for(const sheet of [[h,['4019999','wrong',1]],[h,['1019999','پارچه فرضی',1]],[h,['4019999','ست فرضی',-1]],[h,['4019999','ست فرضی',1.5]],[h,['4019999','ست فرضی',1],['4019999','ست فرضی',2]]])assert(previewTargetImport(sheet,goods).errors.length)
})
