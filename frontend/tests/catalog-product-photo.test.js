import test from 'node:test'
import assert from 'node:assert/strict'
import {encodePhoto,digestPhoto,MAX_PRODUCT_PHOTO_BYTES,photoPath,photoVersion,productPhotoId,readWebpSize,savedPhotoVersions} from '../server/utils/catalog-product-photo.js'
import {managedProductPhoto,storefrontProductRecord} from '../utils/storefront-product-media.mjs'
const original=()=>Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoDAAIAAUAmJaQAA3AA/vz0AAA=','base64')
const version='a'.repeat(64)
test('bounded genuine raster size, digest and round trip',async()=>{
 const raw=original()
 assert.deepEqual(readWebpSize(raw),{width:3,height:2})
 assert.deepEqual(Buffer.from(encodePhoto(raw),'base64'),raw)
 assert.match(await digestPhoto(raw),/^[a-f0-9]{64}$/)
 assert.throws(()=>readWebpSize(Buffer.alloc(MAX_PRODUCT_PHOTO_BYTES+1)))
})
test('rejects invalid file, metadata, extra content and oversized dimensions',()=>{
 assert.throws(()=>readWebpSize(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')))
 assert.throws(()=>readWebpSize(original().subarray(0,-2)))
 const metadata=original();metadata.write('EXIF',12);assert.throws(()=>readWebpSize(metadata))
 const appended=Buffer.concat([original(),Buffer.alloc(10)]);appended.writeUInt32LE(appended.length-8,4);assert.throws(()=>readWebpSize(appended))
 const huge=original();huge.writeUInt16LE(1201,26);assert.throws(()=>readWebpSize(huge))
})
test('only same-origin exact-model versioned paths become product pictures',()=>{
 assert.equal(productPhotoId('00042'),null)
 assert.equal(photoPath(42,'invalid'),null)
 assert.equal(managedProductPhoto({id:42,photo_url:photoPath(41,version)}),null)
 assert.equal(managedProductPhoto({id:42,photo_url:'https://example.test/a.webp'}),null)
 assert.equal(managedProductPhoto({id:42,photo_url:photoPath(42,version)}),photoPath(42,version))
 assert.deepEqual(storefrontProductRecord({id:42,name:'آزمایش',photo_url:photoPath(42,version)}).image,['https://meditoos.ir'+photoPath(42,version)])
})
test('metadata lookup reads no photo bytes and unavailable storage fails closed',async()=>{
 const metadata=await savedPhotoVersions({prepare(q){assert.match(q,/SELECT product_id,version/);assert.match(q,/enabled=1/);return {all:async()=>({results:[{product_id:1,version},{product_id:2,version:'invalid'}]})}}})
 assert.deepEqual([...metadata],[[1,version]])
 assert.equal((await savedPhotoVersions({prepare(){throw Error('missing schema')}})).size,0)
})

import {readFile} from 'node:fs/promises'
const routeSource=path=>readFile(new URL('../server/api/'+path,import.meta.url),'utf8')

test('administrator is checked before any write or photo bytes are read',async()=>{
 const source=await routeSource('admin/product-photo/[id].put.js')
 let bodyRead=false
 const handler=compileRoute(source,{
  requireCatalogAdmin:(_,write)=> {assert.equal(write,true);throw {statusCode:403}},
  readRawBody:()=>{bodyRead=true}
 })
 await assert.rejects(handler({}),{statusCode:403})
 assert.equal(bodyRead,false)
})
test('unpublished models never serve bytes, while published models serve WebP',async()=>{
 const source=await routeSource('product-photos/[id].get.js')
 let visible=false
 const handler=compileRoute(source,{productPhotoId,photoVersion,setHeader:()=>{},getRouterParam:()=>42,getQuery:()=>({v:version}),
  getDB:()=>({prepare:()=>({bind:()=>({first:async()=>({bytes_b64:encodePhoto(original())})})})}),
  readCatalog:()=>visible?[{id:42}]:[],publicCatalog:x=>x
 })
 await assert.rejects(handler({}),{statusCode:404})
 visible=true
 const response=await handler({})
 assert.equal(response.headers.get('Content-Type'),'image/webp')
 assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff')
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),original())
})
function compileRoute(source,deps){
 const body=source.replace(/^import .*$/gm,'').replace('export default','return')
 return Function('defineEventHandler','createError',...Object.keys(deps),body)(f=>f,({message,...rest})=>Object.assign(new Error(message),rest),...Object.values(deps))
}

test('real admin PUT and DELETE handlers replace only one exact model in an isolated database',async()=>{
 const putSource=await routeSource('admin/product-photo/[id].put.js'),deleteSource=await routeSource('admin/product-photo/[id].delete.js')
 const rows=new Map(),id=2078107,otherId=2078084
 rows.set(otherId,{enabled:1,version:'other'})
 let raw=original(), authorized=true
 const db={prepare(sql){return {bind(...args){return {run:async()=>{
  if(sql.startsWith('INSERT')){const [key,version,bytes,width,height]=args;rows.set(key,{enabled:1,version,bytes,width,height})}
  else if(sql.startsWith('UPDATE')){rows.get(args[0]).enabled=0}
  else throw Error('unrecognized write')
 }}}}}}
 const deps={requireCatalogAdmin:(_,write)=>{assert.equal(write,true);if(!authorized)throw {statusCode:403}},getRouterParam:()=>String(id),productPhotoId,getDB:()=>db,readCatalog:()=>[{id,kind:'gtin'}],getRequestHeader:(_,key)=>key==='content-type'?'image/webp':String(raw.length),MAX_PRODUCT_PHOTO_BYTES,digestPhoto,encodePhoto,photoPath,readWebpSize,readRawBody:()=>raw}
 const put=compileRoute(putSource,deps),remove=compileRoute(deleteSource,deps)
 const first=await put({})
 assert.equal(first.photo_url,photoPath(id,await digestPhoto(raw)))
 assert.deepEqual(Buffer.from(rows.get(id).bytes,'base64'),raw)
 // A valid 1200px real WebP, with metadata stripped at ingestion.
 raw=await readFile(new URL('../public/media/products/2078107-drape-navy.webp',import.meta.url))
 const replacement=await put({})
 assert.notEqual(replacement.photo_url,first.photo_url)
 assert.deepEqual(Buffer.from(rows.get(id).bytes,'base64'),raw)
 assert.equal(rows.get(id).width,1200)
 assert.deepEqual(rows.get(otherId),{enabled:1,version:'other'})
 authorized=false;await assert.rejects(remove({}),{statusCode:403});assert.equal(rows.get(id).enabled,1)
 authorized=true;assert.deepEqual(await remove({}),{ok:true});assert.equal(rows.get(id).enabled,0)
 assert.equal(rows.get(otherId).enabled,1)
})
