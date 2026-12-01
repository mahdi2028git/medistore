export default defineEventHandler(async event => {
 const user = await currentUser(event)
 if (!user) throw createError({statusCode:401,statusMessage:'Authentication required'})
 const db = getDB(event)
 const {results} = await db.prepare('SELECT id,status,created_at FROM orders WHERE user_id=? ORDER BY created_at DESC').bind(user.id).all()
 return results
})
