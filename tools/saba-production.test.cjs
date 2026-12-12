const assert=require('node:assert/strict');const h=require('node:fs').readFileSync('tools/saba-production-planner.html','utf8');const core=h.match(/function cuttingPlan[\s\S]*?(?=\nfunction cutcalc)/)[0];new Function('assert',core+"assert.equal(cuttingPlan(100,11.4,2,60,2,100,1300).output,108);assert.equal(cuttingPlan(100,11.4,2,60,2,100,1300).rolls,1);assert.equal(cuttingPlan(100,11.4,2,60,2,100,1),null);assert.equal(cuttingPlan(0,11.4,2,60,2,100,1300),null);assert.equal(cuttingPlan(100,11.4,2,60,2,0,1300),null);assert.equal(cuttingPlan(100,11.4,2,60,2,1,1300).runs,3);")(assert);console.log('6 unit tests passed');

const testQty=h.match(/function validProductionQty\(\)\{[^}]+\}/)[0];
const cases=[['',true,false],['0',true,false],['1.5',true,false],['-1',true,false],['7',true,true],['7',false,false],['9007199254740992',true,false]];
const fn=new Function('$',testQty+';return validProductionQty()');
for(const [value,valid,expected] of cases)assert.equal(fn(()=>({value,checkValidity:()=>valid})),expected);
console.log('7 quantity validation tests passed');
