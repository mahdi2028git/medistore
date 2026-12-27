import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate,compileStyle} from 'vue/compiler-sfc'
import {additionalProductionProducts} from '../shared/saba-additional-public-catalog.mjs'
import {publicAdditionalProductionProducts,publicAdditionalProductBySlug} from '../shared/saba-finished-public-catalog.mjs'
import {storefrontSearchResults} from '../utils/storefront-header-search.mjs'
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
test('sample product label is native responsive markup with model title, no fabricated identification',()=>{
 const source=read('../components/CatalogLabelVisual.vue')
 const {descriptor,errors}=parse(source)
 assert.deepEqual(errors,[])
 assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'CatalogLabelVisual.vue',id:'catalog-label'}).errors,[])
 assert.deepEqual(compileStyle({source:descriptor.styles[0].content,filename:'CatalogLabelVisual.vue',id:'catalog-label',scoped:true}).errors,[])
 assert.match(source,/تصویر نمونه/)
 assert.match(source,/عکس واقعی موجود نیست/)
 assert.match(source,/\{\{product.name\}\}/)
 assert.match(source,/isOriginalMeditoos\(props.product.id\)/)
 assert.doesNotMatch(source,/GTIN|IRC|سری ساخت|تاریخ تولید|package\.webp|paper\.webp/)
 assert.match(source,/infoPhoto\.caption/)
 assert.match(source,/@error="photoFailed"/)
})
test('all additional manufactured product sheets accessible without raising orderability',()=>{
 const component=read('../components/AdditionalProductionCatalog.vue')
 const store=read('../components/Storefront.vue')
 assert.match(component,/const visible=computed\(\(\)=>props.compact&&!props.query.trim\(\)\?\[\.\.\.results.value\]\.sort/)
 assert.match(component,/CatalogLabelVisual :product="p" compact/)
 assert.match(component,/CatalogLabelVisual v-else :product="selected"/)
 assert.doesNotMatch(component,/results.value.slice/)
 assert.match(store,/informational-search-card/)
 assert.match(store,/CatalogLabelVisual :product="p" compact/)
 assert.ok(additionalProductionProducts.every(p=>p.informationalOnly&&!Object.hasOwn(p,'orderable')))
})

test('only verified finished families appear in public catalog, search or direct detail',()=>{
 assert.equal(publicAdditionalProductBySlug('patient-trousers'),null)
 assert.equal(publicAdditionalProductionProducts.length,15)
 assert.ok(additionalProductionProducts.some(p=>p.slug==='patient-trousers'))
 assert.ok(!storefrontSearchResults([],'شلوار بیمار').some(r=>r.product.slug==='patient-trousers'))
 assert.ok(publicAdditionalProductionProducts.every(p=>!/(?:برش|ضایعات|مواد مصرفی|اسپان خام|اجزای پوشاک)/.test(p.name)))
 assert.ok(storefrontSearchResults([],'کیف IVF').some(r=>r.product.slug==='ivf-patient-bag'))
})

test('detail retry depends only on current approved photo failures, not removed sample-image state',()=>{
 const diagram=read('../components/ProductDiagram.vue')
 const {descriptor,errors}=parse(diagram)
 assert.deepEqual(errors,[])
 assert.doesNotMatch(descriptor.template.content,/\bsampleFailed\b|\bsamplePhoto\b/)
 assert.match(descriptor.template.content,/!photoOnly && !compact && !photo && failed.length/)
 assert.match(descriptor.scriptSetup.content,/const failed=ref\(\[\]\)/)
})
