const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const html=fs.readFileSync('tools/saba-production-planner.html','utf8')
const match=html.match(/<script>\(\(\) => \{[\s\S]*?const key = 'saba-production-orders-v1';[\s\S]*?<\/script>/)
assert.ok(match,'Saba offline order widget exists')
const script=match[0].slice('<script>'.length,-'</script>'.length)
function environment(stored){
 const map=new Map(stored===undefined?[]:[['saba-production-orders-v1',stored]])
 const nodes={
  productionOrders:{children:[],textContent:'',replaceChildren(fragment){this.children=fragment.children}},
  productionSubmit:{onclick:null},
  product:{value:'3040014',selectedOptions:[{text:'شان دولایه'}]},
  qty:{value:'5',checkValidity(){return true}},
  work:{selectedOptions:[{text:'کارگاه ۱'}]},
  rows:{innerText:'پارچه و بسته‌بندی'},
  productionStatus:{textContent:''}
 }
 const document={
  getElementById:id=>nodes[id],
  createDocumentFragment:()=>({children:[],append(row){this.children.push(row)}}),
  createElement:()=>({textContent:''})
 }
 const localStorage={getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value)}
 vm.runInNewContext(script,{document,localStorage,Date,JSON,Number,Array})
 return {nodes,map}
}
test('local orders retain the original storage key and fields',()=>{
 const e=environment()
 e.nodes.productionSubmit.onclick()
 const value=JSON.parse(e.map.get('saba-production-orders-v1'))
 assert.equal(value.length,1)
 assert.equal(value[0].qty,5)
 assert.equal(value[0].code,'3040014')
 assert.equal(value[0].materials,'پارچه و بسته‌بندی')
 assert.equal(e.nodes.productionOrders.children.length,1)
 assert.match(e.nodes.productionStatus.textContent,/ذخیره/)
})
test('older or corrupted storage does not crash the offline calculator',()=>{
 for(const v of ['{invalid','{"unexpected":true}','null']){
  const e=environment(v)
  assert.equal(e.nodes.productionOrders.textContent,'هنوز سفارشی ثبت نشده است.')
  e.nodes.productionSubmit.onclick()
  assert.equal(JSON.parse(e.map.get('saba-production-orders-v1')).length,1)
 }
})
test('several orders are rendered newest first using one DOM fragment',()=>{
 const e=environment()
 e.nodes.productionSubmit.onclick()
 e.nodes.qty.value='7'
 e.nodes.productionSubmit.onclick()
 assert.equal(e.nodes.productionOrders.children.length,2)
 assert.match(e.nodes.productionOrders.children[0].textContent,/7 عدد/)
 assert.match(e.nodes.productionOrders.children[1].textContent,/5 عدد/)
})
