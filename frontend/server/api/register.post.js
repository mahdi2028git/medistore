export default defineEventHandler(async event => {
 const body = await readBody(event) || {}
 const name = typeof body.name === 'string' ? body.name.trim() : ''
 const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
 const password = body.password
 if (!name || name.length > 100 || email.length > 254 || email.endsWith('@sms.meditoos.invalid') || !/^\S+@\S+\.\S+$/.test(email) || typeof password !== 'string' || password.length < 9 || password.length > 128)
  throw createError({statusCode:400,statusMessage:'Invalid registration details',message:'نام، ایمیل معتبر و رمز ۹ تا ۱۲۸ کاراکتری لازم است'})
 let stage = 'database'
 try {
 const db = getDB(event)
 const salt = crypto.randomUUID()
 stage = 'password_hash'
 const hashed = await passwordHash(password,salt)
 stage = 'insert_user'
 const result = await db.prepare("INSERT INTO users(name,email,password_hash,salt,role) VALUES(?,?,?,?,'customer') ON CONFLICT(email) DO NOTHING").bind(name,email,hashed,salt).run()
 if (result.meta.changes === 0) throw createError({statusCode:409,statusMessage:'Email already registered',message:'این ایمیل قبلاً ثبت شده است'})
 stage = 'read_user'
 const user = await db.prepare('SELECT id,name,email,role FROM users WHERE email=?').bind(email).first()
 setResponseStatus(event,201)
 stage = 'create_session'
 return await createSession(event,user)
 } catch (error) {
 if (error.statusCode === 409) throw error
 console.error('Registration failed at',stage,error)
 throw createError({statusCode:500,statusMessage:'Registration failed',message:'ثبت‌نام موقتاً ممکن نیست. دوباره تلاش کنید.'})
 }
})

