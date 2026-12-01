export function getDB(event) {
  const db = event.context.cloudflare?.env?.DB
  if (!db) throw createError({statusCode:503,statusMessage:'D1 database binding is unavailable'})
  return db
}
export function publicUser(user){return {id:user.id,name:user.name,email:user.email,role:user.role}}
export async function currentUser(event){
  const token=getCookie(event,'medisession')
  if(!token || !/^[a-f0-9]{64}$/.test(token))return null
  return await getDB(event).prepare("SELECT users.id,users.name,users.email,users.role FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token=? AND sessions.expires_at>datetime('now')").bind(token).first()
}
export async function passwordHash(password,salt){const encoder=new TextEncoder();const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);const bytes=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:210000,hash:'SHA-256'},key,256);return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
export async function createSession(event,user){const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');await getDB(event).prepare("INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,datetime('now','+7 days'))").bind(token,user.id).run();setCookie(event,'medisession',token,{httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:604800});return {user:publicUser(user)}}
