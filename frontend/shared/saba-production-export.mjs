import {zipSync,strToU8} from 'fflate'
import {monthDates,solar} from './saba-survey.mjs'
import {quantity,progressAsOf,isPlanningHoliday} from './saba-order-plan.mjs'
const same=(a,b)=>String(a.code)===String(b.code)&&a.unit===b.unit
const show=v=>v===null||v===undefined?'ثبت نشده':v
const total=xs=>{const values=xs.filter(x=>x!==null);return {value:values.length?values.reduce((a,b)=>a+b,0):null,complete:values.length>0&&values.length===xs.length,known:values.length}}
const state=(actual,target,complete)=>!complete||actual===null||target===null?'نامعلوم':actual<target?'عقب':actual>target?'جلو':'طبق برنامه'
const esc=x=>String(x??'').replace(/[<>&"']/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[k]))
export function productionExport({shop,month,start,calendar,closed=[],rows,result,asOf}){
 const dates=monthDates(start),through=solar(asOf),dateNow=through&&dates.includes(through)?through:null
 const monthRows=[['کارگاه','ماه','کد کالا','نام کالا','واحد','مبنای سفارش','هدف نهایی ماه','هدف برش آماده','وضعیت هدف برش','ذخیره برش ماه آینده','هدف سپری‌شده','تولید نهایی ثبت‌شده','اختلاف هدف سپری‌شده','وضعیت','روزهای ثبت‌شده','روزهای سپری‌شده','نرخ لازم تا پایان','ظرفیت نهایی','کسری ظرفیت','حداقل پیشنهادی','حداکثر برآوردی','شکاف تقاضا تا حداکثر','ماه دارای رسید']]
 const daily=[['تاریخ شمسی','وضعیت روز','کد کالا','نام کالا','واحد','هدف نهایی','نهایی تأییدشده','مانده هدف روز','هدف برش آماده','وضعیت هدف برش','برش ثبت‌شده','وضعیت نهایی']]
 const decade=[['دهه','کد کالا','نام کالا','واحد','روز برنامه','هدف نهایی دهه','هدف برش دهه','وضعیت هدف برش','هدف نهایی سپری‌شده','واقعی ثبت‌شده','اختلاف سپری‌شده','وضعیت','روز ثبت‌شده','روز سپری‌شده']]
 const notes=[['عنوان','اطلاعات'],['کارگاه',shop],['ماه',month],['گزارش تا',dateNow??'پیش از شروع ماه یا بدون تاریخ بررسی'],['تعداد روز کاری ماه',calendar.known?calendar.all.length:'نامعلوم'],['روزهای برنامه',calendar.known?calendar.days.length:'نامعلوم'],['مبنا','هدف موقت از میانگین ماه‌های دارای سفارش تولید در سه ماه قبل؛ ظرفیت برآوردی از رسید تولید مرتبط، نه تعهد قطعی.'],['واقعی','فقط شمارش نهایی تأییدشده سایت یا سرپرست در پیش‌نویس؛ روز بدون گزارش صفر نیست.'],['برش','معادل واحد کامل؛ اگر موجودی برش یا ذخیره نامعلوم است، هدف برش پیشنهادی برابر نیاز ناخالص تولید است. قطعات میانی مستقل‌اند.'],['واحد','عدد و ست جداگانه؛ اقلام داخل ست دوباره شمرده نمی‌شوند.'],['اختلاف','واقعی منهای هدف سپری‌شده؛ فقط در صورت کامل بودن اطلاعات.'],['صفر','فقط عدد ۰ ثبت‌شده به‌معنی تولید صفر است؛ ثبت نشده یعنی نامعلوم.']]
 for(const r of result){
  const row=rows.find(x=>same(x,r)),p=progressAsOf(r,dateNow)
  monthRows.push([shop,month,r.code,r.name,r.unit,r.demand.source,show(r.demand.target),show(r.cut??r.suggestedCut),r.cut!==null?'محاسبه‌شده':r.suggestedCut!==null?'پیشنهادی':'نامعلوم',show(r.buffer.carry),show(p.target),show(p.actual),show(p.variance),state(p.actual,p.target,p.complete),p.knownDays,p.elapsedDays,show(p.remainingRate),show(r.finishCapacity),show(r.finishShortfall),show(r.range?.minimum),show(r.range?.maximum),show(r.forecastGap),show(r.range?.monthCount)])
  for(const date of dates){
   const rec=r.byDay.find(d=>d.date===date),actual=dateNow&&date<=dateNow?quantity(row?.actual?.[date]?.finish):null,cut=dateNow&&date<=dateNow?quantity(row?.actual?.[date]?.cut):null,target=rec?.finish??null
   const label=isPlanningHoliday(date)?'تعطیل رسمی/هفتگی':closed.includes(date)?'تعطیل شرکت':calendar.days.includes(date)?'روز برنامه':'خارج از برنامه'
   daily.push([date,label,r.code,r.name,r.unit,show(target),show(actual),show(actual!==null&&target!==null?Math.max(0,target-actual):null),show(rec?.cut??rec?.cutSuggested),rec?.cut!=null?'محاسبه‌شده':rec?.cutSuggested!=null?'پیشنهادی':'نامعلوم',show(cut),state(actual,target,actual!==null&&target!==null)])
  }
  for(const d of r.decade){
   const elapsed=r.byDay.filter(x=>dateNow&&x.date<=dateNow&&Math.min(3,Math.ceil(Number(x.date.slice(-2))/10))===d.decade)
   const acts=total(elapsed.map(x=>x.actualFinish)),targets=total(elapsed.map(x=>x.finish)),complete=acts.complete&&targets.complete
   decade.push([d.decade,r.code,r.name,r.unit,d.days,show(d.finish),show(d.cut??d.cutSuggested),d.cut!==null?'محاسبه‌شده':d.cutSuggested!==null?'پیشنهادی':'نامعلوم',show(targets.value),show(acts.value),show(complete?acts.value-targets.value:null),state(acts.value,targets.value,complete),acts.known,elapsed.length])
  }
 }
 // The daily export is sorted by date then product rather than one long product block.
 daily.splice(1,daily.length-1,...daily.slice(1).sort((a,b)=>a[0].localeCompare(b[0])||String(a[2]).localeCompare(String(b[2]))))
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
