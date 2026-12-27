// New accounts are created only after a verified SMS or email challenge,
// or an existing authorized identity flow (e.g. Google or administrator).
export default defineEventHandler(event=>{
 setHeader(event,'Cache-Control','private, no-store')
 throw createError({statusCode:403,message:'برای ایجاد حساب جدید، شماره یا ایمیل خود را با کد تأیید کنید.'})
})
