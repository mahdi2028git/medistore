import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { prepareLivoStockWebhook, sendLivoStockWebhook } from '../server/utils/livo-webhook.js'

const secret = 'test-secret-not-a-production-credential'
const data = { webhookId:'hook-1',secret,eventId:'stock-1',productId:'2078033',quantity:0 }

test('signs the exact UTF-8 bytes sent to the fixed Livo endpoint', async () => {
  const req = prepareLivoStockWebhook(data)
  assert.equal(req.url,'https://livoai.ir/webhooks/website')
  assert.equal(req.options.method,'POST')
  assert.equal(req.options.redirect,'error')
  assert.equal(req.options.headers['X-Livo-Webhook-Id'],'hook-1')
  assert.equal(req.options.headers['X-Livo-Signature'],createHmac('sha256',secret).update(req.options.body).digest('base64'))
  assert.deepEqual(JSON.parse(req.options.body),{event_id:'stock-1',event_type:'stock.updated',data:{id:'2078033',status:'publish',manage_stock:true,stock_quantity:0}})
  assert.ok(!JSON.stringify(req).includes(secret))
})

test('does not send without a webhook ID and surfaces a rejected POST', async () => {
  await assert.rejects(sendLivoStockWebhook({LIVO_WEBHOOK_SECRET:secret},data,async()=>assert.fail('must not send')),/webhook ID/)
  await assert.rejects(sendLivoStockWebhook({LIVO_WEBHOOK_SECRET:secret,LIVO_WEBHOOK_ID:'hook-1'},data,async()=>({ok:false,status:403})),/HTTP 403/)
})
