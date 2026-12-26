import {createHmac,randomInt,randomUUID,timingSafeEqual} from 'node:crypto'
const DIGITS='۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'
export const EMAIL_OTP_ATTEMPTS=5
export const EMAIL_OTP_TTL=900
export function normalizeEmailCode(value){
 if(typeof value!=='string'||value.length>20)return ''
 const code=value.trim().replace(/[۰-۹٠-٩]/g,c=>String(DIGITS.indexOf(c)%10))
 return /^\d{6}$/.test(code)?code:''
}
export const validEmailPepper=pepper=>typeof pepper==='string'&&/^[a-f0-9]{64}$/i.test(pepper)
export const newEmailCode=()=>({id:randomUUID(),code:String(randomInt(1000000)).padStart(6,'0')})
export function emailCodeDigest(pepper,purpose,userId,email,challengeId,code,baseEmail=''){
 if(!validEmailPepper(pepper))throw Error('Email code unavailable')
 return createHmac('sha256',Buffer.from(pepper,'hex')).update(JSON.stringify(['meditoos-email-otp-v2',purpose,userId,email,baseEmail,challengeId,code])).digest('hex')
}
export function matchesEmailCode(expected,actual){
 return typeof expected==='string'&&typeof actual==='string'&&/^[a-f0-9]{64}$/.test(expected)&&/^[a-f0-9]{64}$/.test(actual)&&timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(actual,'hex'))
}

// Static branded HTML alternative; only a validated ASCII numeric OTP is interpolated.
export function emailCodeHtml(purpose,code){
 if(typeof code!=='string'||!/^[0-9]{6}$/.test(code))return undefined
 const title=purpose==='reset'?'بازیابی رمز مدیتوس':purpose==='auth'?'کد ورود مدیتوس':'تأیید ایمیل مدیتوس'
 return '<!doctype html><html lang="fa" dir="rtl"><body style="margin:0;padding:24px;background:#f4f8f8;color:#173c42;font-family:Tahoma,Arial,sans-serif"><div style="max-width:480px;margin:auto;background:#fff;border:1px solid #d5e5e8;border-radius:12px;padding:24px"><h2 style="margin:0 0 16px">'+title+'</h2><p>کد تأیید شما:</p><div dir="ltr" style="text-align:center;direction:ltr;unicode-bidi:isolate;background:#eef5f5;border:1px solid #c8dfe0;border-radius:8px;padding:20px;font:bold 36px monospace;letter-spacing:4px;user-select:all;color:#163d42">'+code+'</div><p style="font-size:14px;line-height:1.9">کد را در مدیتوس وارد کنید. این کد تا ۱۵ دقیقه معتبر است. اگر این درخواست را ثبت نکرده‌اید، پیام را نادیده بگیرید.</p></div></body></html>'
}
