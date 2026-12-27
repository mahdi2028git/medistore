import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeProductName,rankProducts} from '../shared/product-name-search.mjs'
import {rankProducts as offlineRank} from '../public/product-name-search.mjs'
import {storefrontSearchResults,headerProductSuggestions} from '../utils/storefront-header-search.mjs'
import {publicAdditionalProductBySlug} from '../shared/saba-finished-public-catalog.mjs'
import {searchAdditionalProducts} from '../shared/saba-additional-public-catalog.mjs'
import {readFileSync} from 'node:fs'
const aliases=['MRI','mri','M R I','M.R.I','ام آر آی','ام‌آر‌آی','امآرآی','ام ار ای']
const items=[{code:'3020014',name:'شلوار بیمار (MRI) آبی نفتی 25 گرم'},{code:'4010027',name:'ست گان کلاه شلوار M R I آبی نفتی 25 گرم'},{code:'4010003',name:'ست گان کلاه شلوار (MRI) آبی نفتی 38 گرم'},{code:'3020001',name:'شلوار بیمار آبی نفتی 38 گرم'}]
test('MRI spaced Latin and Persian aliases resolve the same exact scoped report products',()=>{
 for(const q of aliases){
  assert.equal(normalizeProductName(q),'mri')
  const result=rankProducts(items,q).map(x=>x.code).sort()
  assert.deepEqual(result,['3020014','4010003','4010027'])
  assert.deepEqual(offlineRank(items,q).map(x=>x.code).sort(),result)
  assert.deepEqual(rankProducts(items,q+' 25').map(x=>x.code).sort(),['3020014','4010027'])
 }
 assert.equal(rankProducts(items,'MRI 99').length,0)
})
test('real MRI set families are searchable in storefront, component trousers never become standalone sale',()=>{
 const expected=['gown-cap-trousers-mri','gown-trousers-mri']
 for(const q of aliases){
  const found=storefrontSearchResults([],q).map(x=>x.product.slug).sort()
  assert.deepEqual(found,expected)
  assert.deepEqual(headerProductSuggestions([],q).map(x=>x.product.slug).sort(),found)
  assert.ok(searchAdditionalProducts(q).some(x=>x.slug==='gown-trousers-mri'))
 }
 assert.deepEqual(storefrontSearchResults([],'MRI 25').map(x=>x.product.slug).sort(),expected)
 assert.equal(publicAdditionalProductBySlug('patient-trousers'),null)
 for(const slug of expected){const p=publicAdditionalProductBySlug(slug);assert.equal(p.informationalOnly,true);assert.ok(p.variants.some(v=>v.includes('گرماژهای ۲۵ و ۳۸')));assert.equal(p.photos,undefined)}
 const store=readFileSync(new URL('../components/Storefront.vue',import.meta.url),'utf8')
 assert.match(store,/مدل‌های MRI/);assert.match(store,/CatalogLabelVisual :product="p" compact/)
})
