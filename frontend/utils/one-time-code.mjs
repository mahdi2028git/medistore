// Native OS autofill uses autocomplete=one-time-code even where WebOTP is absent.
// WebOTP only returns origin-bound messages recognized by the browser; never read SMS inbox.
export function beginWebOtp({navigator,secure,OtpCredential,accept}){
 if(!secure||!OtpCredential||typeof navigator?.credentials?.get!=='function'||typeof AbortController==='undefined')return ()=>{}
 const controller=new AbortController()
 try{
  Promise.resolve(navigator.credentials.get({otp:{transport:['sms']},signal:controller.signal})).then(value=>{
   const code=value?.code
   if(!controller.signal.aborted&&typeof code==='string'&&/^\d{6}$/.test(code))accept(code)
  }).catch(()=>{})
 }catch{}
 return ()=>controller.abort()
}
