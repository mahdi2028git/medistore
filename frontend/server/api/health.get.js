export default defineEventHandler(async event => {
 setHeader(event,'Cache-Control','no-store')
 try {
  const db = getDB(event)
  const result = await db.prepare("SELECT COUNT(*) AS n FROM users").first()
  return {ok:typeof result?.n==='number'}
 } catch(error) {
  console.error('D1 health check failed',error)
  setResponseStatus(event,503)
  return {ok:false}
 }
})
