import {verifyPassword,createSession} from '../utils/db'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 const body=await readBody(event)||{},email=body.email,password=body.password
 if(typeof email!=='string'||!email.trim()||email.length>254||typeof password!=='string'||!password||password.length>128)throw createError({statusCode:400,statusMessage:'اطلاعات نامعتبر'})
 const user=await getDB(event).prepare('SELECT * FROM users WHERE email=?').bind(email.trim().toLowerCase()).first()
 if(!user||!(await verifyPassword(password,user.salt,user.password_hash)))throw createError({statusCode:401,statusMessage:'ایمیل یا رمز اشتباه است'})
 return await createSession(event,user,{hash:user.password_hash,salt:user.salt})
})
