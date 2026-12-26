import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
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
 for(const part of [root,root+'settings',root+'#calc',root+'saba-manifest.webmanifest',root+'saba-offline.js',"location.href='/production'"])assert.ok(s.includes(part),part)
})
test('manifest and offline navigation cannot take over store',()=>{
 const m=rewriteSabaManifest({icons:[{src:'/saba-icon-192.png'}]})
 assert.equal(m.scope,root);assert.equal(m.start_url,root);assert.equal(m.icons[0].src,root+'saba-icon-192.png')
 const sw=rewriteSabaWorker("const CACHE='saba-calculator-offline-v1';c.add('/');['/','/settings','/v2-preview'].includes(u.pathname);c.match('/')")
 assert.ok(sw.includes('meditoos-saba-offline-v1'));assert.ok(sw.includes("'"+root+"settings'"));assert.ok(!sw.includes("'/'"))
})


test('Meditoos dashboard requires a verified IMED admin by default',()=>{
 const src=readFileSync(new URL('../pages/dashboard.vue',import.meta.url),'utf8')
 const expr=src.match(/const demoMode=(.+)/)[1]
 for(const [query,expected] of [[{},false],[{mode:'owner'},false],[{mode:'demo'},true]]){
  assert.equal(new Function('useRoute','return '+expr)(()=>({query})),expected)
 }
 assert.match(src,/await useFetch\('\/api\/admin\/session'/)
 assert.match(src,/if\(result\?\.role!=='admin'\)/)
 assert.match(src,/if\(verified\?\.role!=='admin'\)/)
})
test('IMED login returns to the operational dashboard and keeps auth checks',()=>{
 const src=readFileSync(new URL('../server/utils/imed-integration.js',import.meta.url),'utf8')
 const a=src.indexOf('export function imedPath'),b=src.indexOf('function redirectTo')
 const rewrite=new Function("const IMED_PREFIX='/dashboard/imed-manager';"+src.slice(a,b).replaceAll('export function','function')+";return rewriteImedText")()
 const replacement=src.match(/html=html\.replaceAll\("location\.href='\/matching'","([^"]+)"\)/)[1]
 const html="if(location.pathname==='/login'){location.href='/matching';return}const cloudApi=(path)=>fetch('/api'+path)"
 const result=rewrite(html.replaceAll("location.href='/matching'",replacement))
 assert.ok(result.includes("location.pathname==='/dashboard/imed-manager/login'"))
 assert.ok(result.includes("location.href='/dashboard?mode=owner'"))
 assert.ok(result.includes("fetch('/dashboard/imed-manager/api'+path)"))
 assert.ok(rewrite(html).includes("location.href='/dashboard/imed-manager'"))
 assert.equal(rewrite(result),result)
 assert.match(src,/if\(j\.role!=='admin'\)/)
 assert.match(src,/if\(!publicRequest&&!\(await currentImedAdmin\(event\)\)\)/)
 assert.match(src,/httpOnly:true,secure:true,sameSite:'strict'/)
})
