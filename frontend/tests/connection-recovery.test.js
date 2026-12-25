import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
import {recoveryScript} from '../shared/connection-recovery.mjs'
function sandbox(url='https://meditoos.ir/?q=gan#catalog'){
 const events=new Map(),docEvents=new Map(),timers=new Map(),navigations=[]
 let next=0
 const element=tag=>({tagName:tag.toUpperCase(),children:[],style:{},handlers:{},attrs:{},setAttribute(k,v){this.attrs[k]=v},append(...nodes){this.children.push(...nodes)},appendChild(n){this.children.push(n)},replaceChildren(...nodes){this.children=nodes},remove(){this.removed=true},addEventListener(k,f){this.handlers[k]=f}})
 const document={body:element('body'),createElement:element,addEventListener(k,f){docEvents.set(k,f)}}
 const window={addEventListener(k,f){events.set(k,f)}}
 const location=new URL(url);location.assign=x=>navigations.push(x);location.reload=()=>navigations.push('reload')
 runInNewContext(recoveryScript,{window,document,location,URL,setTimeout:(f,ms)=>{timers.set(++next,{f,ms});return next},clearTimeout:id=>timers.delete(id)})
 return {window,document,events,docEvents,timers,navigations,notice:()=>document.body.children.find(n=>n.id==='meditoos-connection-recovery'&&!n.removed),tick:()=>{const t=[...timers.values()].find(x=>x.ms===15000);if(t)t.f()}}
}
test('slow hydration shows a nonblocking manual retry, normal mount clears it, never reload automatically',()=>{
 const s=sandbox();s.tick();assert(s.notice());assert.match(s.notice().children[0].textContent,/هنوز کامل/);assert.deepEqual(s.navigations,[])
 s.window.__meditoosRecovery.mounted();assert.equal(s.notice(),undefined);assert.deepEqual(s.navigations,[])
})
test('real same-origin chunk or stylesheet error is visible; images and unrelated errors ignored',()=>{
 const s=sandbox();s.events.get('error')({target:{tagName:'IMG',src:'https://meditoos.ir/_nuxt/x.js'}});s.events.get('error')({target:{tagName:'SCRIPT',src:'https://example.com/_nuxt/x.js'}})
 s.events.get('unhandledrejection')({reason:new Error('unrelated')});assert.equal(s.notice(),undefined)
 s.events.get('error')({target:{tagName:'SCRIPT',src:'https://meditoos.ir/_nuxt/chunk.js'}});assert(s.notice());assert.match(s.notice().children[0].textContent,/متوقف شد/);assert.deepEqual(s.navigations,[])
 s.window.__meditoosRecovery.chunk();assert.equal(s.document.body.children.filter(n=>!n.removed).length,1)
 s.window.__meditoosRecovery.recovered();assert.equal(s.notice(),undefined)
})
test('explicit retry preserves root query and fragment, private route reload never automatic; dismiss preserves draft',()=>{
 const s=sandbox();s.events.get('unhandledrejection')({reason:new Error('Failed to fetch dynamically imported module')});assert(s.notice())
 s.notice().children[2].children[0].handlers.click();assert.deepEqual(s.navigations,['https://meditoos.ir/?q=gan&fresh=1#catalog'])
 const p=sandbox('https://meditoos.ir/workshop-daily-report?workshop=1')
 const input={value:'draft-private'};p.document.body.appendChild(input);p.window.__meditoosRecovery.chunk()
 assert.match(p.notice().children[1].textContent,/پیش‌نویس/);assert.equal(input.value,'draft-private');assert.deepEqual(p.navigations,[])
 p.notice().children[2].children[1].handlers.click();assert.equal(input.value,'draft-private');assert.deepEqual(p.navigations,[])
 p.window.__meditoosRecovery.chunk();p.notice().children[2].children[0].handlers.click();assert.deepEqual(p.navigations,['reload'])
})
test('rendered HTML is no-store while assets/API remain cacheable by their own policy',()=>{
 const source=readFileSync(new URL('../server/plugins/current-html.js',import.meta.url),'utf8').replace('export default ','')
 let hook
 runInNewContext(source,{defineNitroPlugin:fn=>fn({hooks:{hook:(_,f)=>hook=f}}),getResponseHeader:()=>undefined,setHeader:(event,name,value)=>event[name]=value})
 for(const type of ['text/html; charset=utf-8','application/json','application/javascript','text/css']){
  const response={headers:{'content-type':type,'cache-control':'max-age=300'}},event={};hook(response,{event})
  assert.equal(response.headers['cache-control'],type.startsWith('text/html')?'private, no-store':'max-age=300')
 }
})
