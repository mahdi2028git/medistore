import {zipSync,strToU8} from 'fflate'
import {monthDates,solar} from './saba-survey.mjs'
import {quantity,isPlanningHoliday} from './saba-order-plan.mjs'
import {capacityBusinessStage,observedCapacityAt,observedPeriodCapacityAt} from './saba-observed-daily-capacity.mjs'
import {actualOnlyStageProducts} from './saba-production-period-summary.mjs'
const same=(a,b)=>String(a.code)===String(b.code)&&a.unit===b.unit
const show=v=>v===null||v===undefined?'ثبت نشده':v
const total=xs=>{const values=xs.filter(x=>x!==null);return {value:values.length?values.reduce((a,b)=>a+b,0):null,complete:values.length>0&&values.length===xs.length,known:values.length}}
const state=(actual,target,complete)=>!complete||actual===null||target===null?'نامعلوم':actual<target?'عقب':actual>target?'جلو':'طبق برنامه'
const esc=x=>String(x??'').replace(/[<>&"']/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[k]))
const stageLabel={cut:'برش',intermediate:'محصول نیمه‌ساخته',set:'ست',finished:'محصول ساخته‌شده',other:'سایر'}
const stages=Object.keys(stageLabel)
const planStage=(shop,unit)=>unit==='ست'?'set':String(shop)==='1'?'intermediate':'finished'
const numberKnown=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0
const addKnown=(a,b)=>numberKnown(b)?(a??0)+b:a
export function productionExport({shop,month,start,calendar,closed=[],rows,result,asOf,today=asOf,timeline=null,historyMonth=false}){
 const dates=monthDates(start),through=solar(asOf),dateNow=through&&dates.includes(through)?through:null
 const actualToday=solar(today)||dateNow
 const workingDays=calendar.known?dates.filter(date=>calendar.all?.includes(date)&&!isPlanningHoliday(date)&&!closed.includes(date)):[]
 const byDay=new Map(),key=(date,code,stage,unit)=>[date,String(code),stage,unit].join('|')
 const get=(date,code,name,stage,unit)=>{
  const k=key(date,code,stage,unit)
  if(!byDay.has(k))byDay.set(k,{date,code:String(code),name:name||String(code),stage,unit,goal:null,requested:null,actual:null,orders:new Set(),provisional:false})
  return byDay.get(k)
 }
 // Do not turn reconstructed historical forecasts into past goals.
 if(!historyMonth)for(const r of result)for(const date of workingDays){
  const rec=r.byDay.find(d=>d.date===date),stage=planStage(shop,r.unit),x=get(date,r.code,r.name,stage,r.unit)
  x.goal=rec?.finish??null;x.provisional=r.demand?.netConfirmed===false
  if(dateNow&&date<=dateNow){const row=rows.find(y=>same(y,r));x.actual=quantity(row?.actual?.[date]?.finish)}
 }
 const seen=new Set()
 for(const o of timeline?.historical?.orders??[]){
  if(!dates.includes(o.order_date)||!numberKnown(o.requested_quantity)||!o.event_id||seen.has(o.event_id))continue
  seen.add(o.event_id)
  const unit=o.final_equivalent===1?o.display_unit:o.source_unit,stage=capacityBusinessStage(shop,o.center_code,o.final_equivalent,unit)||'other'
  const x=get(o.order_date,o.product_code,o.product_name,stage,unit);x.requested=addKnown(x.requested,o.requested_quantity)
  if(o.order_number)x.orders.add(String(o.order_number))
 }
 for(const date of dates)if(dateNow&&date<=dateNow)for(const stage of stages){
  for(const a of actualOnlyStageProducts(timeline?.productionReports?.rows,stage,date,date,date)){
   const x=get(date,a.code,a.name,stage,a.unit);x.actual=a.quantity
  }
 }
 const data=[...byDay.values()].sort((a,b)=>a.date.localeCompare(b.date)||stages.indexOf(a.stage)-stages.indexOf(b.stage)||a.code.localeCompare(b.code))
 function rangeAt(r,date,scope=null){
  const model=(timeline?.observedCapacity?.ranges??[]).find(x=>x.code===r.code&&x.stage===r.stage&&x.unit===r.unit)
  return actualToday?(scope?observedPeriodCapacityAt(model,date,actualToday,month,scope):observedCapacityAt(model,date,actualToday)):null
 }
 const notes=[['عنوان','اطلاعات'],['کارگاه',shop],['ماه',month],['گزارش تا',dateNow??'بدون گزارش'],['روزهای کاری ماه',calendar.known?workingDays.length:'نامعلوم'],['روزهای برنامه',calendar.known?calendar.days.length:'نامعلوم'],['هدف',historyMonth?'هدف تاریخی ثبت نشده است.':'برنامه تأییدشده یا پیشنهادی، طبق وضعیت هر ردیف.'],['سفارش','مقدار درخواستی سفارش جدا از تولید ثبت‌شده نمایش داده می‌شود.'],['ظرفیت','کمترین و بیشترین تولید ثبت‌شده در سوابق قبل از تاریخ ردیف؛ ظرفیت ماه/دهه از مجموع دوره‌های قبلی دارای سابقه. پوشش داده ممکن است ناقص باشد.'],['تقویم','روزهای تعطیل هدف ندارند؛ سفارش و تولید واقعی ثبت‌شده در روز تعطیل همچنان نمایش داده می‌شود.'],['ثبت','عدد صفر فقط برای مقدار ثبت‌شده؛ ثبت نشده یعنی نامعلوم.']]
 const daily=[['تاریخ شمسی','مرحله','کد کالا','نام کالا','واحد','هدف روز','سفارش روز','تعداد ثبت‌شده','باقی‌مانده','حداقل ظرفیت تولید','حداکثر ظرفیت تولید','شماره سفارش','وضعیت هدف']]
 for(const r of data){
  const cap=rangeAt(r,r.date)
  daily.push([r.date,stageLabel[r.stage],r.code,r.name,r.unit,show(r.goal),show(r.requested),show(r.actual),show(numberKnown(r.goal)&&numberKnown(r.actual)?Math.max(0,r.goal-r.actual):null),show(cap?.minimum),show(cap?.maximum),[...r.orders].join('، '),r.goal===null?'هدف ثبت نشده':r.provisional?'پیشنهادی':'برنامه'])
 }
 function summarize(part,heading,date,scope){
  const groups=new Map()
  for(const r of part){
   const k=[r.stage,r.code,r.unit].join('|'),g=groups.get(k)||{stage:r.stage,code:r.code,name:r.name,unit:r.unit,goal:null,requested:null,actual:null,known:0,planned:0,covered:0,provisional:false}
   g.goal=addKnown(g.goal,r.goal);g.requested=addKnown(g.requested,r.requested);g.actual=addKnown(g.actual,r.actual);if(numberKnown(r.actual))g.known++;if(numberKnown(r.goal)){g.planned++;if(numberKnown(r.actual))g.covered++}
   g.provisional||=r.provisional;groups.set(k,g)
  }
  return [...groups.values()].map(g=>{const cap=rangeAt(g,date,scope);return [heading,stageLabel[g.stage],g.code,g.name,g.unit,show(g.goal),show(g.requested),show(g.actual),show(g.goal!==null&&g.actual!==null&&g.planned===g.covered?Math.max(0,g.goal-g.actual):null),show(cap?.minimum),show(cap?.maximum),g.goal===null?'هدف ثبت نشده':g.provisional?'پیشنهادی':'برنامه']})
 }
 const headings=['مرحله','کد کالا','نام کالا','واحد','هدف','سفارش','تعداد ثبت‌شده','باقی‌مانده','حداقل ظرفیت تولید','حداکثر ظرفیت تولید','وضعیت هدف']
 const monthRows=[['ماه',...headings],...summarize(data,month,dateNow||dates.at(-1),'month')]
 const decade=[['دهه',...headings]]
 for(let n=1;n<=3;n++){const part=data.filter(r=>Math.min(3,Math.ceil(Number(r.date.slice(-2))/10))===n),last=dates.filter(d=>Math.min(3,Math.ceil(Number(d.slice(-2))/10))===n).at(-1);decade.push(...summarize(part,n,dateNow&&dateNow<last?dateNow:last,String(n)))}
 return [{name:'راهنما',rows:notes},{name:'ماهانه',rows:monthRows},{name:'دهه ها',rows:decade},{name:'روزانه',rows:daily}]
}

const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const col=n=>{let s='';for(let i=n+1;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s}
function sheetXML(rows){
 const width=rows[0].length,last=col(width-1)
 const cells=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{const a=col(j)+(i+1),style=i===0?'1':'0';return typeof v==='number'&&Number.isFinite(v)?'<c r="'+a+'" s="'+style+'" t="n"><v>'+v+'</v></c>':'<c r="'+a+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>'}).join('')+'</row>').join('')
 const cols=rows[0].map((v,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(String(v).includes('نام کالا')||String(v)==='اطلاعات'?38:20)+'" customWidth="1"/>').join('')
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="'+ns+'"><dimension ref="A1:'+last+rows.length+'"/><sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+cols+'</cols><sheetData>'+cells+'</sheetData><autoFilter ref="A1:'+last+rows.length+'"/></worksheet>'
}
export function productionWorkbook(sheets){
 const files={},add=(name,text)=>files[name]=strToU8(text),pkg='http://schemas.openxmlformats.org/package/2006/relationships'
 add('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>')
 add('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>')
 add('xl/workbook.xml','<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><bookViews><workbookView/></bookViews><sheets>'+sheets.map((s,i)=>'<sheet name="'+esc(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>')
 add('xl/_rels/workbook.xml.rels','<?xml version="1.0"?><Relationships xmlns="'+pkg+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(sheets.length+1)+'" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>')
 add('xl/styles.xml','<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Tahoma"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Tahoma"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF176B63"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment horizontal="right" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')
 sheets.forEach((s,i)=>add('xl/worksheets/sheet'+(i+1)+'.xml',sheetXML(s.rows)))
 return zipSync(files)
}
export function printableProduction(sheets,shop,month){
 const table=s=>'<section><h2>'+esc(s.name)+'</h2><table><thead><tr>'+s.rows[0].map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+s.rows.slice(1).map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></section>'
 return '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>برنامه تولید صبا '+esc(month)+'</title><style>@page{size:A4 landscape;margin:10mm}body{font:10px Tahoma,Arial,sans-serif;color:#173b43;margin:15px}h1{font-size:20px;margin:0}h2{font-size:14px;color:#176b63;margin:14px 0 6px}table{width:100%;border-collapse:collapse;table-layout:auto;font-size:9px}thead{display:table-header-group}th{background:#176b63;color:#fff;print-color-adjust:exact}th,td{text-align:right;border:1px solid #c9dcd8;padding:4px;overflow-wrap:anywhere}tbody tr:nth-child(even){background:#f1f8f6}tr{break-inside:avoid}section+section{break-before:page}</style><body><h1>توسعه تجهیز صبا · برنامه تولید کارگاه '+esc(shop)+' · '+esc(month)+'</h1>'+sheets.map(table).join('')+'</body></html>'
}
