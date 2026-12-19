import {cutResult} from './saba-cut.mjs'
import {estimate,parseDate,digits,jalali} from './saba-make-estimate.mjs'
const num=n=>Number.isFinite(n)&&n>=0&&n<=1e12
const int=n=>num(n)&&Number.isSafeInteger(n)
const pos=n=>int(n)&&n>0
const clean=s=>digits(s).trim().toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک')
const unique=a=>new Set(a).size===a.length
const round=n=>Math.round(n*1e8)/1e8
export function material(m,qty,start){
 const known=pos(qty)&&clean(m.name)&&clean(m.unit)&&num(m.per)&&num(m.extra)
 const gross=known?round(qty*m.per+m.extra):null
 const arrived=m.incoming===0?0:num(m.incoming)&&parseDate(m.arrival)&&parseDate(start)?(parseDate(m.arrival)<=parseDate(start)?m.incoming:0):null
 const shortage=gross===0?0:gross==null||!num(m.free)||arrived==null?null:Math.max(0,round(gross-m.free-arrived))
 const packs=shortage!=null&&num(m.lot)&&m.lot>0?Math.ceil(shortage/m.lot):null
 return {...m,gross,arrived,shortage,packs,buy:packs==null?shortage:round(packs*m.lot)}
}
export function cutting(c,qty){
 if(!Object.hasOwn(c,'yield')||Object.hasOwn(c,'layout'))return cutResult(c,qty)
 // Existing saved pass yields have already accounted for layers.
 const pieces=pos(qty)&&pos(c.each)&&clean(c.name)?qty*c.each:null
 const passes=pieces&&pos(c.yield)?Math.ceil(pieces/c.yield):null
 return {...c,pieces,passes,minutes:passes&&pos(c.minutes)?passes*c.minutes:null}
}
const ids=s=>clean(s).split(/[،,\s]+/).filter(Boolean)
function teams(x){
 const staff=[],machines=[]
 const stages=x.steps.map(s=>{
  const people=ids(s.people),tools=clean(s.tools)==='دستی'?[]:ids(s.tools)
  staff.push(...people);machines.push(...tools)
  return {...s,people,tools}
 })
 const conflict=!unique(staff)||!unique(machines)
 const valid=!!(stages.length&&x.teamOK&&clean(x.shiftName)&&!conflict&&unique(stages.map(s=>clean(s.name)))&&
  stages.every((s,i)=>s.people.length&&clean(x.steps[i].tools)&&int(s.rate)&&clean(s.name)))
 return {stages,conflict,valid,staff:staff.length,machines:machines.length}
}
export function plan(x){
 const materials=x.materials.map(m=>material(m,x.qty,x.start))
 const cuts=x.cuts.map(c=>cutting(c,x.qty))
 const t=teams(x)
 const problems=[]
 const route=x.source==='confirmed'&&clean(x.reference)
 if(!route)problems.push('منبع معتبر و تأیید داده‌ها')
 if(!x.bomOK||!materials.length||!unique(materials.map(m=>clean(m.name)))||materials.some(m=>m.shortage==null))problems.push('مصرف و موجودی آزاد و ورودی قطعی هر ماده')
 else if(materials.some(m=>m.shortage>0))problems.push('تأمین کسری پیش از شروع')
 if(!t.valid)problems.push(t.conflict?'نفر یا چرخ مشترک تکراری است':'تیم، مهارت و چرخ فعال هر مرحله')
 if(!x.cutOK||(cuts.some(c=>Object.hasOwn(c,'layout'))&&!['کارگاه','فرمول پایه'].includes(x.cutSource))||!cuts.length||!unique(cuts.map(c=>clean(c.name)))||cuts.some(c=>c.minutes==null))problems.push('قطعات، خروجی و زمان برش')
 if(![x.qc,x.wrap,x.dispatch].every(int))problems.push('زمان اضافی کنترل کیفیت، بسته‌بندی و ارسال')
 const size=x.basis==='ست'?x.size:1
 if(!pos(size)||x.qty%size)problems.push('اندازه بسته و تعداد سازگار با بسته کامل')
 const args={...x}
 if(!clean(args.due))delete args.due
 const extra=[x.qc,x.wrap,x.dispatch]
 if(!x.cutIncluded)extra.push(...cuts.map(c=>c.minutes))
 const timed=extra.every(int)&&int(x.setup)
 if(timed)args.setup=x.setup+extra.reduce((a,b)=>a+b,0)
 const r=estimate(args)
 if(!r.deadline||!r.time&&r.rate!==0)problems.push(r.reason||'موعد شمسی')
 const available=!t.conflict&&timed&&r.deadline&&pos(size)?Math.floor(r.deadline.available/size)*size:null
 const state=problems.length?'داده کافی نیست':available<x.qty?'تا موعد نمی‌رسد':'شدنی تا موعد'
 let alternative=null
 const to=t.stages.find(s=>s.name===r.bottleneck),person=clean(x.move)
 const from=t.stages.find(s=>s.people.includes(person))
 if(t.valid&&x.moveOK&&from&&to&&from!==to&&from.people.length>1&&int(x.afterFrom)&&int(x.afterTo)&&x.afterFrom<=from.rate&&x.afterTo>to.rate){
  const steps=x.steps.map(s=>({...s,rate:s.name===from.name?x.afterFrom:s.name===to.name?x.afterTo:s.rate}))
  const next=estimate({...args,steps,mode:'plan'})
  if(next.ceiling>r.ceiling&&next.time&&r.time&&next.time.days<=r.time.days)
   alternative={from,to,person,next}
 }
 return {r,materials,cuts,t,problems,state,available,alternative,timed}
}
// Fixed order amounts in one currency. Packing is already in the production cost.
export function price(x,r){
 if(!pos(x.qty)||!['ریال','تومان'].includes(x.currency)||![x.freight,x.discount,x.tax].every(int))return null
 const manual=x.pricing==='manual'
 let unit
 if(manual){
  if(!int(x.manual))return null
  unit=x.manual
 }else{
  if(!x.costOK||!r.cost||r.cost.currency!==x.currency||!num(x.profit)||!['markup','margin'].includes(x.pricing))return null
  if(x.pricing==='margin'&&x.profit>=100)return null
  unit=Math.ceil(round(x.pricing==='margin'?r.cost.unit/(1-x.profit/100):r.cost.unit*(1+x.profit/100)))
 }
 if(x.discount>unit*x.qty+x.freight)return null
 const total=unit*x.qty+x.freight-x.discount+x.tax
 if(!Number.isSafeInteger(total))return null
 return {manual,base:unit,total,unit:total/x.qty}
}
export function customerText(product,x,p,plan,today=jalali()){
 if(!p||!parseDate(x.validUntil)||parseDate(x.validUntil)<parseDate(today))return ''
 const fa=n=>n.toLocaleString('fa-IR',{maximumFractionDigits:4})
 const delivery=plan.state==='شدنی تا موعد'&&plan.r.time?'برآورد مشروط تحویل '+plan.r.time.finish:'تحویل مشروط به تأیید ظرفیت و تأمین'
 return ['پیشنهاد قیمت غیرقطعی · '+today,'اعتبار تا '+jalali(parseDate(x.validUntil)),product.name+' · '+fa(x.qty)+' '+product.basis,
  'بهای نهایی هر '+product.basis+(Number.isInteger(p.unit)?' ':' (تقریبی) ')+fa(p.unit)+' '+x.currency,
  'مبلغ کل '+fa(p.total)+' '+x.currency,delivery].join('\n')
}