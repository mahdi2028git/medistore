import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {WHOLESALE_TIERS,wholesaleProducts,wholesaleSource,wholesaleLink,wholesalePrefill} from '../shared/storefront-wholesale.mjs'
import {normalizeCustomerOrder,attachCustomerProducts} from '../shared/saba-customer-production-order.mjs'
const catalog=[
 {id:2078033,name:'گان بیمار ساده',unit:'',orderable:true,price_rial:2871000},
 {id:2078834,name:'ست گان کلاه شلوار بیمار',unit:'',orderable:true},
 {id:99,name:'محصول غیرفعال',unit:'عدد',orderable:false},
 {id:100,name:'واحد نامعلوم',unit:'متر',orderable:true}
]
test('wholesale selection uses only active catalog and meaningful count/set units',()=>{
 assert.deepEqual(wholesaleProducts(catalog).map(p=>[p.id,p.unit]),[[2078033,'عدد'],[2078834,'ست']])
 assert.deepEqual(wholesaleProducts(null),[])
})
test('every quantity tier round-trips; source limited to known channels',()=>{
 assert.deepEqual(WHOLESALE_TIERS,[100,500,1000,5000])
 for(const tier of WHOLESALE_TIERS){
  const url=new URL(wholesaleLink(2078834,tier,'torob'),'https://meditoos.ir')
  assert.equal(url.pathname,'/production-order')
  const result=wholesalePrefill(Object.fromEntries(url.searchParams),catalog)
  assert.equal(result.line.quantity,String(tier));assert.equal(result.line.unit,'ست');assert.match(result.note,/ترب/)
 }
 assert.equal(wholesaleSource('https://example.invalid'),'')
 assert.equal(wholesaleSource(['torob']),'')
 assert.equal(wholesaleSource('constructor'),'')
 assert.equal(wholesaleLink(2078033,150,'torob'),'/production-order')
 assert.equal(wholesaleLink('2078033',100,'torob'),'/production-order')
})
test('malicious or inactive prefill cannot insert a row or arbitrary note',()=>{
 for(const q of [{product:['2078033'],quantity:'100'},{product:'99',quantity:'500'},{product:'100',quantity:'100'},{product:'2078033',quantity:'1000000'},{product:'<script>',quantity:'100'},{product:'2078033',quantity:['100']}]) {
  const v=wholesalePrefill({...q,wholesale:'1',source:'https://bad.invalid'},catalog)
  assert.equal(v.line,null);assert.equal(v.note,'استعلام خرید عمده')
 }
 assert.equal(wholesalePrefill({product:'2078033',quantity:'100'},catalog),null)
})
test('wholesale prefill is compatible with established server request validation without price injection',()=>{
 const prefill=wholesalePrefill({wholesale:'1',product:'2078033',quantity:'1000',source:'instagram'},catalog)
 const form={version:1,id:'33333333-3333-4333-8333-333333333333',customer:'مرکز نمونه آزمایشی',phone:'09120000000',deliveryDate:'1405/10/22',note:prefill.note,lines:[{...prefill.line,quantity:Number(prefill.line.quantity),price_rial:1}]}
 const input=normalizeCustomerOrder(form,'1405/10/10')
 assert(input);const request=attachCustomerProducts(input,catalog)
 assert.equal(request.lines[0].quantity,1000)
 assert.equal(request.lines[0].name,'گان بیمار ساده')
 assert.equal(Object.hasOwn(request.lines[0],'price_rial'),false)
 assert.match(request.note,/اینستاگرام/)
})
test('wholesale page uses existing public catalog, contact and order flow only',()=>{
 const see=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 const page=see('../pages/wholesale.vue'),order=see('../pages/production-order.vue')
 assert.match(page,/useFetch\('\/api\/products'/)
 assert.match(page,/wholesaleLink\(product\.value\.id,quantity,source\.value\)/)
 assert.match(page,/tel:\+982191015246/)
 assert.match(page,/درخواست نمونه/);assert.match(page,/همکاری فروش و نمایندگی/)
 assert.match(order,/wholesalePrefill\(route\.query,products\.value\)/)
 assert.match(order,/if\(prefill\.line&&!lines\.value\.length\)lines\.value\.push\(prefill\.line\)/)
 assert.match(order,/\$fetch\('\/api\/saba-customer-production-order'/)
 assert.match(see('../components/PublicStoreInfo.vue'),/href="\/wholesale"/)
})
