import test from 'node:test'
import assert from 'node:assert/strict'
import {material,cutting,plan,price,customerText} from '../public/saba-customer.mjs'
const m={name:'پارچه',unit:'متر',per:1.5,extra:10,free:1600,incoming:0,lot:100}
const c={name:'آستین',each:2,yield:100,minutes:3}
const x={qty:1000,basis:'عدد',mode:'plan',start:'1405/01/01',due:'1405/01/04',off:[],holidays:['1405/01/02'],calendarOK:true,routeOK:true,
 steps:[{name:'برش',rate:800,people:'a,b',tools:'M1'},{name:'دوخت',rate:450,people:'c',tools:'M2'}],
 samples:[],shift:450,stop:0,power:0,setup:0,busy:0,qc:10,wrap:20,dispatch:30,
 materials:[m],cuts:[c],bomOK:true,cutOK:true,teamOK:true,shiftName:'صبح',reference:'داخلی',source:'confirmed',
 move:'b',moveOK:true,afterFrom:600,afterTo:550}
test('BOM procurement, unknown, zero, late supply, cut passes',()=>{
 assert.equal(material({...m,free:null},100,x.start).shortage,null)
 assert.equal(material({...m,free:0},100,x.start).buy,200)
 assert.equal(material({...m,per:null},100,x.start).gross,null)
 assert.equal(material({...m,per:0,extra:0},100,x.start).gross,0)
 assert.equal(material({...m,free:0,incoming:10,arrival:x.due},100,x.start).arrived,0)
 assert.equal(cutting(c,151).passes,4)
 assert.equal(cutting(c,151).pieces,302)
})
test('delivery, non-overlapping work, alternate measured team, mixed kits',()=>{
 const a=plan(x)
 assert.equal(a.state,'شدنی تا موعد')
 assert.equal(a.r.bottleneck,'دوخت')
 assert.equal(a.alternative.next.ceiling,550)
 assert.equal(plan({...x,due:'1405/01/03'}).available,780)
 assert.equal(plan({...x,due:'1405/01/03'}).state,'تا موعد نمی‌رسد')
 assert.equal(plan({...x,due:''}).r.time.finish,x.due)
 assert.equal(plan({...x,steps:[x.steps[0],{...x.steps[1],people:'a'}]}).state,'داده کافی نیست')
 assert.equal(plan({...x,steps:[x.steps[0],{...x.steps[1],tools:'M1'}]}).t.conflict,true)
 assert.equal(plan({...x,basis:'ست',size:100,parts:[{name:'کلاه',need:1,good:400}],due:'1405/01/03'}).available,600)
})
test('pricing and allowlisted customer copy',()=>{
 const p={...x,currency:'تومان',costOK:true,freight:0,tax:0,discount:0,profit:20,pricing:'markup',validUntil:x.due}
 assert.equal(price(p,{}),null)
 const r={cost:{unit:100,currency:'تومان'}}
 assert.equal(price(p,r).base,120)
 assert.equal(price({...p,pricing:'margin'},r).base,125)
 assert.equal(price({...p,tax:null},r),null)
 const q=price({...p,pricing:'manual',currency:'ریال',manual:400},{})
 assert.equal(q.total,400000)
 const text=customerText({name:'گان',basis:'عدد'},p,price(p,r),plan(x),x.start)
 assert.match(text,/تومان/)
 assert.doesNotMatch(text,/کارگاه|سود|پارچه|داخلی|دوخت|ساخت|M1/)
})
import {conservative,batch,backward} from '../public/saba-scenarios.mjs'
test('conservative quantity, latest start, sequential shared team',()=>{
 const v={...x,samples:[{good:420,date:'1404/12/28'},{good:400,date:'1404/12/29'}],sampleOK:true,loadOK:true}
 assert.equal(backward(x,3),x.start)
 assert.equal(conservative(v,plan(v)),1000)
 assert.equal(conservative({...v,sampleOK:false},plan(v)),null)
 assert.equal(conservative({...v,samples:[]},plan({...v,samples:[]})),null)
 assert.equal(batch([{x,name:'a'},{x:{...x,due:'1405/01/10'},name:'b'}])[1].start,'1405/01/05')
})
