import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
const site='http://127.0.0.1:3000'
for(const width of [360,1280]){
 const p=await browser.newPage({viewport:{width,height:820}})
 p.setDefaultTimeout(7000)
 const calls=[]
 let enabled=false,user=null
 await p.route('**/*',r=>{
  const u=new URL(r.request().url()),path=u.pathname
  if(u.origin!==site)return r.abort()
  const reply=json=>r.fulfill({json})
  if(path==='/api/me')return reply(user)
  if(path==='/api/customer-email/status')return reply({enabled:true,publicEnabled:enabled})
  if(path==='/api/customer-sms/status')return reply({enabled,resetEnabled:enabled})
  if(r.request().method()==='GET')return r.continue()
  calls.push(path)
  if(path==='/api/register'||path==='/api/login'){
   user={role:'customer',id:1,name:'نمونه',email:'test@example.com'}
   return reply({user})
  }
  if(path.endsWith('sms/start'))return reply({challengeId:'test',expiresIn:300,retryAfter:60})
  if(path.endsWith('sms/verify'))return reply({reset:true})
  if(path.startsWith('/api/customer-email/'))return reply({ok:true})
  return r.abort()
 })
 const go=path=>p.goto(site+path,{waitUntil:'networkidle'})
 const click=t=>p.getByText(t,{exact:true}).first().click()
 const fill=(name,v)=>p.getByLabel(name,{exact:true}).first().fill(v)
 await go('/login')
 await click('رمز عبورم را فراموش کرده‌ام')
 await p.getByText('بازیابی خودکار',{exact:false}).waitFor()
 assert.equal(calls.length,0)
 enabled=true
 await go('/login')
 await click('ثبت نام')
 await fill('نام کامل','کاربر نمونه');await fill('ایمیل','test@example.com')
 await fill('رمز عبور','Example-pass-01');await fill('تکرار رمز عبور','Example-pass-01')
 await p.locator('#account form button[type=submit], #account form button:not([type])').first().click()
 await p.getByText('ادامه بدون تأیید').waitFor()
 user=null
 await go('/login')
 await click('رمز عبورم را فراموش کرده‌ام')
 await click('بازیابی با شمارهٔ متصل به حساب')
 await fill('شماره همراه','۰۹۱۲۳۴۵۶۷۸۹')
 await click('دریافت کد تأیید')
 await fill('کد شش‌رقمی','۱۲۳۴۵۶')
 await fill('رمز جدید','Example-pass-02');await fill('تکرار رمز جدید','Example-pass-03')
 await click('تغییر رمز');assert(!calls.includes('/api/customer-sms/verify'))
 await fill('تکرار رمز جدید','Example-pass-02');await click('تغییر رمز')
 await p.getByText('رمز تغییر کرد',{exact:false}).waitFor()
 await click('بازیابی با ایمیل تأییدشده')
 await fill('ایمیل حساب','test@example.com');await click('درخواست بازیابی رمز')
 await p.getByText('اگر بازیابی',{exact:false}).waitFor()
 if(width===360){await click('کد ایمیل را دارم');await fill('کد ایمیل','a'.repeat(64));await click('ادامه با کد ایمیل')}
 else {await p.goto(site+'/email-access?mode=reset#purpose=reset&token='+'a'.repeat(64));await p.locator('input[type=password]').first().waitFor()}
 assert(!p.url().includes('token='))
 await p.locator('input[type=password]').first().fill('Example-pass-03')
 await fill('تکرار رمز جدید','Example-pass-04');await click('ثبت رمز جدید')
 assert(!calls.includes('/api/customer-email/finish'))
 await fill('تکرار رمز جدید','Example-pass-03');await click('ثبت رمز جدید')
 await p.getByText('رمز تغییر کرد',{exact:false}).waitFor()
 await go('/login');await fill('ایمیل','test@example.com');await fill('رمز عبور','Example-pass-03')
 await p.locator('#account form button:not([type])').first().click()
 await p.waitForURL('**/account')
 assert.deepEqual(calls,['/api/register','/api/customer-sms/start','/api/customer-sms/verify','/api/customer-email/start','/api/customer-email/finish','/api/login'])
 console.log('PASSED',width,'mock registration, login, off state, SMS and email recovery')
 await p.close()
}
await browser.close()