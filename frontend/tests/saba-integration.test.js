import test from 'node:test'
import assert from 'node:assert/strict'
import {SABA_PREFIX,sabaPath,rewriteSabaHtml,rewriteSabaManifest,rewriteSabaWorker} from '../server/utils/saba-integration.js'
const root=SABA_PREFIX+'/'
test('only calculator paths are allowed',()=>{
 assert.equal(sabaPath(SABA_PREFIX),'/')
 assert.equal(sabaPath(root+'settings'),'/settings')
 assert.equal(sabaPath(root+'api/admin'),null)
 assert.equal(sabaPath('/dashboard/imed-manager'),null)
})
test('links and settings navigation stay inside calculator',()=>{
 const s=rewriteSabaHtml(`<a href="/">خانه</a><link href="/saba-manifest.webmanifest"><script>if(location.pathname==='/settings')location.href='/#calc';location.href='/settings#'+k;navigator.serviceWorker.register('/saba-offline.js');location.href='https://medistore-nuxt.mahdigithub28.workers.dev/admin';</script>`)
 for(const part of [root,root+'settings',root+'#calc',root+'saba-manifest.webmanifest',root+'saba-offline.js',"location.href='/dashboard'"])assert.ok(s.includes(part),part)
})
test('manifest and offline navigation cannot take over store',()=>{
 const m=rewriteSabaManifest({icons:[{src:'/saba-icon-192.png'}]})
 assert.equal(m.scope,root);assert.equal(m.start_url,root);assert.equal(m.icons[0].src,root+'saba-icon-192.png')
 const sw=rewriteSabaWorker("const CACHE='saba-calculator-offline-v1';c.add('/');['/','/settings','/v2-preview'].includes(u.pathname);c.match('/')")
 assert.ok(sw.includes('meditoos-saba-offline-v1'));assert.ok(sw.includes("'"+root+"settings'"));assert.ok(!sw.includes("'/'"))
})
