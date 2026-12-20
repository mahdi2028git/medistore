import {productParts} from './utils/product-diagrams.js'
import {approvedProductPhoto} from './utils/storefront-product-media.mjs'
import {execFileSync} from 'node:child_process'
const base='https://meditoos.ir'
const rows=await (await fetch(base+'/api/products')).json()
const files=execFileSync('git',['ls-files','public/media'],{encoding:'utf8'}).trim().split('\n')
console.log('PROBE files',files.length,files.slice(0,30).join(' '))
const missing=rows.filter(x=>!productParts(x).length&&!approvedProductPhoto(x.id))
console.log('PROBE products',rows.length,rows.filter(x=>approvedProductPhoto(x.id)).length,rows.filter(x=>productParts(x).length).length,missing.length, Object.keys(rows[0]))
for(const row of missing.slice(0,50))console.log('ITEM',row.id,row.name)
const home=await (await fetch(base)).text()
console.log('PROBE home',home.match(/class="pv pv-mini"/g)?.length,home.match(/class="pv-empty"/g)?.length)
for(const id of [rows[0].id,2078033,missing[0]?.id].filter(Boolean)){
 const r=await fetch(base+'/products/'+id),s=await r.text()
 console.log('PROBE detail',id,r.status,s.includes('نمای شماتیک اجزای محصول'),s.includes('class="pv-empty"'),s.includes('class="catalog-product-photo"'))
}
for(const f of files.filter(x=>x.includes('garment-gallery')||x.includes('product-label-reference')).slice(0,12)){
 const r=await fetch(base+f.slice(6))
 console.log('ASSET',f,r.status,r.headers.get('content-type'))
}