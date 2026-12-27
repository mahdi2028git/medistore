import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileScript,compileTemplate} from '@vue/compiler-sfc'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('home and storefront navigation contain no app download or install CTA',()=>{
 const s=read('components/Storefront.vue')
 assert.doesNotMatch(s,/<section[^>]*class="install-banner"/)
 assert.doesNotMatch(s,/customerRelease|installApp|href="\/downloads"/)
})
test('unlisted download page compiles and separates authorized archives from public customer app',()=>{
 const s=read('pages/downloads.vue'),{descriptor,errors}=parse(s)
 assert.deepEqual(errors,[])
 assert.doesNotThrow(()=>compileScript(descriptor,{id:'downloads'}))
 assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'downloads.vue',id:'downloads'}).errors,[])
 assert.match(s,/noindex, nofollow/)
 assert.match(s,/v-if="customerRelease"/)
 assert.match(s,/v-if="productionAdmin"[^>]+href="\/api\/admin\/saba-workshop-apk"/)
 assert.match(s,/v-if="admin"[^>]+href="\/api\/admin\/android-test-apps"/)
 assert.match(s,/max-width:620px/)
 assert.match(s,/grid-template-columns:1fr/)
 assert.match(read('server/api/admin/saba-workshop-apk.get.js'),/scope.admin!==true/)
 assert.match(read('server/api/admin/android-test-apps.get.js'),/currentImedAdmin/)
 assert.match(read('pages/dashboard.vue'),/href="\/downloads"/)
 assert.doesNotMatch(read('pages/dashboard.vue'),/href="\/downloads\/saba.apk"/)
})
