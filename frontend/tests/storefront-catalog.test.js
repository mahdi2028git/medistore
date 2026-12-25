import test from 'node:test'
import assert from 'node:assert/strict'
import {filterCatalog,filterOptions,cartSummary,validCartItem,displayRetailToman,roundedRetailToman,clampRetailQuantity} from '../utils/storefront-catalog.js'
const p=[{id:1,name:'ملحفه 120×220',group:'ملحفه',price_rial:50000,specs:[{label:'رنگ',value:'سفید'},{label:'اندازه',value:'120×220'}]},{id:2,name:'گان بیمار',group:'گان',price_rial:null,specs:[{label:'رنگ',value:'آبی'}]},{id:3,name:'شان',group:'شان',price_rial:100000,orderable:false,specs:[]}]
test('search digits and all words',()=>assert.deepEqual(filterCatalog(p,{query:'۱۲۰ سفید'}).map(x=>x.id),[1]))
test('filter exact attribute',()=>assert.deepEqual(filterCatalog(p,{filters:{رنگ:'آبی'}}).map(x=>x.id),[2]))
test('unknown prices excluded',()=>assert.deepEqual(filterCatalog(p,{pricedOnly:true}).map(x=>x.id),[1,3]))
test('descending price keeps unknown last',()=>assert.deepEqual(filterCatalog(p,{sort:'price-desc'}).map(x=>x.id),[3,1,2]))
test('valid options only',()=>assert.equal(filterOptions(p,'رنگ').length,2))
test('cart does not assume missing price or allow unavailable product',()=>assert.deepEqual(cartSummary([{id:1,quantity:2},{id:2,quantity:4},{id:3,quantity:1},{id:9,quantity:1}],p),{total:'100000',unpriced:1,unavailable:2}))
test('invalid quantity',()=>assert.equal(validCartItem({id:1,quantity:0},p),false))
test('large price totals remain exact',()=>assert.deepEqual(cartSummary([{id:1,quantity:1000}],[{id:1,price_rial:1000000000000}]),{total:'1000000000000000',unpriced:0,unavailable:0}))

test('storefront price displays rounded whole Toman without altering exact Rial totals',()=>{assert.equal(roundedRetailToman(2553276),255328n);assert.equal(displayRetailToman(2553276),'۲۵۵٬۳۲۸ تومان');assert.equal(roundedRetailToman('2553274'),255327n);assert.equal(roundedRetailToman(5),1n);assert.equal(roundedRetailToman(0),0n);assert.equal(roundedRetailToman('9999999999999999'),1000000000000000n);assert.equal(cartSummary([{id:1,quantity:2}],[{id:1,price_rial:2553276}]).total,'5106552');assert.equal(displayRetailToman('5106552'),'۵۱۰٬۶۵۵ تومان')})
test('mobile quantity stepper clamps integer count at one and 1000',()=>{assert.equal(clampRetailQuantity(0),1);assert.equal(clampRetailQuantity(''),1);assert.equal(clampRetailQuantity('foo'),1);assert.equal(clampRetailQuantity(3.9),3);assert.equal(clampRetailQuantity(1001),1000)})
