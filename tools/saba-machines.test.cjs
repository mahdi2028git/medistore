const assert=require('node:assert/strict')
const els={},E=id=>els[id]??={value:''},fmt=String,db={},localStorage={getItem:k=>db[k]}
E('mextra').dataset={};E('mextra').replaceChildren=()=>{}
const h=require('node:fs').readFileSync('tools/saba-production-planner.html','utf8')
const source=h.slice(h.indexOf('const machineKey'),h.indexOf('function row(m,i)'))+h.slice(h.indexOf('function machinePlan'),h.indexOf('function plan()'))
const {machineKey,machines,machinePlan}=new Function('E','fmt','localStorage',source+';return {machineKey,machines,machinePlan}')(E,fmt,localStorage)
E('timeelastic').value=3;E('shifthours').value=8
function run(w=0){machinePlan(w,960,[],[false,false,true],false);return E('sewplan').textContent}
assert.match(run(),/کش‌دوز · 3 روز/)
let a=machines(0)
function save(){db[machineKey+0]=JSON.stringify(a)}
a[2].bad=1;save();assert.match(run(),/کش‌دوز · 6 روز/)
a[2].stop=1;save();assert.match(run(),/بدون دستگاه فعال/)
a[2].stop=0;a[2].hours=4;save();assert.match(run(),/کش‌دوز · 12 روز/)
assert.match(run(1),/تعداد ثبت نشده/)
console.log('5 machine tests passed')