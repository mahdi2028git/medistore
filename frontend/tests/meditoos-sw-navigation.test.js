import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const sw=readFileSync(new URL('../public/meditoos-sw.js',import.meta.url),'utf8')
function sandbox(online){
  const origin='https://meditoos.ir', events={}
  const fallback=new Response('offline page',{status:200})
  runInNewContext(sw,{URL,Response,caches:{match:path=>Promise.resolve(path==='/offline.html'?fallback:undefined)},
    self:{location:{origin},navigator:{onLine:online},addEventListener:(type,fn)=>{events[type]=fn}},
    fetch:()=>{throw new Error('Online navigation must use the browser directly.')}})
  return (path,mode='navigate',method='GET')=>{
    let response
    events.fetch({request:{url:new URL(path,origin).toString(),mode,method},respondWith:p=>{response=p}})
    return response
  }
}
test('online home uses direct Chrome networking and does not wait on service worker',()=>{
  assert.equal(sandbox(true)('/'),undefined)
  assert.equal(sandbox(undefined)('/'),undefined)
  assert.equal(sandbox(true)('/?q=gown'),undefined)
})
test('actual offline home can still open the cached public fallback',async()=>{
  assert.equal(await (await sandbox(false)('/')).text(),'offline page')
})
test('offline worker does not intercept admin, authentication, customer data or survey writes',()=>{
  const send=sandbox(false)
  for(const path of ['/dashboard','/dashboard/imed-manager','/login','/api/orders','/surveys?workshop=1'])assert.equal(send(path),undefined)
  assert.equal(send('/api/saba-daily-inbox','cors','POST'),undefined)
  assert.equal(send('https://example.test/'),undefined)
})
