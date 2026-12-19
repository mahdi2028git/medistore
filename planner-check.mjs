import {chromium} from 'playwright'
const base='https://meditoos.ir/dashboard/saba-production-planner/'
const browser=await chromium.launch({channel:'chrome'})
try{
const p=await browser.newPage({viewport:{width:360,height:820}})
for(const path of ['','?view=monthly']){
 await p.goto(base+path)
 console.log('PROBE',path,await p.evaluate(()=>JSON.stringify([document.title,document.documentElement.scrollWidth,[...document.querySelectorAll('select')].slice(0,24).map(e=>[e.id,e.options.length,e.options[0]?.text?.slice(0,18)]),[...document.querySelectorAll('h1,h2')].slice(0,8).map(x=>x.textContent.slice(0,38))])))
}
}finally{await browser.close()}
