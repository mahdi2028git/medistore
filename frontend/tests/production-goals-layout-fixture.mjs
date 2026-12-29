import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href)
const source=readFileSync(new URL('../components/SabaTargetCalendarBoard.vue',import.meta.url),'utf8')
const css=source.split('<style scoped>')[1].split('</style>')[0]
const rows=Array.from({length:12},(_,i)=>`<button class="target-card tone-sea${i===1?' chosen':''}" aria-pressed="${i===1}"><span class="goal-identity"><strong class="target-name">${i%2?'ست گان کلاه شلوار بیمار آبی نفتی ۳۸ گرم':'شان دولایه ۱۰۰ × ۱۰۰ آبی نفتی ۳۸ گرم'}</strong><span class="target-meta"><bdi>${3040005+i}</bdi><span>عدد</span>${i===2?'<small class="advisory">هدف برنامه‌ای</small>':''}</span></span><span class="goal-metrics"><span class="goal-figure primary-figure"><small>هدف ماه</small><bdi>۱۹٬۴۰۰</bdi></span><span class="goal-figure primary-figure remaining-figure"><small>مانده</small><bdi>۱۳٬۸۴۰</bdi></span><span class="goal-figure secondary-figure"><small>ثبت‌شده</small><bdi>${i%2?'—':'۲٬۸۰۰'}</bdi></span><span class="goal-figure secondary-figure"><small>تخصیص</small><bdi>۲٬۷۶۰</bdi></span></span></button>`).join('')
const html=`<!DOCTYPE html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;width:100%;font-family:Tahoma,sans-serif}.prod{box-sizing:border-box;width:100%;max-width:1680px;padding-inline:clamp(8px,2vw,28px)}*{box-sizing:border-box}${css}</style><main class="prod"><section class="target-board"><div class="board-layout has-picker"><aside class="target-picker"><div class="picker-top"><div><h3>هدف‌های ماه</h3><p>کالا را انتخاب کنید تا تعداد قابل تخصیص نمایش داده شود.</p></div><span class="picker-count">۴۸ قلم</span></div><input placeholder="نام یا کد کالا"><div class="target-list">${rows}</div><small class="goal-legend">— تولید ثبت‌شده در دسترس نیست.</small></aside><div class="board-calendar"><div class="calendar-head">${['ش','ی','د','س','چ','پ','ج'].map(x=>'<span>'+x+'</span>').join('')}</div><div class="calendar-grid">${Array.from({length:28},(_,i)=>`<div class="calendar-cell"><button class="day-number">${i+1}</button></div>`).join('')}</div><section class="selected-day"><h3>محصولات تولیدی روز</h3></section></div></div></section></main></html>`
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']})
try{
 mkdirSync('layout-artifacts',{recursive:true})
 for(const width of [320,375,768,1024,1366,1680]){
  const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1})
  await page.setContent(html)
  const result=await page.evaluate(()=>({
   overflow:document.documentElement.scrollWidth>innerWidth,
   overflowFigures:[...document.querySelectorAll('.goal-figure')].filter(e=>e.scrollWidth>e.clientWidth+1).length,
   overlaps:[...document.querySelectorAll('.goal-figure')].filter(e=>{const a=e.querySelector('small').getBoundingClientRect(),b=e.querySelector('bdi').getBoundingClientRect();return Math.min(a.right,b.right)>Math.max(a.left,b.left)+1}).length,
   sidebar:document.querySelector('.target-picker').getBoundingClientRect().width,
   beside:Math.abs(document.querySelector('.target-picker').getBoundingClientRect().top-document.querySelector('.board-calendar').getBoundingClientRect().top)<2
  }))
  console.log(width,result)
  if([375,1366].includes(width))await page.screenshot({path:'layout-artifacts/goals-'+width+'.png'})
  assert.equal(result.overflow,false);assert.equal(result.overflowFigures,0);assert.equal(result.overlaps,0)
  assert.equal(result.beside,width>1100)
  await page.evaluate(()=>{document.querySelector('.target-picker').remove();document.querySelector('.board-layout').classList.remove('has-picker')});const full=await page.evaluate(()=>Math.abs(document.querySelector('.board-calendar').clientWidth-document.querySelector('.board-layout').clientWidth)<2);assert.equal(full,true)
  await page.close()
 }
}finally{await browser.close()}
