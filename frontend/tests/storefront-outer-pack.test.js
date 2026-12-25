import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {mergeCatalog,publicCatalog,customerProduct,validateProductProfile,attachProfiles} from '../server/utils/catalog-control.js'
import {outerPackSeed,outerPackFor} from '../server/utils/catalog-outer-pack.mjs'
import {outerPackSize,outerPackUnit,maxEntryQuantity,clampEntryQuantity,requestedBaseUnits,estimateOrderRials} from '../shared/storefront-order-units.mjs'
import {cartSummary} from '../utils/storefront-catalog.js'

test('all approved products display distinct mother pack metadata; only exact verified 20 enabled',()=>{
 const rows=mergeCatalog([],[],[]),catalog=publicCatalog(rows)
 assert.equal(catalog.length,23)
 assert.equal(Object.keys(outerPackSeed).length,20)
 assert.deepEqual(catalog.filter(p=>p.outer_pack_count===null).map(p=>p.id).sort((a,b)=>a-b),[2078895,2078923,2079172])
 for(const p of catalog){assert([null,...Object.values(outerPackSeed)].includes(p.outer_pack_count));assert(['عدد','ست'].includes(p.outer_pack_unit))}
 const set=catalog.find(p=>p.id===2078834)
 assert.equal(set.outer_pack_count,100);assert.equal(set.outer_pack_unit,'ست')
 assert.deepEqual(set.specs.find(s=>s.label==='اجزای هر ست'),{label:'اجزای هر ست',value:'3 عدد'})
 assert.equal(catalog.find(p=>p.id===2078884).outer_pack_count,50)
 assert.equal(catalog.find(p=>p.id===2078915).outer_pack_count,150)
 assert.equal(catalog.find(p=>p.id===2078084).outer_pack_count,1000)
 assert.equal(catalog.find(p=>p.id===2078097).outer_pack_count,200)
 assert.equal(catalog.find(p=>p.id===2078074).outer_pack_count,100)
 assert.equal(catalog.find(p=>p.id===2078929).outer_pack_count,150)
 assert.equal(catalog.find(p=>p.id===2078923).outer_pack_unit,'ست')
 assert(catalog.every(p=>p.price_rial===null&&p.orderable===true))
})
test('authorized profile mother pack override is exact, separate from existing inner pack, and blank clears seed',()=>{
 const product=mergeCatalog([],[],[]).find(p=>p.id===2078895)
 const valid=validateProductProfile({id:product.id,profile:{outer_pack:'۱۲۵',pack:'3 عدد'},price_rial:30000})
 assert.equal(valid.profile.outer_pack,'125')
 const updated=customerProduct({...product,profile:valid.profile,price_rial:valid.price_rial})
 assert.equal(updated.outer_pack_count,125);assert.equal(updated.outer_pack_unit,'ست')
 assert.equal(updated.specs.find(s=>s.label==='اجزای هر ست').value,'3 عدد')
 assert.equal(updated.price_rial,30000)
 for(const bad of ['0','-1','1.5','100 ست','3×50','۱۰۰۰۰۱'])assert.throws(()=>validateProductProfile({id:product.id,profile:{outer_pack:bad},price_rial:null}))
 const known=mergeCatalog([],[],[]).find(p=>p.id===2078834)
 assert.equal(outerPackFor({...known,profile:{outer_pack:'',pack:'3 عدد'}}).count,null)
 const [restored]=attachProfiles([known],[{product_id:known.id,payload:JSON.stringify({outer_pack:'80',pack:'3 عدد'})}])
 assert.equal(customerProduct(restored).outer_pack_count,80)
 assert.equal(outerPackFor({...known,profile:{outer_pack:'bad'}}).count,null)
})
test('pack entry converts to canonical base units and exact totals, without partial packs or inferred stock',()=>{
 assert.equal(maxEntryQuantity('pack',100,0),10)
 assert.equal(maxEntryQuantity('pack',100,50),9)
 assert.equal(requestedBaseUnits('pack',2,100,50),200)
 assert.equal(requestedBaseUnits('pack',10,100,50),null)
 assert.equal(requestedBaseUnits('pack',1,null,0),null)
 assert.equal(maxEntryQuantity('pack',1000,1),0)
 assert.equal(requestedBaseUnits('single',20,null,50),20)
 assert.equal(requestedBaseUnits('single',1000,null,1),null)
 assert.equal(requestedBaseUnits('pack',1.5,50,0),null)
 assert.equal(clampEntryQuantity(20,9),9)
 assert.equal(estimateOrderRials(1250,200),250000n)
 assert.equal(estimateOrderRials(null,200),null)
 assert.equal(outerPackSize({outer_pack_count:100}),100);assert.equal(outerPackSize({outer_pack_count:'100'}),null)
 assert.equal(outerPackUnit({name:'ست بیمار'}),'ست')
})
test('real storefront add-detail handler stores only base quantity and cart total stays unchanged',()=>{
 const source=readFileSync(new URL('../components/Storefront.vue',import.meta.url),'utf8'),{descriptor,errors}=parse(source)
 assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'Storefront.vue',id:'outer-pack'}).errors,[])
 const detail=source.slice(source.indexOf('function addDetail()'),source.indexOf('const origin=',source.indexOf('function addDetail()')))
 const ref=value=>({value}),product={id:2078834,name:'ست گان کلاه شلوار بیمار',price_rial:1250,orderable:true,outer_pack_count:100,outer_pack_unit:'ست'}
 const cart=ref([{...product,quantity:50}]),qty=ref(2),mode=ref('pack'),message=ref(''),max=ref(9)
 let notified=0
 const add=Function('detailProduct','cart','detailOrderMode','detailQty','detailPackSize','detailPackUnit','detailMaxQty','message','requestedBaseUnits','clampEntryQuantity','notifyCart','packNumber',detail+';return addDetail')(ref(product),cart,mode,qty,ref(100),ref('ست'),max,message,requestedBaseUnits,clampEntryQuantity,()=>notified++,String)
 add();assert.equal(cart.value[0].quantity,250);assert.equal(notified,1)
 assert.equal(cartSummary(cart.value,[product]).total,'312500')
 qty.value=8;add();assert.equal(cart.value[0].quantity,250);assert.equal(notified,1)
 mode.value='single';qty.value=1;add();assert.equal(cart.value[0].quantity,251)
 assert.match(source,/items=cart.value.map\(p=>\(\{product_id:p.id,quantity:p.quantity\}\)\)/)
 assert.match(source,/class="product-order-mode"/);assert.match(source,/class="product-quantity"/);assert.match(source,/:disabled="detailMaxPacks<1"/)
 assert.match(source,/تعداد در بسته مادر/);assert.match(source,/موجودی قابل فروش هنگام بررسی درخواست تأیید می‌شود/)
})
