import {advisoryTargetSchedule} from './saba-drape-priority.mjs'
import {manualTargetSchedule} from './saba-product-targets.mjs'
import {monthDates,solar} from './saba-survey.mjs'
import {sabaWeekday} from './saba-period.mjs'
const show=v=>v==null?'ثبت نشده':v
// Build all periods from exactly the saved baseline, never historical forecasts
// or the separate customer-demand overlay. Planning-only rows are not actuals.
export function manualBaselineSheets({state,month,shop,today,assignedRows=[],assignmentKnown=true}={}){
 if(!state||!(state.revision>0)||state.month!==month||state.shop!==String(shop)||solar(month+'/01')!==month+'/01')throw Error('invalid baseline')
 const baseline=[...(state.rows??[]).map(r=>({...r,held:false})),...(state.heldTargets??[]).map(r=>({...r,held:true}))]
 const schedule=manualTargetSchedule(baseline,month,state.closed??[]),rows=schedule.rows.length?schedule.rows:baseline
 const dates=monthDates(month+'/01'),head=['کد کالا','نام کالا','واحد','هدف پایه','تولید ثبت‌شده','وضعیت']
 const actual=(r,from,to)=>{if(r.held)return null;const xs=(state.progressEvents??[]).filter(e=>e.code===r.code&&e.unit===r.unit&&e.date>=from&&e.date<=to&&e.date<=today&&Number.isSafeInteger(e.quantity)&&e.quantity>=0);return xs.length?xs.reduce((n,x)=>n+x.quantity,0):null}
 const line=(r,qty,from,to)=>[r.code,r.name,r.unit,show(qty),show(actual(r,from,to)),r.held?'هدف برنامه‌ای؛ کد فعال نیست':'هدف پایه']
 const amount=(r,from,to)=>schedule.known&&Array.isArray(r.byDay)?r.byDay.filter(d=>d.date>=from&&d.date<=to).reduce((n,d)=>n+d.qty,0):null
 const monthly=[head,...rows.map(r=>line(r,r.quantity,dates[0],dates.at(-1)))]
 const weekly=[['هفته از شنبه تا جمعه',...head]],decade=[['دهه',...head]],daily=[['تاریخ',...head]]
 if(schedule.known){
  let group=[];for(const date of dates){if(group.length&&sabaWeekday(month.replace('/','-'),Number(date.slice(-2)))===6){weekly.push(...rows.map(r=>[group[0]+' تا '+group.at(-1),...line(r,amount(r,group[0],group.at(-1)),group[0],group.at(-1))]));group=[]}group.push(date)}
  if(group.length)weekly.push(...rows.map(r=>[group[0]+' تا '+group.at(-1),...line(r,amount(r,group[0],group.at(-1)),group[0],group.at(-1))]))
  for(let n=1;n<=3;n++){const ds=dates.filter(d=>Math.min(3,Math.ceil(Number(d.slice(-2))/10))===n);if(ds.length)decade.push(...rows.map(r=>[n,...line(r,amount(r,ds[0],ds.at(-1)),ds[0],ds.at(-1))]))}
  // Baseline targets occur on working days only; off-plan actual stays in history.
  for(const date of schedule.days)daily.push(...rows.map(r=>[date,...line(r,amount(r,date,date),date,date)]))
 }
 const guides=[['اطلاعات','مقدار'],['کارگاه',String(shop)],['ماه',month],['نسخه هدف',state.revision],['هدف پایه','فقط فهرست ذخیره‌شده این ماه؛ سفارش‌های ویژه و نیاز مازاد جداگانه هستند.'],['روزهای کاری',schedule.known?schedule.days.length:'نامعلوم'],['ثبت واقعی','فقط ثبت قطعی موجود؛ نبود گزارش صفر نیست.'],['هدف برنامه‌ای','کد فعال نیست؛ برنامه پیشنهادی بدون ثبت یا سفارش.']]
 const sheets=[{name:'راهنما',rows:guides},{name:'اهداف ماهانه',rows:monthly},{name:'اهداف هفتگی',rows:weekly},{name:'اهداف دهه‌ها',rows:decade},{name:'اهداف روزانه',rows:daily}]
 const advisory=assignmentKnown?advisoryTargetSchedule({rows,days:schedule.known?schedule.days:null,today,month,shop,evidence:state.drapeEvidence,progressEvents:state.progressEvents,assignedRows}):null
 if(advisory?.rows.length){const plan=[['تاریخ','کد کالا','نام کالا','واحد','تعداد برنامه','نوع برنامه']];for(const r of advisory.rows){for(const d of r.byDay)if(d.qty>0)plan.push([d.date,r.code,r.name,r.unit,d.qty,d.assigned?'تخصیص ذخیره‌شده':r.held?'هدف برنامه‌ای':r.priority?'اولویت شان (برآورد گروه)':'پیشنهاد موازی'])}plan.splice(1,plan.length-1,...plan.slice(1).sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1])));sheets.push({name:'برنامه اجرایی پیشنهادی',rows:plan});if(advisory.drape){const p=advisory.drape;guides.push(['اولویت شان',p.evidence.daily+' عدد در روز از '+p.evidence.days+' روز کاری ثبت‌شده '+p.evidence.month+'؛ ظرفیت مشترک یا موجودی آزاد تضمین نشده است.'])}if(advisory.conflict)guides.push(['برنامه پیشنهادی','بعضی تخصیص‌های ذخیره‌شده نیازمند بررسی هستند.'])}
 return sheets
}
