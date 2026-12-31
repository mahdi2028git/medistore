import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {displayPhotoCandidates} from '../utils/storefront-product-media.mjs'
test('landing eligibility uses only matched approved photos and valid managed photo URLs',()=>{
 const products=[{id:2078097},{id:2078834},{id:2078033},{id:99,photo_url:'/api/product-photos/99?v='+'a'.repeat(64)},{id:100,photo_url:'/media/products/package.webp'},{id:101,photo_url:'https://example.com/photo.webp'},{id:102,photo_url:'/api/product-photos/99?v='+'a'.repeat(64)}]
 assert.deepEqual(products.filter(p=>displayPhotoCandidates(p).length).map(p=>p.id),[2078097,2078834,99])
 assert.equal(products.length,7)
})
test('landing prioritizes actual photos while explicit catalog and search retain all items',()=>{
 const src=readFileSync(new URL('../components/Storefront.vue',import.meta.url),'utf8')
 const {descriptor,errors}=parse(src);assert.deepEqual(errors,[])
 assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'Storefront.vue',id:'home-media'}).errors,[])
 assert.match(src,/homePhotoProducts=computed\(\(\)=>\(products.value\|\|\[\]\).filter\(hasHomePhoto\)\)/)
 assert.match(src,/storefrontSearchResults\(browseCatalog.value,query.value/)
 assert.match(src,/const photoBrowse=computed\(\(\)=>view==='home'&&route.query.catalog!=='all'&&!query.value.trim\(\)\)/)
 assert.match(src,/const browseCatalog=computed\(\(\)=>photoBrowse.value\?homePhotoProducts.value:activeCatalog.value\)/)
 assert.match(src,/:photo-only="photoBrowse" @photo-unavailable="homePhotoFailed"/)
 assert.match(src,/href="\/\?catalog=all#catalog"/)
 assert.doesNotMatch(src,/catalogExpanded|fullCatalog/)
 assert.match(src,/photo-only @photo-unavailable="homePhotoFailed"/)
 assert.match(src,/v-if="view==='home'&&!query.trim\(\)" compact :query="query" :photo-only="photoBrowse"/)
 assert.match(src,/v-if="view==='additional-catalog'"/)
 assert.match(src,/همه محصولات صبا/)
 assert.match(src,/view==='home'&&diagramVisible&&products\?\.length/)
 assert.match(src,/const activeCatalog=computed\(\(\)=>\(products.value\|\|\[\]\)\)/)
})
test('strict product photo never uses a generic sample or diagram on failure',()=>{
 const src=readFileSync(new URL('../components/ProductDiagram.vue',import.meta.url),'utf8')
 const {descriptor,errors}=parse(src);assert.deepEqual(errors,[])
 assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'ProductDiagram.vue',id:'strict-media'}).errors,[])
 assert.match(src,/props.photoOnly&&!photo.value\)emit\('photo-unavailable'/)
 assert.match(src,/v-else-if="!photoOnly&&preferPhoto"/)
 assert.match(src,/v-else-if="!photoOnly&&parts.length"/)
 assert.match(src,/v-else-if="!photoOnly" class="pv-empty"/)
})

test('unified dropdown includes exact codes, genuine variants, and bounded results',async()=>{
 const {headerProductSuggestions}=await import('../utils/storefront-header-search.mjs')
 const p=[{id:2078834,name:'ست گان بیمار',group:'گان',specs:[{label:'مدل',value:'120'}]},{id:2078097,name:'شان 80 × 80',group:'شان'}]
 assert.deepEqual(headerProductSuggestions(p,'۲۰۷۸۸۳۴').map(r=>r.href),['/products/2078834'])
 assert.ok(headerProductSuggestions(p,'کیف IVF').some(r=>r.href==='/production-catalog?model=ivf-patient-bag'&&r.information))
 assert.equal(headerProductSuggestions(p,'شان 999').length,0)
 assert.equal(headerProductSuggestions(p,'').length,0)
 assert.ok(headerProductSuggestions(p,'گان').length<=8)
 const src=readFileSync(new URL('../components/Storefront.vue',import.meta.url),'utf8')
 assert.match(src,/role="combobox" aria-autocomplete="list"/)
 assert.match(src,/role="listbox"/)
 assert.match(src,/aria-activedescendant=/)
 assert.match(src,/searchActive.value>=0&&suggestions.value\[searchActive.value\]/)
 assert.match(src,/event.key==='Escape'/)
 assert.match(src,/setTimeout\(\(\)=>\{suggestionQuery.value=value\},120\)/)
 assert.match(src,/pointerdown',outsideSearch/)
 assert.match(src,/watch\(suggestions,\(\)=>\{searchActive.value=-1\}\)/)
})

test('compact additional catalog filters registered real or explicitly edited photos, and prevents sample fallback',()=>{
 const src=readFileSync(new URL('../components/AdditionalProductionCatalog.vue',import.meta.url),'utf8')
 const label=readFileSync(new URL('../components/CatalogLabelVisual.vue',import.meta.url),'utf8')
 for(const [name,content] of [['AdditionalProductionCatalog.vue',src],['CatalogLabelVisual.vue',label]]){
  const {descriptor,errors}=parse(content);assert.deepEqual(errors,[])
  assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:name,id:'photo-only'}).errors,[])
 }
 assert.match(src,/props.compact&&props.photoOnly\?list.filter\(hasPhoto\):list/)
 assert.match(label,/v-else-if="!photoOnly" class="sample-label"/)
 assert.match(src,/@photo-unavailable="photoUnavailable"/)
})
