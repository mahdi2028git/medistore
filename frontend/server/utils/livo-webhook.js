import { createHmac } from 'node:crypto'

export const livoWebhookUrl = 'https://livoai.ir/webhooks/website'

const idPattern = /^[A-Za-z0-9._:-]{1,128}$/

export function prepareLivoStockWebhook({ webhookId, secret, eventId, productId, quantity }) {
  if (typeof webhookId !== 'string' || !idPattern.test(webhookId)) throw new Error('Livo webhook ID is missing or invalid')
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('Livo webhook secret is not configured')
  if (typeof eventId !== 'string' || !idPattern.test(eventId) || typeof productId !== 'string' || !/^[1-9][0-9]{0,14}$/.test(productId)) throw new Error('Invalid event or product ID')
  if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > 1000000000) throw new Error('Invalid stock quantity')
  const body = JSON.stringify({
    event_id: eventId,
    event_type: 'stock.updated',
    data: { id: productId, status: 'publish', manage_stock: true, stock_quantity: quantity },
  })
  const signature = createHmac('sha256', secret).update(body, 'utf8').digest('base64')
  return {
    url: livoWebhookUrl,
    options: {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'X-Livo-Webhook-Id': webhookId,
        'X-Livo-Signature': signature,
      },
      body,
    },
  }
}

export async function sendLivoStockWebhook(env, stockEvent, fetchImpl = fetch) {
  const request = prepareLivoStockWebhook({
    ...stockEvent,
    webhookId: env?.LIVO_WEBHOOK_ID,
    secret: env?.LIVO_WEBHOOK_SECRET,
  })
  const response = await fetchImpl(request.url, { ...request.options, signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error(`Livo webhook rejected: HTTP ${response.status}`)
  return { status: response.status }
}
