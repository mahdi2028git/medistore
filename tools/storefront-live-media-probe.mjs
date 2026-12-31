import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const wrongBrand=/مد[یيى][\s\u200c\u200d-]*طوس/
// Pull requests probe the previous deployed site; validate the new source instead.
for(const path of ['frontend/components/Storefront.vue','frontend/nuxt.config.js','frontend/pages/downloads.vue','frontend/pages/stamp.vue','frontend/components/CatalogLabelVisual.vue','android/meditoos/app/src/main/AndroidManifest.xml','index.html','admin.html']){
 const source=readFileSync(new URL('../'+path,import.meta.url),'utf8');assert.match(source,/مدیتوس/,path);assert.doesNotMatch(source,wrongBrand,path)
}
const base='https://meditoos.ir'
const pages=['/','/?fresh=1','/login','/api/products','/media/products/2078097-drape.webp','/media/products/2078834-set.webp','/media/products/package.webp']
for(const path of pages){
 const start=performance.now()
 const res=await fetch(base+path,{signal:AbortSignal.timeout(15000),redirect:'manual'})
 const headersMs=Math.round(performance.now()-start)
 const bytes=Buffer.from(await res.arrayBuffer())
 const endMs=Math.round(performance.now()-start)
 const type=res.headers.get('content-type')||''
 console.log(JSON.stringify({path,status:res.status,headersMs,totalMs:endMs,bytes:bytes.length,type,cache:res.headers.get('cf-cache-status'),cacheControl:res.headers.get('cache-control'),age:res.headers.get('age'),etag:res.headers.get('etag')}))
 assert.equal(res.status,200,path)
 if(path.endsWith('.webp')){
  assert.match(type,/image\/webp/i,path)
  assert.equal(bytes.subarray(0,4).toString(),'RIFF',path)
  assert.equal(bytes.subarray(8,12).toString(),'WEBP',path)
 }else if(path==='/api/products'){
  const rows=JSON.parse(bytes.toString())
  assert.ok(Array.isArray(rows)&&rows.length>0,path)
 }else {
  assert.match(type,/text\/html/i,path)
  if(path==='/'||path==='/?fresh=1'){
   const html=bytes.toString()
   assert.match(html,/مدیتوس/,path+' visible SSR shop');if(process.env.GITHUB_EVENT_NAME!=='pull_request')assert.doesNotMatch(html,wrongBrand,path+' canonical brand spelling')
   const assets=[...new Set([...html.matchAll(/(?:src|href)="(\/_nuxt\/[^"?#]+\.(?:js|css))(?:[?#][^"]*)?"/g)].map(m=>m[1]))]
   assert.ok(assets.some(p=>p.endsWith('.js')),path+' missing hydration bundle')
   await Promise.all(assets.slice(0,12).map(async asset=>{
    const a=await fetch(base+asset,{redirect:'manual',signal:AbortSignal.timeout(15000)})
    const ct=a.headers.get('content-type')||''
    assert.equal(a.status,200,asset)
    assert.match(ct,asset.endsWith('.js')?/javascript/i:/text\/css/i,asset)
    assert.ok((await a.arrayBuffer()).byteLength>0,asset+' empty')
   }))
   console.log(JSON.stringify({path,hydrationAssetsChecked:Math.min(assets.length,12)}))
  }
 }
}
