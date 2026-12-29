// Workshop 1 / 2 in the Saba workshop brief, Workshop1.xlsx and the line 2 cost workbook.
// A prefix alone never admits a product. No catalog writes, prices or stock.
const normalize=x=>String(x??'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\s+/g,' ').trim()
const families=[
 ['301','گان ها',/^گان (بیمار|جراح|اسلیو)/,1],
 ['302','شلوارها',/^شلوار (بیمار|اسلیو|بزرگ بیمار)/,1],
 ['303','کلاه ها',/^کلاه (بیمار|جراح)/,1],
 ['304','شان ها',/^شان /,1],
 ['305','روبالشتی ها',/^روبالشتی /,1],
 ['306','ملحفه',/^ملحفه /,1],
 ['309','دستپوش',/^دستپوش بیمار/,1],
 ['311','محصولات اسپان (سایر)',/^کاور توالت /,1],
 ['401','ست گان ها',/^ست گان /,1],
 ['402','ست ملحفه ها',/^ست ملحفه /,1],
 ['410','البسه پارچه ای بیمار عرفان',/^(پیراهن شیردهی|لباس زنانه|لباس مردانه)/,2],
 ['411','البسه پارچه ای بیمار عرفان نیایش',/^(پیراهن شیردهی|لباس زنانه|لباس مردانه)/,2],
 ['412','البسه پارچه ای',/^لباس بیمار (زنانه|مردانه)/,2],
 ['420','کیف بیمار',/^کیف (بیمار|چرمی بیمار|ivf)/i,2],
 ['310','رول ملحفه',/^رول ملحفه .*عرض 60 طول 1\.8 /,2]
]
// Explicit crosswalk from Meditoos_23_Goods_Codes.xlsx to existing approved catalog IDs.
const links=new Map([["3010002",2078033],["3010027",2078046],["3020005",2078074],["3030003",2078084],["3040005",2078097],["3040001",2078103],["3040006",2078107],["3040007",2078110],["3040009",2078115],["3050001",2078798],["3060001",2078814],["4010001",2078834],["4010005",2078884],["4010018",2078890],["4010020",2078894],["4010022",2078895],["4010024",2078897],["4020002",2078915],["4020001",2078923],["3060005",2078929],["3040014",2079100],["3090004",2079172],["3010016",2079195]])
export function productionCodeForCatalogId(id){for(const [code,catalogId] of links)if(catalogId===id)return code;return null}
function classify(code,name,group,active,saleable){
 if(!group)return ['سابقهٔ بدون گروه',null]
 const prefix=code.slice(0,3)
 if(/^1\d{6}$/.test(code)||prefix==='901')return ['مواد و ملزومات',null]
 if(/^2\d{6}$/.test(code)||/^70[123]$/.test(prefix))return ['برش و اقلام میانی',null]
 if(/^(50\d|801)$/.test(prefix))return ['ملزومات و اموال',null]
 if(prefix==='601')return ['ضایعات',null]
 const rule=families.find(([p,g,re])=>prefix===p&&g===group&&re.test(name))
 const exactObserved=code==='4200007'&&group==='کیف بیمار'&&/^کیف چرمی هدیه افتتاحیه/.test(name)?2:code==='4300001'&&group==='کاورهای نایلونی'&&/^کاور کفش نایلونی/.test(name)?1:null
 const exactRoll=code==='3100002'&&group==='رول ملحفه'&&name==='رول ملحفه 16 گرم عرض 80 طول 20'
 if((!rule&&!exactRoll&&!exactObserved)||!/^\d{7}$/.test(code)||/1240\*120/.test(name))return ['نیازمند بررسی',null]
 if(!active)return ['غیرفعال',null]
 // Large patient trousers are explicitly in the shop 1 BOM despite the sales flag.
 if(!saleable&&code!=='3020013')return ['نیازمند بررسی',null]
 return ['محصول تولیدی',exactObserved??(exactRoll?2:rule[3])]
}
export function plannerCatalog(master,previous,approved){
 const records=new Map(), prior=new Map(previous.map(x=>[x.code,x]))
 const gtins=new Map(approved.filter(x=>x.registration_status==='approved').map(x=>[x.id,x]))
 function add(r,source){
  const code=String(r.code).trim(),name=normalize(r.name),group=normalize(r.group_name)
  if(!code||records.has(code))throw Error('Invalid goods key')
  const [kind,shop]=classify(code,name,group,r.active,r.saleable)
  const model=gtins.get(links.get(code))
  const old=normalize(prior.get(code)?.name)
  records.set(code,{code,name,group,kind,shop,source,active:!!r.active,saleable:!!r.saleable,unit:normalize(r.unit),
   basis:shop?(/^ست /.test(name)?'ست':'عدد'):null,
   alternate:source==='master'&&old&&old!==name?old:null,
   model:model?.name??null,gtin:model?.gtin??null})
 }
 for(const r of master)add(r,r.snapshot?'snapshot':'master')
 // The two packaging supply codes in the verified Mongo goods export that are absent
 // from D1 are also in the original Saba seed. Use only these explicit fallback rows.
 for(const code of ['1050015','1070006']){
  const old=prior.get(code)
  if(old&&!records.has(code))add({...old,group_name:old.group,active:true,saleable:true},'mongo')
 }
 return [...records.values()]
}
