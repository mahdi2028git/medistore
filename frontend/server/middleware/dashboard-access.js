// Protect the dashboard document on direct requests; its APIs enforce their own authorization.
export default defineEventHandler(async event => {
  const path = getRequestURL(event).pathname.replace(/\/$/,'')
  if (path !== '/dashboard' && path !== '/admin') return
  if (!['GET','HEAD'].includes(event.method)) return
  setHeader(event,'Cache-Control','private, no-store')
  const user = await currentUser(event)
  if (!user || user.role !== 'admin') return sendRedirect(event,'/',302)
  if (path === '/admin') return sendRedirect(event,'/dashboard',302)
})
