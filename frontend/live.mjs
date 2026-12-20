import assert from 'node:assert/strict'
import {productParts} from './utils/product-diagrams.js'
import {approvedProductPhoto} from './utils/storefront-product-media.mjs'
const site='https://meditoos.ir'
const rows=await (await fetch(site+'/api/products')).json()
const page=await (await fetch(site+'/')).text()
const cards=page.match(/class="goods-card"/g)||[]
assert(cards.length>0)
assert.equal(page.match(/class="diagram-caption"/g)?.length,cards.length)
let photo=0,diagram=0,none=0
for(const row of rows){
 const r=await fetch(site+'/products/'+row.id)
 assert.equal(r.status,200)
 const html=await r.text()
 if(approvedProductPhoto(row.id)){assert(html.includes(approvedProductPhoto(row.id)));photo++}
 else if(productParts(row).length){assert(html.includes('تصویر شماتیک اجزای محصول'));diagram++}
 else{assert(html.includes('pv-empty'));none++}
 console.log('PROBE',row.id,r.status)
}
console.log('PASSED initial cards',cards.length,'all product pages',rows.length,photo,diagram,none)