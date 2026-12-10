// Admin-only launcher. IMED keeps its independent authentication.
export default defineEventHandler(async event => {
  const user = await currentUser(event)
  if (!user || user.role !== 'admin') {
    throw createError({statusCode:403,statusMessage:'دسترسی مدیر لازم است'})
  }
  setHeader(event,'Cache-Control','private, no-store')
  return sendRedirect(event,'https://imed-manager-site.mahdigithub28.workers.dev/',302)
})
