import {test} from 'node:test'
import assert from 'node:assert/strict'
import {estimate,observed,parseDate,jalali} from '../public/saba-make-estimate.mjs'
import {plannerCatalog} from '../server/saba/planner-catalog.mjs'
import {rewriteSabaHtml} from '../server/utils/saba-integration.js'
import {readFileSync} from 'node:fs'

const base=()=>({qty:1000,basis:'عدد',mode:'plan',samples:[],steps:[{name:'برش',rate:800},{name:'دوخت',rate:450}],
 parts:[],routeOK:true,start:'۱۴۰۵/۰۱/۰۱',off:[],holidays:['1405/01/02'],calendarOK:true,
 shift:480,stop:0,power:0,setup:0,busy:0,currency:'تومان',material:50,labor:20,packing:5,overhead:10,waste:0})
test('1000 healthy gowns at 450/day take three working days excluding holiday',()=>{
 const r=estimate(base())
 assert.equal(r.bottleneck,'دوخت')
 assert.deepEqual(r.time,{days:3,finish:'1405/01/04'})
 assert.deepEqual(r.cost,{unit:85,total:85000,currency:'تومان'})
 assert.equal(r.actual,null)
 assert.equal(jalali(parseDate('۱۴۰۳/۱۲/۳۰')),'1403/12/30')
 assert.equal(parseDate('1404/12/30'),null)
})
test('independent incomplete cost and time, downtime, workload and setup',()=>{
 const x=base()
 x.labor=null
 assert.equal(estimate(x).cost,null)
 assert.equal(estimate(x).time.days,3)
 x.setup=240;x.busy=240;x.power=60;x.stop=60
 assert.equal(estimate(x).time.days,5)
 x.steps[1].rate=null
 assert.equal(estimate(x).time,null)
 x.labor=0
 assert.equal(estimate(x).cost.unit,65)
})
test('daily output, unknown, measured zero, duplicate dates and set components',()=>{
 const x=base()
 x.mode='actual'
 assert.equal(estimate(x).time,null)
 x.samples=[{date:x.start,good:0}]
 assert.equal(estimate(x).actual.rate,0)
 assert.equal(estimate(x).time,null)
 x.samples[0].good=420
 assert.equal(estimate(x).rate,420)
 assert.equal(observed([...x.samples,{date:'1405/1/1',good:420}]),null)
 x.basis='ست'
 assert.equal(estimate(x).time,null)
 x.parts=[1000,600,400].map((good,i)=>({name:String(i),need:1,good}))
 assert.equal(estimate(x).rate,400)
 x.parts[2].need=2
 assert.equal(estimate(x).rate,200)
})
test('catalog keeps unknown, inactive, variant, supply and legacy rows; assignment requires group and title',()=>{
 const row=(code,name,group_name)=>({code,name,group_name,active:1,saleable:1,unit:'عدد'})
 const a=[row('3010002','گان بیمار تک','گان ها'),row('4100001','پیراهن شیردهی عرفان','البسه پارچه ای بیمار عرفان'),
  row('4010024','ست گان شیر دهی','ست گان ها'),row('1050015','بسته بندی','کیسه های بسته بندی'),
  row('3011111','گان بیمار',''),row('3011112','اقلام دیگر','گان ها'),{...row('3011113','گان بیمار','گان ها'),active:0}]
 const out=plannerCatalog(a,[],[])
 assert.deepEqual(out.map(x=>x.shop),[1,2,1,null,null,null,null])
 assert.equal(out[2].basis,'ست')
 assert.throws(()=>plannerCatalog([...a,a[0]],[],[]))
})
test('authenticated read only, no query override or public catalog and no request to orders',async()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 const src=read('../server/api/admin/saba-planner-goods.get.js')
 const run=new Function('defineEventHandler','getMethod','getRequestURL','requireCatalogAdmin','createError',
  src.replace(/^import .*$/gm,'').replace('export default','return'))(f=>f,e=>e.method,e=>e,async e=>{if(!e.admin)throw Error('denied')},x=>Object.assign(Error(),x))
 await assert.rejects(run({}),/denied/)
 await assert.rejects(run({admin:true,method:'POST'}),{statusCode:405})
 await assert.rejects(run({admin:true,method:'GET',search:'?company=other'}),{statusCode:400})
 assert.doesNotMatch(src,/INSERT|UPDATE|DELETE|stock|price_rial|orders/i)
 const ui=read('../public/saba-planner-goods.mjs')
 assert.equal(ui.match(/fetch\(/g).length,1)
 assert.doesNotMatch(ui,/localStorage|addOrder|method:|\.submit\(/)
 const html='<main><select id="shop"></select><select id="product"></select></main>'
 const page=rewriteSabaHtml(html)
 assert.match(page,/saba-planner-goods.mjs/)
 assert.equal(rewriteSabaHtml(page),page)
})
