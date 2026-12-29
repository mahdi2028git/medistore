// Refresh only while visible, online and eligible; back off on failure.
export function createVisibleLiveRefresh({refresh,enabled=()=>true,interval=90000,now=()=>Date.now(),random=Math.random,win=window,doc=document}){
 let timer=null,stopped=false,running=false,lastStart=-Infinity,failures=0
 const clear=()=>{if(timer!==null){win.clearTimeout(timer);timer=null}}
 const visible=()=>doc.visibilityState!=='hidden'&&win.navigator.onLine!==false
 const delay=()=>Math.min(600000,interval*2**Math.min(3,failures))*(0.9+random()*0.2)
 const schedule=()=>{clear();if(!stopped&&visible())timer=win.setTimeout(()=>void run(),delay())}
 async function run(){
  if(stopped||running||!visible())return
  clear()
  if(!enabled()||now()-lastStart<15000){schedule();return}
  running=true;lastStart=now()
  try{const result=await refresh();failures=result===false?failures+1:0}catch{failures++}finally{running=false;schedule()}
 }
 function wake(event){if(!visible()){clear();return}if(event?.type==='online'&&!running)lastStart=-Infinity;void run()}
 function start(){if(stopped)return;doc.addEventListener('visibilitychange',wake);win.addEventListener('focus',wake);win.addEventListener('online',wake);win.addEventListener('offline',wake);lastStart=now();schedule()}
 function stop(){stopped=true;clear();doc.removeEventListener('visibilitychange',wake);win.removeEventListener('focus',wake);win.removeEventListener('online',wake);win.removeEventListener('offline',wake)}
 return {start,stop,wake}
}
