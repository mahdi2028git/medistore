import assert from 'node:assert/strict'
const base='https://meditoos.ir'
const pages=['/','/?fresh=1','/login','/api/products','/media/products/2078097-drape.webp','/media/products/2078834-set.webp','/media/products/package.webp']
for(const path of pages){
 const start=performance.now()
 const res=await fetch(base+path,{signal:AbortSignal.timeout(15000),redirect:'manual'})
 const headersMs=Math.round(performance.now()-start)
 const bytes=Buffer.from(await res.arrayBuffer())
 const endMs=Math.round(performance.now()-start)
 const type=res.headers.get('content-type')||''
 console.log(JSON.stringify({path,status:res.status,headersMs,totalMs:endMs,bytes:bytes.length,type,cache:res.headers.get('cf-cache-status')}))
 assert.equal(res.status,200,path)
 if(path.endsWith('.webp')){
  assert.match(type,/image\/webp/i,path)
  assert.equal(bytes.subarray(0,4).toString(),'RIFF',path)
  assert.equal(bytes.subarray(8,12).toString(),'WEBP',path)
 }else if(path==='/api/products'){
  const rows=JSON.parse(bytes.toString())
  assert.ok(Array.isArray(rows)&&rows.length>0,path)
 }else assert.match(type,/text\/html/i,path)
}
