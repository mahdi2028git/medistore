import test from 'node:test'
import assert from 'node:assert/strict'
import {previewPhotoCandidates,samplePreviewCandidates,inlinePreviewFor} from '../utils/storefront-inline-thumbnails.mjs'
const paths=['/media/products/2078097-drape.webp','/media/products/2078834-set.webp','/media/products/package.webp']
test('lightweight offline previews retain original order and come from existing static assets',()=>{
 let size=0
 for(const [i,path] of paths.entries()){
  const data=inlinePreviewFor(path)
  assert.match(data,/^data:image\/webp;base64,/)
  const bytes=Buffer.from(data.split(',')[1],'base64')
  assert.equal(bytes.subarray(0,4).toString(),'RIFF')
  assert.equal(bytes.subarray(8,12).toString(),'WEBP')
  assert.ok(bytes.length<12000)
  size+=bytes.length
  const list=i===2?samplePreviewCandidates:compact=>previewPhotoCandidates({id:Number(path.match(/\d{7}/)[0])},compact)
  assert.deepEqual(list(true),[data,path])
  assert.deepEqual(list(false),[path,data])
 }
 assert.ok(size<25000)
})
test('managed and unmapped photos never acquire a fabricated preview',()=>{
 const id=2078834, photo_url='/api/product-photos/'+id+'?v='+'a'.repeat(64)
 assert.equal(previewPhotoCandidates({id,photo_url},true)[0],photo_url)
 assert.deepEqual(previewPhotoCandidates({id:999},true),[])
})
