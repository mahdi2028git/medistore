// HTML is tied to the current hashed client chunks. Static assets keep their own cache policy.
export default defineNitroPlugin(app=>{
 app.hooks.hook('render:response',(response,{event})=>{
  const headers=response.headers??{}
  const type=Object.entries(headers).find(([name])=>name.toLowerCase()==='content-type')?.[1]??getResponseHeader(event,'content-type')
  if(typeof type==='string'&&type.toLowerCase().includes('text/html')){
   response.headers={...headers,'cache-control':'private, no-store'}
   setHeader(event,'Cache-Control','private, no-store')
  }
 })
})
