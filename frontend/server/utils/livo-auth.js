import { createHash, timingSafeEqual } from 'node:crypto'

export async function livoAuthorized(event, db) {
  const authorization = getHeader(event, 'authorization')
  const candidates = [
    authorization ? /^Bearer (\S+)$/i.exec(authorization)?.[1] || '' : null,
    getHeader(event, 'x-api-key'),
    getHeader(event, 'x-access-token'),
  ].filter((value) => value !== undefined && value !== null)
  const token = candidates[0]
  if (!/^mdlv_[a-f0-9]{64}$/.test(token || '') || candidates.some((value) => value !== token)) return false
  const record = await db.prepare('SELECT token_sha256 FROM livo_api_credentials WHERE id=1').first()
  if (!/^[a-f0-9]{64}$/.test(record?.token_sha256 || '')) return false
  return timingSafeEqual(createHash('sha256').update(token).digest(), Buffer.from(record.token_sha256, 'hex'))
}

export async function requireLivo(event, db) {
  setHeader(event, 'Cache-Control', 'private, no-store')
  if (!await livoAuthorized(event, db)) {
    setHeader(event, 'WWW-Authenticate', 'Bearer realm="Meditoos Livo"')
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }
}
