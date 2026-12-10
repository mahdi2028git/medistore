import {sabaGoods} from '../utils/saba-goods'
import {registeredCatalog} from '../utils/registered-catalog'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','public, max-age=60')
 const {results}=await getDB(event).prepare('SELECT id,price_rial FROM products').all()
 const prices=new Map(results.map(x=>[x.id,x.price_rial]))
 return [...registeredCatalog,...sabaGoods].map(p=>({...p,price_rial:p.orderable?prices.get(p.id)??null:null}))
})
