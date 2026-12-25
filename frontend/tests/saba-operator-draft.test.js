import test from 'node:test'
import assert from 'node:assert/strict'
import {webcrypto,createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {sealOperatorDraft,openOperatorDraft,operatorDraftKey,lastDraftKey,clearOperatorDrafts,readReportTabs,saveReportTab,reportTabKey} from '../shared/saba-operator-draft.mjs'
import {accountDraftContext,capabilityDraftContext,issueReportSession,verifyReportSession} from '../server/utils/saba-operator-draft.js'
import {schema} from '../shared/saba-public-daily.mjs'
globalThis.crypto ||= webcrypto
const day='1405/10/05',session='a'.repeat(64),other='b'.repeat(64),tab='11111111-1111-4111-8111-111111111111',nonce2='22222222-2222-4222-8222-222222222222',bearer='c'.repeat(43),env={SABA_REPORT_KEY_1_HASH:createHash('sha256').update(bearer).digest('hex')}
const storage=()=>{const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i],setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k)??null,removeItem:k=>m.delete(k)}}
test('encrypted same-tab refresh restores multiple product rows, added consumption and same pending UUID',async()=>{
 const context=await accountDraftContext(session,7,'workshop_lead','workshop1',['1'],day),same=await accountDraftContext(session,7,'workshop_lead','workshop1',['1'],day)
 const draft={v:1,date:day,shop:'1',step:3,power:'0',rows:[{productCode:'4019999',quantity:'10',consumables:[{code:'1059999',net:'3',waste:'0'}]},{productCode:'3059999',quantity:'2',consumables:[]}],pending:{id:tab,date:day,shop:'1',rows:[{productCode:'4019999'},{productCode:'3059999'}]}}
 const s=storage(),key=operatorDraftKey(context,'1');s.setItem(key,await sealOperatorDraft(context,'1',draft));s.setItem(lastDraftKey(context),'1')
 assert(!s.getItem(key).includes('4019999'));assert.deepEqual(await openOperatorDraft(same,'1',s.getItem(key)),draft)
 const restored=await openOperatorDraft(same,'1',s.getItem(key));restored.rows[0].consumables.pop();restored.rows[1].consumables.push({code:'1059999',net:'1',waste:'0'});s.setItem(key,await sealOperatorDraft(same,'1',restored))
 assert.deepEqual((await openOperatorDraft(same,'1',s.getItem(key))).rows,restored.rows)
 assert.equal((await openOperatorDraft(same,'1',s.getItem(key))).pending.id,tab)
 for(const otherContext of [await accountDraftContext(other,7,'workshop_lead','workshop1',['1'],day),await accountDraftContext(session,8,'workshop_lead','workshop1',['1'],day),await accountDraftContext(session,7,'planning_manager','office',['1','2'],day),await accountDraftContext(session,7,'workshop_lead','workshop1',['1'],'1405/10/06')])assert.equal(await openOperatorDraft(otherContext,'1',s.getItem(key)),null)
 assert.equal(await openOperatorDraft(same,'2',s.getItem(key)),null)
 // Verified save clears exactly that draft; unrelated shop data remains until logout.
 const k2=operatorDraftKey(context,'2');s.setItem(k2,'separate encrypted draft');s.removeItem(key);assert.equal(s.getItem(key),null);assert.equal(s.getItem(k2),'separate encrypted draft')
 s.setItem('shopping-cart','kept');saveReportTab(s,'1',tab);clearOperatorDrafts(s);assert.equal(s.getItem(k2),null);assert.equal(s.getItem(reportTabKey),null);assert.equal(s.getItem('shopping-cart'),'kept')
})
test('signed capability refresh cookie is bound to shop, exact day, tab nonce and account context; raw bearer never stored',async()=>{
 const cookie=await issueReportSession(env,'1',day,tab,session)
 assert(cookie&&!cookie.includes(bearer)&&!cookie.includes(session)&&!cookie.includes(tab))
 assert.equal(await verifyReportSession(env,'1',day,tab,session,cookie),true)
 for(const args of [[env,'1',day,nonce2,session,cookie],[env,'2',day,tab,session,cookie],[env,'1','1405/10/06',tab,session,cookie],[env,'1',day,tab,other,cookie],[env,'1',day,tab,'',cookie],[{},'1',day,tab,session,cookie],[env,'1',day,tab,session,cookie+'x']])assert.equal(await verifyReportSession(...args),false)
 const context=await capabilityDraftContext(env,'1',day,tab,session),same=await capabilityDraftContext(env,'1',day,tab,session),newTab=await capabilityDraftContext(env,'1',day,nonce2,session)
 assert.deepEqual(context,same);assert.notEqual(context.scope,newTab.scope)
 const s=storage();saveReportTab(s,'1',tab);assert.equal(readReportTabs(s)['1'],tab);assert(!s.getItem(reportTabKey).includes(bearer))
})
test('receipt status query matches only the exact submitter, shop, date and request id',()=>{
 const src=readFileSync(new URL('../server/api/planning/saba-operator-report.js',import.meta.url),'utf8'),query=src.match(/db\.prepare\("(SELECT status FROM saba_daily_inbox WHERE request_id=\? AND json_valid\(payload\)[^"]+)"\)/)?.[1]
 assert(query);const db=new DatabaseSync(':memory:');db.exec(schema)
 db.prepare("INSERT INTO saba_daily_inbox(request_id,received,status,payload) VALUES(?,?,'pending',?)").run(tab,1,JSON.stringify({version:'internal-report-v1',submitterScope:'account-7',date:day,shop:1}))
 const q=db.prepare(query);assert.equal(q.get(tab,'internal-report-v1','account-7',day,'1').status,'pending')
 for(const args of [[tab,'internal-report-v1','account-8',day,'1'],[tab,'internal-report-v1','account-7',day,'2'],[tab,'internal-report-v1','account-7','1405/10/06','1'],[nonce2,'internal-report-v1','account-7',day,'1']])assert.equal(q.get(...args),undefined)
 db.close()
 const page=readFileSync(new URL('../pages/workshop-daily-report.vue',import.meta.url),'utf8')
 assert.match(page,/await persistDraft\(\).*?try\{const result=await \$fetch/s);assert.match(page,/recoverReceipt\(\)/);assert.match(page,/clearDraft\(\)/);assert.doesNotMatch(page,/localStorage/)
 assert.match(src,/httpOnly:true,secure:true,sameSite:'strict'/)
})
