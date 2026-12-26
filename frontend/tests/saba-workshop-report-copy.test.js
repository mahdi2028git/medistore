import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('workshop report does not ask user to obtain a separate link, existing sign-in remains',()=>{
 const page=readFileSync(new URL('../pages/workshop-daily-report.vue',import.meta.url),'utf8')
 assert.doesNotMatch(page,/لینک اختصاصی کارگاه را از مسئول کارگاه دریافت کنید/)
 assert.match(page,/ورود به حساب کارگاه/);assert.match(page,/workshopLoginHref/)
})
