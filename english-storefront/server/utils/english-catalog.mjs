import { productPhotoRegistry } from '../../../frontend/utils/storefront-product-media.mjs'
const origin='https://meditoos.ir'
const translations = Object.freeze({
  2078033:'Standard patient gown',2078046:'Sleeve-style patient gown',2078074:'Cuffed patient trousers',2078084:'Patient cap',
  2078097:'Double-layer drape, 100 × 100 cm',2078103:'Double-layer drape, 80 × 80 cm',2078107:'Double-layer drape, 150 × 160 cm',
  2078110:'Double-layer drape, 60 × 60 cm',2078115:'Double-layer drape, 120 × 120 cm',
  2078798:'Hospital pillowcase, 50 × 70 cm',2078814:'Fitted hospital sheet, 120 × 220 cm',
  2078834:'Patient gown, cap and trousers set',2078884:'Sleeve-style patient clothing set',2078890:'Newborn patient clothing set',
  2078894:'Children’s patient clothing set',2078895:'Teenage patient clothing set',2078897:'Nursing gown and cap set',
  2078915:'Fitted sheet and pillowcase set',2078923:'Flat sheet and pillowcase set',2078929:'Flat hospital sheet, 120 × 220 cm',
  2079100:'Fenestrated drape, 60 × 60 cm',2079172:'Protective sleeve cover',2079195:'Surgical gown'
})
const groups={'گان و ست بیمار':'Patient & surgical apparel','ملزومات پوششی':'Protective accessories','شان جراحی':'Surgical drapes','ملحفه و منسوجات':'Hospital textiles'}
const labels={'مدل':'Model','رنگ':'Colour','اندازه':'Size','جنس':'Material','وضعیت استریل':'Sterility','نوع مصرف':'Use','تعداد در بسته جزئی':'Items in inner pack','اجزای هر ست':'Pieces per set','وزن یا گرماژ درج‌شده':'Listed weight or grammage'}
const words={'کشدار':'Fitted','کش دار':'Fitted','بدون کش':'Flat','اسلیو':'Sleeve style','پرفوره':'Fenestrated','دو لایه':'Double layer','دولایه':'Double layer','تک لایه':'Single layer','تک‌لایه':'Single layer','ساده':'Standard','شیردهی':'Nursing','نوزاد':'Newborn','اطفال':'Children','نوجوان':'Teenage','آزاد':'One size','کوچک':'Small','متوسط':'Medium','بزرگ':'Large','غیراستریل':'Non-sterile','غیر استریل':'Non-sterile','یکبار مصرف':'Single-use','یک‌بارمصرف':'Single-use','یک بار مصرف':'Single-use','آبی نفتی':'Navy blue','آبی روشن':'Light blue','آبی':'Blue','سفید':'White','صورتی':'Pink','اسپان':'Spunbond','پلی استر':'Polyester','پنبه':'Cotton'}
export function englishValue(value) {
 return String(value??'').replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).split(/[،,]/).map(v=>{
   const s=v.trim();if(words[s])return words[s]
   return s.replace(/سانتی\s*متر|سانتی‌متر/g,'cm').replace(/میلی\s*متر|میلی‌متر/g,'mm').replace(/عدد/g,'pcs').replace(/گرم/g,'g').replace(/عرض/g,'Width').replace(/طول/g,'Length')
 }).filter(Boolean).join(', ')
}
export function translateCatalog(input) {
 if(!Array.isArray(input))throw Error('Invalid public catalog')
 return input.filter(p=>Number.isSafeInteger(p?.id)&&p.id>0&&typeof p.name==='string'&&p.name.trim()).map(p=>{
  const approved=productPhotoRegistry[p.id]
  const managed=typeof p.photo_url==='string'&&p.photo_url.startsWith('/api/product-photos/'+p.id+'?v=')&&/^[a-f0-9]{64}$/.test(p.photo_url.split('?v=')[1]||'')?p.photo_url:null
  const title=translations[p.id]||'Product '+p.id
  const specs=(Array.isArray(p.specs)?p.specs:[]).filter(s=>labels[s?.label]&&typeof s.value==='string').map(s=>({label:labels[s.label],value:englishValue(s.value)}))
  return {id:p.id,title,sourceName:p.name,translated:Boolean(translations[p.id]),category:groups[p.group]||'Other medical products',photo:managed?origin+managed:approved?origin+'/media/products/'+approved:null,
   orderable:p.orderable!==false,featured:!!p.featured,priceRial:Number.isSafeInteger(p.price_rial)&&p.price_rial>=0?p.price_rial:null,specs,
   originalUrl:origin+'/products/'+p.id}
 })
}
