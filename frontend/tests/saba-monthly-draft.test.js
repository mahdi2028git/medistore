import assert from 'node:assert/strict'
import {monthlyScope,openMonthlyDraft} from '../shared/saba-monthly-draft.mjs'
const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
const data={version:1,start:'1405/09/01',jobs:[{shop:'1',name:'PrivateCutValue',steps:[],actual:[],logs:[],days:[],parts:[]}],resources:[],daily:{}}
const p={account:'testuser',scope:monthlyScope('۱','۱۴۰۵/۰۹/۰۱'),passphrase:'correct horse stable',storage}
assert.equal(p.scope,'1:1405/09');assert.equal(monthlyScope('2','1405/13/01'),null)
const a=await openMonthlyDraft(p);assert.equal(a.data,null);await a.save(data,3);assert(a.hasSaved());assert(!JSON.stringify([...map]).includes('PrivateCutValue'));
const b=await openMonthlyDraft(p);assert.equal(b.data.monthlyStep,3);assert.equal(b.data.jobs[0].name,'PrivateCutValue');
await assert.rejects(openMonthlyDraft({...p,passphrase:'incorrect longer password'}));
for(const [k,v] of [['scope','2:1405/09'],['scope','1:1405/10'],['account','anotheruser']])assert.equal((await openMonthlyDraft({...p,[k]:v})).data,null);
await assert.rejects(a.save({...data,jobs:[{...data.jobs[0],shop:'2'}]},4),/scope/);
await b.save(data,4);await assert.rejects(a.save(data,3),/conflict/);await b.remove();assert.equal((await openMonthlyDraft(p)).data,null)
const c=await openMonthlyDraft(p);c.close();await assert.rejects(c.save(data,1),/locked/);
console.log('PASS: encrypted recovery, step, wrong phrase, independent account/workshop/month, cross-tab conflict, remove, lock');
