import {readCatalog,publicCatalog} from '../utils/catalog-control'
import {CheckoutSpecification,OrderFactory,OrderSqlBuilder} from '../domain/checkout'
export default defineEventHandler(async event=>{
 const user=await currentUser(event)
 if(!user)throw createError({statusCode:401,statusMessage:'ابتدا وارد شوید'})
 const body=await readBody(event),items=body?.items
 if(!CheckoutSpecification.validItems(items))throw createError({statusCode:400,statusMessage:'اقلام نامعتبر'})
 const catalog=new Map(publicCatalog(await readCatalog(getDB(event))).filter(p=>p.orderable).map(p=>[p.id,p]))
 if(!CheckoutSpecification.allOrderable(items,catalog))throw createError({statusCode:400,statusMessage:'کالا در فهرست فروش فعال نیست'})
 const db=getDB(event),order=OrderFactory.pending(crypto.randomUUID())
 const queries=OrderSqlBuilder.createStatements(db,order,user.id,items,catalog)
 await db.batch(queries);setResponseStatus(event,201);return order
})
