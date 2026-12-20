// Local files only. Neither the passphrase nor the report is sent to the server.
const bytes=new TextEncoder()
async function fileKey(password,salt){
 if(password.length<12)throw Error()
 const root=await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},root,
  {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function saveLocal(data,password){
 const salt=crypto.getRandomValues(new Uint8Array(16))
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const body=await crypto.subtle.encrypt({name:'AES-GCM',iv},await fileKey(password,salt),bytes.encode(JSON.stringify(data)))
 return new Blob([salt,iv,body],{type:'application/octet-stream'})
}
export async function openLocal(file,password){
 if(file.size>2000000)throw Error()
 const bytes=new Uint8Array(await file.arrayBuffer())
 const body=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28)},await fileKey(password,bytes.slice(0,16)),bytes.slice(28))
 const data=JSON.parse(new TextDecoder().decode(body))
 if(data.version!==1||!Array.isArray(data.resources)||!Array.isArray(data.jobs)||
  !data.jobs.every(j=>['steps','actual','logs','days','parts'].every(k=>Array.isArray(j[k]))))throw Error()
 return data
}
