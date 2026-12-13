export const channels = Object.freeze([
 {id:'torob',name:'ترب',site:'https://torob.com/',seller:'https://panel.torob.com/',mode:'معرفی کالا و مقایسه قیمت'},
 {id:'digikala',name:'دیجی‌کالا',site:'https://www.digikala.com/',seller:'https://seller.digikala.com/',mode:'بازارگاه و مدیریت سفارش'},
 {id:'basalam',name:'باسلام',site:'https://basalam.com/',seller:'https://vendor.basalam.com/',mode:'غرفه و مدیریت سفارش'},
 {id:'emalls',name:'ایمالز',site:'https://emalls.ir/',seller:'https://emalls.ir/ShopRequest/',mode:'معرفی کالا و مقایسه قیمت'}
])
export function validateChannel(body){
 const channel=channels.find(c=>c.id===body?.id)
 if(!channel||!['not_registered','pending','approved'].includes(body.stage))throw Error('وضعیت یا کانال نامعتبر')
 if(typeof body.profile_url!=='string'||body.profile_url.length>500)throw Error('نشانی نامعتبر')
 let url=body.profile_url.trim()
 if(url){
  const u=new URL(url),root=new URL(channel.site).hostname.replace(/^www\./,'')
  if(u.protocol!=='https:'||u.username||u.password||u.port||!(u.hostname===root||u.hostname==='www.'+root)||u.pathname==='/'||u.hash)throw Error('نشانی عمومی اختصاصی فروشگاه در همین بازارگاه لازم است')
  url=u.href
 }
 if(body.stage==='approved'&&!url)throw Error('نشانی اختصاصی فروشگاه لازم است')
 return {id:channel.id,stage:body.stage,profile_url:url}
}
export function channelRows(rows=[]){
 return channels.map(c=>{const r=rows.find(x=>x.id===c.id);return {...c,stage:r?.stage||'not_registered',profile_url:r?.profile_url||'',updated_at:r?.updated_at||null,connection:'not_connected'}})
}
