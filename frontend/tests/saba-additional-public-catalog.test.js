import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {originalMeditoosIds,isOriginalMeditoos,additionalProductionProducts,additionalProductBySlug,searchAdditionalProducts} from '../shared/saba-additional-public-catalog.mjs'
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
test('23 original IDs keep real mark and additional sheets are distinct, informational only',()=>{
 assert.equal(originalMeditoosIds.length,23)
 assert.equal(new Set(originalMeditoosIds).size,23)
 assert.equal(isOriginalMeditoos(2078834),true);assert.equal(isOriginalMeditoos('2078033'),true);assert.equal(isOriginalMeditoos(4010003),false);assert.equal(isOriginalMeditoos('gown-cap-trousers-mri'),false)
 assert.equal(additionalProductionProducts.length,16)
 assert.equal(additionalProductionProducts.reduce((n,p)=>n+p.variants.length,0),31)
 assert.equal(new Set(additionalProductionProducts.map(p=>p.slug)).size,16)
 for(const p of additionalProductionProducts){
  assert.equal(p.informationalOnly,true);assert.ok(p.variants.length)
  assert.ok(p.summary.length>0)
  assert.ok(!['id','price_rial','orderable','gtin','irc_code','stock','image','outer_pack_count'].some(k=>Object.hasOwn(p,k)))
  assert.doesNotMatch(JSON.stringify(p),/عرفان|نیایش|نيايش|[134]\d{6}/)
 }
 assert.equal(additionalProductBySlug('unlisted'),null)
})
test('search finds exact model variants, Persian/Arabic digits, and preserves distinguishing dimensions and names',()=>{
 assert.deepEqual(searchAdditionalProducts('شان ١٥٠ پرفوره ۳۰').map(p=>p.slug),['large-fenestrated-drape'])
 assert.equal(searchAdditionalProducts('شان 50').length,0)
 assert.deepEqual(searchAdditionalProducts('لباس زنانه M').map(p=>p.slug),['cloth-women-patient'])
 assert.equal(searchAdditionalProducts('لباس زنانه 3XL').length,0)
 assert.ok(searchAdditionalProducts('ست MRI 25').some(p=>p.slug==='gown-trousers-mri'))
 assert.equal(searchAdditionalProducts('ست MRI 50').length,0)
 assert.deepEqual(searchAdditionalProducts('شلوار 25','پوشاک یکبار مصرف').map(p=>p.slug),['patient-trousers','gown-cap-trousers-mri','gown-trousers-mri'])
 assert.equal(searchAdditionalProducts('کیف','البسه پارچه‌ای').length,0)
})
test('main catalog, search and details link informative route, use existing brand asset; no order actions in new sheets',()=>{
 const page=read('../components/AdditionalProductionCatalog.vue')
 const {descriptor,errors}=parse(page);assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'additional.vue',id:'intro'}).errors,[])
 assert.match(page,/برگه معرفی اولیه/);assert.match(page,/قابل سفارش آنلاین نیست/);assert.match(page,/عکس و کاتالوگ رسمی/)
 assert.doesNotMatch(page,/\/api\/orders|افزودن به سبد|meditoos-icon|®/)
 const store=read('../components/Storefront.vue')
 assert.match(store,/isOriginalMeditoos\(p.id\)/);assert.match(store,/isOriginalMeditoos\(detailProduct.id\)/);assert.match(store,/src="\/meditoos-icon.png"/)
 assert.match(store,/AdditionalProductionCatalog v-if="view==='home'&&!query.trim\(\)" compact :query="query"/)
 assert.match(store,/headerProductSuggestions/);assert.match(read('../utils/storefront-header-search.mjs'),/production-catalog\?model=/)
 const route=read('../pages/production-catalog.vue');assert.match(route,/Storefront view="additional-catalog"/)
})

test('approved informational variant photo is scoped to the exact XXL blue checkered sheet',()=>{
 const p=additionalProductBySlug('cloth-men-patient')
 assert.deepEqual(p.photos,[{url:'/media/products/cloth-men-patient-blue-checkered-xxl.webp',caption:'لباس مردانه چهارخانه آبی، سایز XXL'}])
 assert.deepEqual(additionalProductionProducts.filter(x=>x.photos?.some(photo=>!photo.edited)).map(x=>x.slug),['cloth-men-patient'])
 const bag=additionalProductBySlug('leather-style-patient-bag')
 assert.deepEqual(bag.photos,[{url:'/media/products/patient-bag-beige-edited.webp',caption:'نمونه رنگ نسکافه‌ای؛ نمای بیرون و داخل کیف',edited:true}])
 const editedBytes=readFileSync(new URL('../public'+bag.photos[0].url,import.meta.url))
 assert.equal(editedBytes.subarray(0,4).toString(),'RIFF');assert.equal(editedBytes.subarray(8,12).toString(),'WEBP')
 assert.ok(p.variants.includes('اندازه XXL'))
 const bytes=readFileSync(new URL('../public'+p.photos[0].url,import.meta.url))
 assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP')
 const component=read('../components/AdditionalProductionCatalog.vue');assert.match(component,/selected\.photos\?\.length/);assert.match(component,/عکس نمونه بسته‌بندی همین گونه/)
})
