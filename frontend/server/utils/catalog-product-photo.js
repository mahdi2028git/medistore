export const MAX_PRODUCT_PHOTO_BYTES=240*1024
export const MAX_PRODUCT_PHOTO_SIDE=1200
export function productPhotoId(value){
 const raw=String(value??'')
 if(!/^[1-9][0-9]{0,14}$/.test(raw))return null
 const id=Number(raw)
 return Number.isSafeInteger(id)?id:null
}
export function photoVersion(value){return typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)?value:null}
export function photoPath(id,version){
 return productPhotoId(id)&&photoVersion(version)?'/api/product-photos/'+id+'?v='+version:null
}
export function readWebpSize(raw){
 if(!raw?.byteLength||raw.byteLength>MAX_PRODUCT_PHOTO_BYTES)throw Error('size')
 const b=new Uint8Array(raw.buffer??raw,raw.byteOffset??0,raw.byteLength)
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength)
 const u32=n=>d.getUint32(n,true)
 const tag=n=>String.fromCharCode(...b.subarray(n,n+4))
 if(b.length<28||tag(0)!=='RIFF'||u32(4)!==b.length-8||tag(8)!=='WEBP')throw Error('format')
 let dimensions,canvas,alpha=false,offset=12
 while(offset<b.length){
  if(offset+8>b.length||dimensions)throw Error('chunk')
  const type=tag(offset),size=u32(offset+4),start=offset+8,end=start+size
  if(end+(size%2)>b.length||(size%2&&b[end]!==0))throw Error('length')
  if(type==='VP8X'){
   if(offset!==12||size!==10||(b[start]&~16)!==0||b[start+1]||b[start+2]||b[start+3])throw Error('extended')
   canvas={width:1+(u32(start+4)&0xffffff),height:1+b[start+7]+256*b[start+8]+65536*b[start+9],alpha:!!(b[start]&16)}
  }else if(type==='ALPH'){
   if(!canvas?.alpha||alpha||size<2)throw Error('alpha')
   alpha=true
  }else if(type==='VP8 '){
   if(size<10||b[start+3]!==0x9d||b[start+4]!==1||b[start+5]!==0x2a||(b[start]&1))throw Error('lossy')
   dimensions={width:d.getUint16(start+6,true)&0x3fff,height:d.getUint16(start+8,true)&0x3fff}
   if(canvas?.alpha!==undefined&&canvas.alpha!==alpha)throw Error('alpha')
  }else if(type==='VP8L'){
   if(size<5||b[start]!==0x2f||alpha)throw Error('lossless')
   const n=u32(start+1)
   if(n>>>29)throw Error('version')
   dimensions={width:1+(n&0x3fff),height:1+((n>>>14)&0x3fff)}
  }else throw Error('unsupported')
  offset=end+(size%2)
 }
 if(!dimensions||!dimensions.width||!dimensions.height||Math.max(dimensions.width,dimensions.height)>MAX_PRODUCT_PHOTO_SIDE||
  (canvas&&(canvas.width!==dimensions.width||canvas.height!==dimensions.height)))throw Error('dimensions')
 return dimensions
}
export async function savedPhotoVersions(db){
 try{
  const {results}=await db.prepare('SELECT product_id,version FROM catalog_product_photos WHERE enabled=1').all()
  return new Map(results.filter(r=>productPhotoId(r.product_id)&&photoVersion(r.version)).map(r=>[r.product_id,r.version]))
 }catch{return new Map()}
}
export function encodePhoto(raw){
 const bytes=new Uint8Array(raw.buffer??raw,raw.byteOffset??0,raw.byteLength)
 let parts=[]
 for(let i=0;i<bytes.length;i+=4096)parts.push(String.fromCharCode(...bytes.subarray(i,i+4096)))
 return btoa(parts.join(''))
}
export async function digestPhoto(raw){
 const hash=await crypto.subtle.digest('SHA-256',raw)
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
