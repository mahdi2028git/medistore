import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
test('support phone is discoverable in homepage header and dedicated contact page',()=>{
 const shop=read('../components/Storefront.vue')
 const contact=read('../components/PublicStoreInfo.vue')
 assert.match(shop,/<header v-if="!workshopLogin&&!panelMode"><div class="store-contact-bar"[^>]*><a href="tel:\+982191015246">[\s\S]*?<bdi dir="ltr">02191015246<\/bdi>/)
 assert.match(contact,/<h2>شماره تماس فروشگاه و پشتیبانی<\/h2>/)
 assert.match(contact,/href="tel:\+982191015246"><bdi dir="ltr">02191015246<\/bdi>/)
 assert.match(shop,/telephone:'\+98-21-91015246'/)
 assert.match(shop,/contactType:'customer support'/)
 assert.doesNotMatch(shop,/\.store-contact-bar\{[^}]*display:none/)
})
