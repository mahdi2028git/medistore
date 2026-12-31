export default defineEventHandler(async event=>{
 const service=event.context.cloudflare?.env?.STOREFRONT
 let ids:number[]=[]
 try{
  const r=service?await service.fetch(new Request('https://meditoos.ir/api/products')):await fetch('https://meditoos.ir/api/products',{signal:AbortSignal.timeout(8000)})
  if(r.ok){const products=await r.json();if(Array.isArray(products))ids=products.map(p=>p.id).filter(id=>Number.isSafeInteger(id)&&id>0)}
 }catch{}
 setHeader(event,'Content-Type','application/xml; charset=utf-8')
 return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['https://en.meditoos.ir/',...ids.map(id=>'https://en.meditoos.ir/products/'+id)].map(url=>'<url><loc>'+url+'</loc></url>').join('')+'</urlset>'
})