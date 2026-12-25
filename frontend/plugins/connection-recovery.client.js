export default defineNuxtPlugin(app=>{
 let ready=false
 app.hook('app:mounted',()=>{ready=true;window.__meditoosRecovery?.mounted()})
 app.hook('app:chunkError',()=>window.__meditoosRecovery?.chunk())
 app.hook('page:finish',()=>{if(ready)window.__meditoosRecovery?.recovered()})
})
