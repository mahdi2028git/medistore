import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {displayPhotoCandidates,approvedProductPhoto,storefrontProductRecord} from '../utils/storefront-product-media.mjs'
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const storefront=read('../components/Storefront.vue')
const diagram=read('../components/ProductDiagram.vue')
test('account and login screens do not fetch catalog during SSR; home/product/cart remain ready',async()=>{
 const block=storefront.slice(storefront.indexOf('const deferCatalog='),storefront.indexOf('const cart = ref'))
 for(const view of ['login','account','orders','home','product','cart']){
  const calls=[]
  const useFetch=async(_url,options)=>{calls.push(options);return {data:{value:[]},error:{},status:{value:'idle'},execute:()=>calls.push('execute')}}
  const headerQuery={value:''}
  const run=Object.getPrototypeOf(async function(){}).constructor('view','useFetch','headerQuery','computed',block+';return loadSearchCatalog')
  // use async wrapper so the source's actual await executes unchanged
  const search=await run(view,useFetch,headerQuery,fn=>({get value(){return fn()}}))
   {
   const deferred=['login','account','orders'].includes(view)
   assert.equal(calls[0].server,!deferred)
   assert.equal(calls[0].immediate,!deferred)
   assert.equal(calls[0].lazy,deferred)
   search();assert.equal(calls.length,1)
   headerQuery.value='گان';search();assert.equal(calls.length,deferred?2:1)
  }
 }
})
test('approved photos are used consistently on ordinary product cards',()=>{
 assert.match(storefront,/<ProductDiagram :product="p" compact prefer-photo :photo-only="!fullCatalog"/)
 assert.match(storefront,/<ProductDiagram :product="p" compact prefer-photo photo-only @photo-unavailable/)
 assert.match(storefront,/<ProductDiagram v-if="!r.information&&displayPhotoCandidates\(r.product\).length" :product="r.product" compact prefer-photo photo-only/)
 assert.match(storefront,/<ProductDiagram :product="p" compact prefer-photo\/>/)
 assert.match(storefront,/<ProductDiagram v-if="diagramProduct" :product="diagramProduct"\/>/)
})
test('managed photo failure can fall back to approved original; unknown photos remain unknown',()=>{
 const id=2078834, photo_url='/api/product-photos/'+id+'?v='+'a'.repeat(64)
 assert.deepEqual(displayPhotoCandidates({id,photo_url}),[photo_url,'/media/products/2078834-set.webp'])
 assert.deepEqual(displayPhotoCandidates({id,photo_url:'https://attacker.invalid/photo.webp'}),['/media/products/2078834-set.webp'])
 assert.deepEqual(displayPhotoCandidates({id:9999}),[])
 assert.equal(approvedProductPhoto(id),'https://meditoos.ir/media/products/2078834-set.webp')
 assert.deepEqual(storefrontProductRecord({id,name:'گان'}).image,['https://meditoos.ir/media/products/2078834-set.webp'])
 assert.match(diagram,/photoUrls.value.find\(url=>!failed.value.includes\(url\)\)/)
 assert.match(diagram,/بارگذاری دوباره عکس/)
})
