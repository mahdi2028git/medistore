<script setup>
import {postCustomerAuth,customerAuthNext} from '../shared/customer-landing.mjs'
import {workshopLoginReturn} from '../shared/saba-workshop-login.mjs'
const props=defineProps({email:{type:String,required:true},online:{type:Boolean,default:true},panelMode:Boolean,autoSend:{type:Boolean,default:true}})
const emit=defineEmits(['busy-change','use-password','unavailable'])
const route=useRoute(),challenge=ref(''),code=ref(''),busy=ref(false),notice=ref(''),error=ref(''),retryAt=ref(0),expiresAt=ref(0),now=ref(Date.now())
const seconds=computed(()=>Math.max(0,Math.ceil((retryAt.value-now.value)/1000)))
const expired=computed(()=>!!challenge.value&&expiresAt.value<=now.value)
let timer
watch(busy,v=>emit('busy-change',v))
onMounted(()=>{timer=setInterval(()=>{now.value=Date.now()},1000);if(props.autoSend)void send()})
onUnmounted(()=>{clearInterval(timer);emit('busy-change',false)})
async function send(){
 if(busy.value||seconds.value||!props.online)return
 busy.value=true;notice.value='';error.value=''
 try{
  const result=await $fetch('/api/customer-email/auth-start',{method:'POST',body:{email:props.email},retry:0})
  if(!result?.challengeId)throw Error('challenge unavailable')
  challenge.value=result.challengeId;code.value='';now.value=Date.now();expiresAt.value=now.value+result.expiresIn*1000;retryAt.value=now.value+result.retryAfter*1000;notice.value='کد تأیید به ایمیل شما ارسال شد.'
 }catch(err){const status=err?.statusCode??err?.response?.status;if(status===429){now.value=Date.now();retryAt.value=now.value+60000}error.value=status===429?'لطفاً کمی بعد دوباره تلاش کنید.':'ارسال کد ایمیلی انجام نشد. دوباره تلاش کنید یا با رمز عبور وارد شوید.';if(!status||status>=500||status===403||status===429)emit('unavailable')}
 finally{busy.value=false}
}
async function verify(){
 if(!challenge.value||expired.value||busy.value||!props.online)return
 busy.value=true;error.value=''
 try{
  const result=await $fetch('/api/customer-email/auth-finish',{method:'POST',body:{email:props.email,challengeId:challenge.value,code:code.value},retry:0})
  const me=await $fetch('/api/me',{cache:'no-store',retry:0})
  if(!result?.user||me?.id!==result.user.id)throw Error('session not confirmed')
  code.value='';window.location.assign(workshopLoginReturn(route.query)||postCustomerAuth(customerAuthNext(route.query.next,props.panelMode)))
 }catch(err){const status=err?.statusCode??err?.response?.status;error.value=status===409?'با روش قبلی حساب وارد شوید و سپس ایمیل را تأیید کنید.':status===400?'کد تأیید نامعتبر یا منقضی است.':'ورود انجام نشد. دوباره تلاش کنید.'}
 finally{busy.value=false}
}
</script>
<template>
 <section class="email-code-entry" aria-label="ورود با کد ایمیل">
  <form v-if="challenge" @submit.prevent="verify"><label>کد شش‌رقمی ایمیل<input v-model.trim="code" dir="ltr" autocomplete="one-time-code" inputmode="numeric" minlength="6" maxlength="6" required :disabled="busy"></label><p v-if="expired">مهلت کد پایان یافته است.</p><button :disabled="busy||expired||!online">{{busy?'در حال بررسی…':'تأیید و ورود'}}</button></form>
  <button type="button" class="secondary" :disabled="busy||!!seconds||!online" @click="send">{{busy?'در حال ارسال…':seconds?'ارسال مجدد تا '+seconds.toLocaleString('fa-IR')+' ثانیه':challenge?'ارسال دوباره کد':'دریافت کد تأیید'}}</button>
  <p v-if="notice" role="status">{{notice}}</p><p v-if="error" role="alert">{{error}}</p>
  <button type="button" class="secondary" :disabled="busy" @click="emit('use-password')">ورود با رمز عبور</button>
 </section>
</template>
<style scoped>
.email-code-entry{display:grid;gap:8px;margin:12px 0}.email-code-entry form,.email-code-entry label{display:grid;gap:8px}.email-code-entry input{min-height:44px;width:100%;box-sizing:border-box}.email-code-entry [role=alert]{color:#a03928}.email-code-entry p{font-size:13px;line-height:1.75}
</style>
