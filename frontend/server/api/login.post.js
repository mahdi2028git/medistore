import {passwordHash,verifyPassword,createSession} from '../utils/db'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 const body=await readBody(event)||{},email=body.email,password=body.password
 if(typeof email!=='string'||!email.trim()||email.length>254||typeof password!=='string'||!password||password.length>128)throw createError({statusCode:400,statusMessage:'اطلاعات نامعتبر'})
 const user=await getDB(event).prepare('SELECT * FROM users WHERE email=?').bind(email.trim().toLowerCase()).first()
 if(!user||!(await verifyPassword(password,user.salt,user.password_hash)))throw createError({statusCode:401,statusMessage:'ایمیل یا رمز اشتباه است'})
 // Upgrade only the exact credential just verified. A reset must always win.
 if(user.role==='customer' && /^[a-f0-9]{64}$/.test(user.password_hash)){
  const salt=crypto.randomUUID()
  const hash=await passwordHash(password,salt)
  const result=await getDB(event).prepare(
   "UPDATE users SET password_hash=?,salt=? WHERE id=? AND email=? AND role='customer' AND password_hash=? AND salt=?"
  ).bind(hash,salt,user.id,user.email,user.password_hash,user.salt).run()
  if(result.meta.changes!==1)throw createError({statusCode:401,statusMessage:'لطفاً دوباره وارد شوید'})
  user.password_hash=hash
  user.salt=salt
 }
 return await createSession(event,user,{hash:user.password_hash,salt:user.salt})
})
