import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const store=read('../components/Storefront.vue')
const email=read('../pages/email-access.vue')
const ref=value=>({value})
test('pilot recovery is discoverable but accurately labelled, never expands mail access',async()=>{
 const source=store.slice(store.indexOf('const emailAccessEnabled='),store.indexOf('const route=useRoute()'))
 for(const [status,expected] of [[{enabled:true,publicEnabled:false},[true,false]],[{enabled:true,publicEnabled:true},[true,true]],[{enabled:false,publicEnabled:true},[false,false]]]){
  let mounted
  const state=Function('ref','view','onMounted','$fetch',source+';return {emailAccessEnabled,emailAccessPublic}')(ref,'login',fn=>{mounted=fn},async()=>status)
  // Initial states must never advertise a feature before the availability check.
  assert.equal(state.emailAccessEnabled.value,false)
  assert.equal(state.emailAccessPublic.value,false)
  await mounted()
  assert.deepEqual([state.emailAccessEnabled.value,state.emailAccessPublic.value],expected)
 }
})
test('pilot recovery and customer verification have explicit entry links',()=>{
 assert.match(store,/v-if="emailAccessEnabled" class="page-link" :href="'\/email-access\?mode=reset&next='/)
 assert.match(store,/بازیابی آزمایشی با ایمیل/)
 assert.match(store,/emailAccessEnabled && user.email && user.role==='customer'/)
 assert.match(email,/فقط برای حساب آزمایشی مجاز/)
 assert.doesNotMatch(store,/if\(newSignup&&emailAccessPublic.value/)
 assert.match(store,/EmailOtpEntry v-if="identifierKind==='email'&&emailOtpEnabled&&!emailPasswordMode"/)
})
test('email completion preserves safe return path and strips fragment without losing query',async()=>{
 const script=email.slice(email.indexOf('const route=useRoute()'),email.indexOf('</script>'))
 for(const [raw,expected] of [['cart','cart'],['https://evil.example/','account'],[['orders'],'account']]){
  const calls=[],changes=[]
  const location={hash:'#purpose=reset&token='+'a'.repeat(64),pathname:'/email-access',search:'?mode=reset&next=cart'}
  const x=Function('ref','computed','useRoute','useFetch','status','location','history','onMounted','onBeforeUnmount','window','$fetch',script+';return {next,run,readLink,purpose,token,password,repeat,completed,message}')(
   ref,fn=>({get value(){return fn()}}),()=>({query:{next:raw,mode:'reset'}}),()=>{},ref({enabled:true}),location,{state:null,replaceState:(_s,_t,p)=>changes.push(p)},()=>{},()=>{},{},async(path,opt)=>calls.push([path,opt.body]))
  assert.equal(x.next,expected)
  x.readLink()
  assert.equal(x.purpose.value,'reset')
  assert.deepEqual(changes,['/email-access?mode=reset&next=cart'])
  x.password.value=x.repeat.value='12345678'
  await x.run('finish');assert.equal(calls.length,0);assert.match(x.message.value,/۹ تا ۱۲۸/)
  x.password.value=x.repeat.value='test-1234'
  await x.run('finish')
  assert.equal(x.completed.value,'reset')
  assert.equal(x.token.value,'')
  assert.equal(x.password.value,'')
  assert.deepEqual(calls.map(x=>x[0]),['/api/customer-email/finish'])
  assert.equal(calls[0][1].confirmPassword,'test-1234')
 }
})
test('cart changes are locked while submitting and missing reference keeps basket',async()=>{
 for(const re of [/کاهش تعداد" :disabled="busy\|\|p.quantity<=1"/,/v-model.number="p.quantity" :disabled="busy"/,/افزایش تعداد" :disabled="busy\|\|p.quantity>=1000"/,/:disabled="busy" @click="cart.splice\(i,1\)"/])assert.match(store,re)
 const source=store.slice(store.indexOf('let pendingOrder=null'),store.indexOf('const query=ref('))
 const data=new Map(),localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
 const cart=ref([{id:12,quantity:2}]),confirmedOrderId=ref(''),message=ref(''),busy=ref(false)
 let reply={},requests=[]
 const order=Function('user','cart','cartReady','busy','online','message','confirmedOrderId','localStorage','$fetch','crypto',source+';return order')(
  ref({id:1}),cart,ref(true),busy,ref(true),message,confirmedOrderId,localStorage,async(_p,options)=>{requests.push(options.body);return reply}, {randomUUID:()=> 'test-key'})
 await order()
 assert.equal(cart.value.length,1)
 assert.equal(confirmedOrderId.value,'')
 assert.ok(data.has('meditoos-pending-order'))
 reply={id:'request-123'}
 await order()
 assert.deepEqual(requests[0],requests[1])
 assert.equal(cart.value.length,0)
 assert.equal(confirmedOrderId.value,'request-123')
 assert.equal(data.has('meditoos-pending-order'),false)
})
