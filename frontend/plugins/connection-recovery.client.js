export default defineNuxtPlugin(app=>{
 app.hook('app:mounted',()=>window.__meditoosRecovery?.mounted())
 app.hook('app:chunkError',()=>window.__meditoosRecovery?.chunk())
 app.hook('page:finish',()=>window.__meditoosRecovery?.recovered())
})
