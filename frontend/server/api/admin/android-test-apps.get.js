import {currentImedAdmin} from '../../utils/imed-integration'
import {getDB} from '../../utils/db'

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  if (!(await currentImedAdmin(event))) {
    throw createError({statusCode:403,statusMessage:'Forbidden'})
  }
  const archive = await getDB(event)
    .prepare('SELECT payload_b64 FROM meditoos_private_downloads WHERE name=?')
    .bind('android-test-archive').first()
  if (!archive?.payload_b64) {
    throw createError({statusCode:404,statusMessage:'Archive unavailable'})
  }
  const bytes = Uint8Array.from(atob(archive.payload_b64), char => char.charCodeAt(0))
  return new Response(bytes, {headers:{
    'Content-Type':'application/zip',
    'Content-Disposition':'attachment; filename="Meditoos-Saba-Android-Test-Apps.zip"',
    'Cache-Control':'private, no-store',
    'X-Robots-Tag':'noindex, nofollow',
    'X-Content-Type-Options':'nosniff'
  }})
})
