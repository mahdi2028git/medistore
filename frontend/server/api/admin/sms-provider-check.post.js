import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {smsRuntime} from '../../utils/customer-otp-event.js'
import {smsIrCreditProbe} from '../../utils/customer-otp-core.js'
export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event,true)
 const config=smsRuntime(event)
 if(!config)throw createError({statusCode:503,statusMessage:'ارسال پیامک هنوز فعال نیست.'})
 // Fixed read-only provider GET, no recipient or caller-supplied target.
 return smsIrCreditProbe(config)
})
