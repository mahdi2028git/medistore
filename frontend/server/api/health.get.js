export default defineEventHandler(async event => {
 setHeader(event,'Cache-Control','no-store')
 try {
  const db = getDB(event)
  const result = await db.prepare("SELECT COUNT(*) AS n FROM users").first()
  return {ok:true,database:'connected',schema:typeof result?.n==='number'?'ready':'unknown'}
 } catch(error) {
  console.error('D1 health check failed',error)
  setResponseStatus(event,503)
  return {ok:false,database:'unavailable',reason:error.statusCode===503?'binding_missing':'query_failed'}
 }
})
