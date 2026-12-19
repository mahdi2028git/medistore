// Visual guide only. No production events, storage or requests.
export function routeFor(p,confirmed=[]){
 const name=p.name,code=String(p.code),two=p.shop===2
 const clothing=two&&(/^41[01]\d{4}$/.test(code)&&/^(پیراهن شیردهی|لباس زنانه|لباس مردانه)/.test(name)||/^412\d{4}$/.test(code)&&/^لباس بیمار (زنانه|مردانه)/.test(name))
 const roll=two&&/^310\d{4}$/.test(code)&&/^رول ملحفه /.test(name)
 const bag=two&&/^420\d{4}$/.test(code)&&/^کیف /.test(name)
 const entered=confirmed.map(s=>s.trim())
 if(entered.length>=2&&entered.every(Boolean)&&entered[0]==='برش'&&
    (!roll||entered.join('|')==='برش|رول‌کردن')&&
    !entered.some(n=>/دکمه/.test(n)&&(!clothing||n!=='دوخت و دکمه‌زنی'))&&
    !(clothing&&(!entered.includes('دوخت و دکمه‌زنی')||entered.includes('دوخت'))))
  return {stages:entered,source:'مسیر تأییدشده در همین برآورد'}
 const stages=roll?['برش','رول‌کردن']:clothing?['برش','دوخت و دکمه‌زنی','اتو','بسته‌بندی']:bag?['برش','دوخت','بسته‌بندی']:[]
 return {stages,source:'طبق شرح فرایند کارگاه صبا'}
}
const art={
 cut:'<g class="swing"><circle cx="174" cy="61" r="13"/><path d="M185 69L259 125"/></g><g class="swing reverse"><circle cx="215" cy="45" r="13"/><path d="M210 58L200 139"/></g><circle cx="204" cy="84" r="5" fill="#fcb766"/>',
 stitch:'<path fill="#5aaead" d="M135 145V44Q135 28 151 28H256Q269 28 269 45V74H225V60H175V145Z"/><circle cx="159" cy="53" r="11" fill="#ffdb93"/><path d="M170 26V12H196V26" fill="#ffdb93"/><path class="needle" d="M246 76V115"/><path d="M135 145H275"/>',
 roll:'<path fill="#d7f6eb" d="M132 68L233 39Q290 49 262 113L160 144Z"/><g class="spin"><ellipse cx="152" cy="105" rx="33" ry="40" fill="#fff"/><path d="M148 105q7-13 14 1q0 20-16 15q-24-16 0-40"/></g>',
 iron:'<g class="slide"><path fill="#64b6ae" d="M138 109L173 61H254L267 109Z"/><path d="M175 61Q193 15 238 61M134 113H273"/></g>',
 qc:'<g class="slide"><circle cx="190" cy="71" r="36" fill="#fff"/><path d="M216 98L248 127M173 72L186 84L208 59"/></g>',
 pack:'<path fill="#edb976" d="M146 76H254V146H146Z"/><path d="M199 76V146"/><path class="flap" fill="#ffe3ae" d="M146 76L130 42H240L254 76Z"/><path d="M215 106l8 8 17-19"/>',
 other:'<path d="M123 69H277M123 101H277"/><circle class="slide" cx="190" cy="83" r="24" fill="#8bd5bc"/>'
}
const kind=s=>/برش/.test(s)?'cut':/رول/.test(s)?'roll':/اتو/.test(s)?'iron':/کنترل|بازرسی/.test(s)?'qc':/بسته/.test(s)?'pack':/دوخت|دوز|زیگ|سردوز|راسته/.test(s)?'stitch':'other'
export function film(host,p,read){
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 host.innerHTML=`<style>
 .lineGuide{background:#f0f8f5;margin-block:12px;border:1px solid #bedbd2}
 .lineGuide svg{display:block;width:100%;max-width:530px;margin:auto}
 .lineGuide h3{text-align:center;font-size:21px;margin:8px}
 .lineGuide .track{display:flex;flex-wrap:wrap;gap:6px}
 .lineGuide button[aria-current=true]{background:#145854;color:white}
 .lineGuide progress{width:100%;accent-color:#147268}
 .lineGuide .cloth{animation:carry 3.2s ease-in-out both}
 .lineGuide .swing{transform-origin:204px 84px;animation:snip .6s alternate infinite}
 .lineGuide .reverse{animation-direction:alternate-reverse}
 .lineGuide .needle{animation:sew .18s alternate infinite}
 .lineGuide .spin{transform-origin:152px 105px;animation:turn 2s linear infinite}
 .lineGuide .slide{animation:glide 1s alternate infinite}
 .lineGuide .flap{transform-origin:200px 76px;animation:closeBox 3.2s both}
 .lineGuide.paused *{animation-play-state:paused!important}
 @keyframes carry{0%{transform:translateX(270px)}32%{transform:translateX(30px)}70%{transform:translateX(-20px)}100%{transform:translateX(-270px)}}
 @keyframes snip{to{transform:rotate(23deg)}}
 @keyframes sew{to{transform:translateY(17px)}}
 @keyframes turn{to{transform:rotate(360deg)}}
 @keyframes glide{from{transform:translateX(-30px)}to{transform:translateX(32px)}}
 @keyframes closeBox{60%{transform:scaleY(1)}82%,100%{transform:scaleY(-1)}}
 @media(prefers-reduced-motion:reduce){.lineGuide *{animation:none!important}}
 </style><details class="lineGuide"><summary>مسیر ساخت · از برش تا آخرین ایستگاه</summary>
 <p class="note"></p><div class="screen">
 <div class="track"></div><h3></h3>
 <div class="scene"></div><progress max="1" value="0"></progress>
 <div class="bar"><button class="play"></button><button class="again pale">از ابتدا</button></div>
 </div></details>`
 const q=s=>host.querySelector(s),panel=q('details'),track=q('.track')
 let stages=[],i=0,t=0,frame=0,last=0,playing=false
 function pause(){
  playing=false;cancelAnimationFrame(frame);last=0;panel.classList.add('paused')
  q('.play').textContent=t>=3200?'پخش دوباره':'پخش'
 }
 function paint(){
  const name=stages[i],type=kind(name),end=i===stages.length-1
  q('h3').textContent=(i+1).toLocaleString('fa-IR')+' از '+stages.length.toLocaleString('fa-IR')+' · '+(type==='cut'?'برشکار · ':'')+name
  Array.from(track.children).forEach((b,n)=>b.setAttribute('aria-current',String(i===n)))
  const fabric=(type==='iron'||type==='qc'||type==='pack')&&!/^کیف|^رول/.test(p.name)?'<path d="M167 96L187 84Q198 102 213 84L233 96L252 115L232 129L220 118V147H177V118L163 128L148 114Z"/>':'<path d="M126 121H274L263 145H116Z"/><path stroke-dasharray="5 6" d="M135 132H248"/>'
  q('.scene').innerHTML='<svg aria-hidden="true" viewBox="0 0 400 185" fill="none" stroke="#194754" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><rect x="12" y="150" width="376" height="22" rx="11" fill="#c6dedb"/>'+Array.from({length:12},(_,k)=>'<circle cx="'+(24+k*32)+'" cy="161" r="5" fill="white"/>').join('')+'<g class="cloth" fill="#f3b56a">'+fabric+'</g>'+art[type]+(name.includes('دکمه')?'<g fill="white"><circle cx="188" cy="129" r="4"/><circle cx="207" cy="129" r="4"/></g>':'')+'</svg>'
  if(end)q('.cloth').style.animation='none'
  q('progress').value=i/stages.length
 }
 function tick(now){
  if(!playing||!host.isConnected||!panel.open)return pause()
  if(last)t+=Math.min(100,now-last)
  last=now
  q('progress').value=(i+Math.min(t/3200,1))/stages.length
  if(t>=3200){
   if(i===stages.length-1)return pause()
   i++;t=0;paint()
  }
  frame=requestAnimationFrame(tick)
 }
 function play(){
  if(reduce.matches||!stages.length)return
  if(t>=3200){i=t=0;paint()}
  playing=true;panel.classList.remove('paused');q('.play').textContent='مکث'
  frame=requestAnimationFrame(tick)
 }
 function refresh(){
  pause()
  if(!panel.open)return
  const route=routeFor(p,read())
  stages=route.stages;i=t=0
  q('.note').textContent=stages.length?route.source+' · '+p.name+' · نمایش آموزشی بدون ثبت تولید'+(kind(stages.at(-1))==='pack'?'':' · بسته‌بندی این مسیر تأیید نشده است.'):'مسیر این مدل هنوز ثبت نشده است. مراحل را به ترتیب از برش وارد و مسیر را تأیید کنید.'
  q('.screen').hidden=!stages.length
  if(!stages.length)return
  track.replaceChildren()
  stages.forEach((name,n)=>{
   const b=document.createElement('button')
   b.textContent=(n+1).toLocaleString('fa-IR')+' · '+name;b.className='pale'
   b.onclick=()=>{i=n;t=0;paint()}
   track.append(b)
  })
  q('.bar').hidden=reduce.matches
  paint();play()
 }
 q('.play').onclick=()=>playing?pause():play()
 q('.again').onclick=()=>{pause();i=t=0;paint();play()}
 panel.ontoggle=refresh
 return refresh
}