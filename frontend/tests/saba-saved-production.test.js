import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileScript,compileTemplate} from '@vue/compiler-sfc'
import {planSnapshot,reportsSnapshot,viewKey,saveSnapshot,unlockSnapshot,hasSaved,clearSavedViews,readRevocation,sealSavedView,openSavedView,VIEW_PREFIX,REVOCATION_KEY,passwordOK} from '../public/saba-saved-production-v1.mjs'
import {clearSavedProductionViews,savedViewPrefix,savedViewRevocationKey} from '../shared/saba-saved-view-logout.mjs'
const password='دسترسی امن ۱۴۰۵ فقط برای مشاهده ۷'
const wrong='another sufficiently long passphrase 8372'
const today='1405/10/08', stamp='2026-12-29T08:00:00.000Z'
const planState={shop:'1',month:'1405/10',today,revision:7,targets:[{code:'3040006',name:'شان محرمانه',unit:'عدد',quantity:500,actual:152}],rows:[{code:'3040006',unit:'عدد',date:'1405/10/09',quantity:50}],specialRows:[{code:'901',name:'برنامه ویژه',date:'1405/10/10',unit:'عدد',quantity:3,category:'custom'}],proposedTargets:[{name:'پیشنهاد محرمانه',quantity:123}],draft:[{name:'پیش نویس محرمانه'}],specialCatalog:[{name:'کاتالوگ محرمانه'}],account:'secret-account'}
const report=(status='registered',shop='1')=>({id:'secret-internal-id',source:'private-supplier',shop,date:today,status,owner:'secret-person',photo:'private-image',rows:[{code:'x',name:'محصول گزارش محرمانه',quantity:10,unit:'عدد',stage:'pack',materials:[{name:'مواد',net:12,waste:2,unit:'متر',cost:'private-cost'}],credentials:'secret-token'}]})
const reportSource={allowed:['1','2'],month:'all',today,filter:'visible',firstPage:1,lastPage:2,pageCount:4,reports:[report(),report('pending'),report('registered','2'),report('voided'),report('approved','2')]}
class Memory{
 map=new Map();getItem(k){return this.map.get(k)??null}setItem(k,v){this.map.set(k,String(v))}removeItem(k){this.map.delete(k)}
}
test('saved plan is scoped, immutable, and excludes draft, suggestions, source catalog and credentials',()=>{
 const p=planSnapshot(planState,['1'],stamp)
 assert.deepEqual(p.workshops,['1']);assert.equal(p.assignments.length,1);assert.equal(p.special.length,1);assert.equal(p.targets[0].actual,152)
 assert.doesNotMatch(JSON.stringify(p),/پیشنهاد محرمانه|پیش نویس محرمانه|کاتالوگ محرمانه|secret-account/)
 assert.throws(()=>planSnapshot(planState,['2'],stamp))
 assert.throws(()=>planSnapshot({...planState,rows:[],targets:[],specialRows:[]},['1'],stamp))
})
test('saved reports only include approved/registered in scope and retain coverage, no ID/photo/credentials',()=>{
 const r=reportsSnapshot(reportSource,['1','2'],stamp)
 assert.equal(r.reports.length,2) // second workshop duplicate source ID withheld
 assert.equal(r.reports[0].rows[0].materials[0].waste,2)
 assert.equal(r.partial,true);assert.equal(r.lastPage,2);assert.equal(r.pageCount,4)
 assert.doesNotMatch(JSON.stringify(r),/secret-|private-|credentials|cost|pending|voided/)
 assert.throws(()=>reportsSnapshot({...reportSource,reports:[report('registered','3')]},['1','2'],stamp))
 assert.throws(()=>reportsSnapshot(reportSource,['1'],stamp))
 assert.throws(()=>reportsSnapshot({...reportSource,filter:'deleted'},['1','2'],stamp))
})
test('encrypted snapshots are independent, require password; ciphertext tampering, cross-kind, and revocation fail closed',async()=>{
 const storage=new Memory(),rev=readRevocation(storage),p=planSnapshot(planState,['1','2'],stamp),r=reportsSnapshot(reportSource,['1','2'],stamp)
 assert.equal(passwordOK(password),true);assert.equal(passwordOK('111111111111111111111'),false)
 await saveSnapshot(p,password,storage,rev);await saveSnapshot(r,password,storage,rev)
 assert.equal(hasSaved('plan',storage),true);assert.equal(hasSaved('reports',storage),true)
 assert.doesNotMatch([...storage.map.values()].join('|'),/شان|گزارش محرمانه|1405\/10|مواد|secret-/)
 assert.deepEqual(await unlockSnapshot('plan',password,storage),p)
 assert.deepEqual(await unlockSnapshot('reports',password,storage),r)
 await assert.rejects(unlockSnapshot('plan',wrong,storage))
 const sealed=storage.getItem(viewKey('plan'))
 await assert.rejects(openSavedView('reports',sealed,password,rev))
 const x=JSON.parse(sealed);x.ciphertext=(x.ciphertext[0]==='A'?'B':'A')+x.ciphertext.slice(1)
 await assert.rejects(openSavedView('plan',JSON.stringify(x),password,rev))
 clearSavedViews(storage)
 assert.equal(hasSaved('plan',storage),false);assert.equal(hasSaved('reports',storage),false)
 await assert.rejects(openSavedView('plan',sealed,password,storage.getItem(REVOCATION_KEY)))
 await assert.rejects(saveSnapshot(p,password,storage,rev))
})
test('shared real logout revokes both ciphertext records and invalidates a concurrent save',async()=>{
 assert.equal(savedViewPrefix,VIEW_PREFIX);assert.equal(savedViewRevocationKey,REVOCATION_KEY)
 const storage=new Memory(),rev=readRevocation(storage),p=planSnapshot(planState,['1'],stamp)
 const saving=saveSnapshot(p,password,storage,rev)
 clearSavedProductionViews(storage)
 await assert.rejects(saving);assert.equal(hasSaved('plan',storage),false)
 const source=readFileSync(new URL('../shared/saba-operator-draft.mjs',import.meta.url),'utf8')
 assert.match(source,/if\(storage===undefined\)clearSavedProductionViews\(\)/)
})
test('viewer has no write/network channel and uses neutral saved-view text; new component compiles',()=>{
 const html=readFileSync(new URL('../public/saba-saved-production.html',import.meta.url),'utf8')
 const viewer=readFileSync(new URL('../public/saba-saved-viewer-v1.mjs',import.meta.url),'utf8')
 assert.match(html,/connect-src 'none'/);assert.match(html,/form-action 'none'/);assert.match(html,/فقط مشاهده/);assert.doesNotMatch(html+viewer,/آفلاین|\/api\/|fetch\(|method:['"](?:POST|PUT|DELETE)/i)
 const source=readFileSync(new URL('../components/SabaSavedViewControls.vue',import.meta.url),'utf8')
 assert.doesNotMatch(source,/آفلاین/);assert.match(source,/ذخیره برای مشاهده بعدی/)
 const {descriptor,errors}=parse(source);assert.deepEqual(errors,[])
 const script=compileScript(descriptor,{id:'saved-view'});assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'SabaSavedViewControls.vue',id:'saved-view',compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
 const board=readFileSync(new URL('../components/SabaTargetCalendarBoard.vue',import.meta.url),'utf8')
 assert.doesNotMatch(board,/SabaSavedViewControls kind="plan" :source="state"/)
 const hub=readFileSync(new URL('../pages/surveys.vue',import.meta.url),'utf8')
 assert.match(hub,/Math\.min\(10,first\.pageCount\)/);assert.match(hub,/:load-source="savedReportSource"/)
})
