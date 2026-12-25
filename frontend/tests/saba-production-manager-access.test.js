import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const root=new URL('../',import.meta.url)
const read=p=>readFileSync(new URL(p,root),'utf8')
test('only explicit Saba settings APIs use the new planning-manager authorization',()=>{
 for(const path of ['saba-planner-goods.get.js','saba-monthly-orders.get.js','saba-production-settings.put.js','saba-production-timeline.get.js','saba-commercial-plan.js','saba-commercial-inputs.get.js'])assert.match(read('server/api/admin/'+path),/requireSabaPlanningManager as requireCatalogAdmin/)
 assert.match(read('server/utils/catalog-admin.js'),/currentImedAdmin/)
 assert.match(read('server/api/admin/saba-commercial-inputs.get.js'),/if\(!access.admin\)fail\(403/)
 assert.doesNotMatch(read('pages/saba-production-settings.vue'),/\/api\/admin\/session/)
 assert.doesNotMatch(read('pages/saba-product-targets.vue'),/useRequestFetch/)
 assert.match(read('pages/saba-product-targets.vue'),/onMounted\(\(\)=>\{load\(\)/)
 assert.match(read('pages/saba-product-targets.vue'),/accessState.value='denied'/)
 assert.match(read('pages/saba-product-targets.vue'),/accessState.value='error'/)
})
