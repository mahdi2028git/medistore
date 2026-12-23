export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 if(getRequestHeader(event,'origin')!==getRequestURL(event).origin)
  throw createError({statusCode:403,statusMessage:'Invalid origin'})
 const token=getCookie(event,'medisession')
 if(!/^[a-f0-9]{64}$/.test(token||''))throw createError({statusCode:401,statusMessage:'Sign in required'})
 // Authorize and revoke in one statement, scoped to the caller's store account.
 const result=await getDB(event).prepare(`
  DELETE FROM sessions WHERE user_id=(
   SELECT user_id FROM sessions WHERE token=? AND expires_at>datetime('now')
  )
 `).bind(token).run()
 if(!result.meta.changes)throw createError({statusCode:401,statusMessage:'Sign in required'})
 deleteCookie(event,'medisession',{path:'/'})
 return {ok:true}
})
