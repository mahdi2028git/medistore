import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {headerProductSuggestions,storefrontSearchResults,rerankStorefrontMatches} from '../utils/storefront-header-search.mjs'
const p=[
 {id:2078834,name:'ست گان کلاه شلوار بیمار',gtin:'62600000000001',irc_code:'6430990262525945',group:'گان',price_rial:15000,specs:[{label:'رنگ',value:'آبی نفتی'},{label:'مدل',value:'120'},{label:'گرماژ',value:'38'}]},
 {id:2078097,name:'شان 60 × 60',group:'شان',price_rial:5000,specs:[{label:'رنگ',value:'آبی'},{label:'گرماژ',value:'38'}]},
 {id:2078103,name:'شان 80 × 80',group:'شان',price_rial:9000,specs:[{label:'رنگ',value:'سفید'},{label:'گرماژ',value:'25'}]},
 {id:9090901,name:'شلوار بیمار MRI',code:'2050010',group:'شلوار',price_rial:12000,specs:[{label:'مدل',value:'MRI'},{label:'گرماژ',value:'25'}]},
 {id:9090902,name:'شلوار بیمار MRI',code:'2050003',group:'شلوار',price_rial:null,specs:[{label:'مدل',value:'MRI'},{label:'گرماژ',value:'38'}]}
]
const keys=rows=>rows.map(r=>r.key)
test('dropdown is exactly first eight of the same public full ranking for IDs, GTIN/IRC, Persian names, typo, size and info',()=>{
 for(const query of ['۲۰۷۸۸۳۴','62600000000001','6430990262525945','۲۰۵۰۰۱۰','شان ۶۰×۶۰ ۳۸','شلوار بیما ۲۵','شلوار ام آر آی ۲۵','کیف IVF','لباس زنانه M','گان','نام ناموجود']){
  const all=storefrontSearchResults(p,query)
  assert.deepEqual(headerProductSuggestions(p,query),all.slice(0,8),query)
 }
 assert.deepEqual(keys(storefrontSearchResults(p,'۲۰۷۸۸۳۴')),['product-2078834'])
 assert.deepEqual(keys(storefrontSearchResults(p,'62600000000001')),['product-2078834'])
 assert.deepEqual(keys(storefrontSearchResults(p,'6430990262525945')),['product-2078834'])
 assert.deepEqual(keys(storefrontSearchResults(p,'۲۰۵۰۰۱۰')),['product-9090901'])
 assert.deepEqual(keys(storefrontSearchResults(p,'۲۰۵۰۰۱۰ ۳۸ گرم')),[])
 assert.deepEqual(keys(storefrontSearchResults(p,'شان ۶۰×۶۰ ۲۵')),[])
 assert.deepEqual(keys(storefrontSearchResults(p,'شان ۶۰×۶۰ ۳۸')),['product-2078097'])
 assert.ok(keys(storefrontSearchResults(p,'شلوار بیما ۲۵')).includes('product-9090901'))
 assert.ok(!keys(storefrontSearchResults(p,'شلوار ام آر آی ۲۵')).includes('product-9090902'))
 assert.ok(storefrontSearchResults(p,'کیف IVF').some(r=>r.href==='/production-catalog?model=ivf-patient-bag'&&r.information))
 assert.equal(headerProductSuggestions(p,'').length,0)
})
test('variant rows cannot combine incompatible colors/model/dimensions; info remains separate and unique',()=>{
 const both=storefrontSearchResults(p,'ست گان کلاه شلوار صورتی 2XI')
 assert.ok(!both.some(r=>r.key==='info-patient-set-other-variants'))
 const pink=storefrontSearchResults(p,'ست گان کلاه شلوار صورتی')
 assert.ok(pink.some(r=>r.key==='info-patient-set-other-variants'))
 assert.equal(new Set(pink.map(r=>r.key)).size,pink.length)
 assert.ok(pink.filter(r=>r.information).every(r=>r.product.informationalOnly&&r.href.startsWith('/production-catalog?model=')))
 assert.equal(storefrontSearchResults(p,'لباس زنانه 3XL').length,0)
 assert.equal(storefrontSearchResults(p,'شان 150 999').length,0)
})
test('dropdown and full share all commercial filters and sort, info never treated as priced or a favorite',()=>{
 for(const options of [{group:'شان'},{filters:{رنگ:'آبی'}},{pricedOnly:true},{onlyFavorites:true,favorites:[2078834]},{sort:'name'},{sort:'price-desc'}]){
  assert.deepEqual(headerProductSuggestions(p,'گان',options),storefrontSearchResults(p,'گان',options).slice(0,8))
 }
 assert.ok(storefrontSearchResults(p,'گان',{pricedOnly:true}).every(r=>!r.information&&r.product.price_rial!==null))
 assert.ok(storefrontSearchResults(p,'گان',{onlyFavorites:true,favorites:[2078834]}).every(r=>r.key==='product-2078834'))
 assert.equal(storefrontSearchResults(p,'کیف IVF',{filters:{رنگ:'آبی'}}).length,0)
 const sorted=storefrontSearchResults(p,'شلوار',{sort:'price-desc'})
 assert.equal(sorted[0].product.price_rial,15000)
})
test('semantic opt-in only reranks existing commerce matches, preserves informational slots, never injects unrelated IDs',()=>{
 const rows=storefrontSearchResults(p,'شلوار')
 const infoIndex=rows.map((r,i)=>r.information?i:null).filter(i=>i!==null)
 const ranked=rerankStorefrontMatches(rows,[9090902,999999999,2078834,9090902])
 assert.deepEqual(new Set(keys(ranked)),new Set(keys(rows)))
 for(const i of infoIndex)assert.equal(ranked[i],rows[i])
 assert.equal(ranked.filter(r=>!r.information)[0].product.id,9090902)
 assert.deepEqual(rerankStorefrontMatches(rows,[]),rows)
})
test('actual storefront shares home query ref, current matched ranking, direct link query and scoped no-duplicate cards',()=>{
 const src=readFileSync(new URL('../components/Storefront.vue',import.meta.url),'utf8')
 const {descriptor,errors}=parse(src);assert.deepEqual(errors,[])
 assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'Storefront.vue',id:'unified-search'}).errors,[])
 assert.match(src,/const headerQuery=view==='home'\?query:ref\(''\)/)
 assert.match(src,/const query=ref\(view==='home'&&typeof route.query.q==='string'\?route.query.q.slice\(0,120\)/)
 assert.match(src,/view==='home'\?matched.value.slice\(0,8\):headerProductSuggestions/)
 assert.match(src,/const lexicalMatched=computed\(\(\)=>storefrontSearchResults/)
 assert.match(src,/function searchSite\(\)\{closeSearch\(\);const q=headerQuery.value.trim\(\).slice\(0,120\);if\(view==='home'\)\{query.value=q;go\('catalog'\)\}/)
 assert.match(src,/v-model="headerQuery" type="search"/);assert.match(src,/v-model="query" type="search"/)
 assert.match(src,/v-if="p.informationalOnly"/)
 assert.match(src,/AdditionalProductionCatalog v-if="view==='home'&&fullCatalog&&!query.trim\(\)"/)
 assert.match(src,/role="combobox"/);assert.match(src,/role="listbox"/)
})
