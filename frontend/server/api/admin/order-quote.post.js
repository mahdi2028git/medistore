import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {normalizeOrderQuote, insertQuoteSql} from '../../utils/order-quote.js'

export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event,true)
 const quote=normalizeOrderQuote(await readBody(event))
 if(!quote)throw createError({statusCode:400,statusMessage:'شماره درخواست، مبلغ ریالی یا مدت اعتبار معتبر نیست.'})
 const result=await getDB(event).prepare(insertQuoteSql).bind(quote.amountRial,quote.validDays,quote.id).run()
 if(result.meta.changes!==1)throw createError({statusCode:409,statusMessage:'درخواست تأیید نشده یا قبلاً مبلغ نهایی آن ثبت شده است.'})
 return {id:quote.id,amount_rial:quote.amountRial}
})
