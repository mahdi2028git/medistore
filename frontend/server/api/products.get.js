import {sabaGoods} from '../utils/saba-goods'
export default defineEventHandler(async event=>{
 const {results}=await getDB(event).prepare('SELECT id,price_rial FROM products').all()
 const prices=new Map(results.map(x=>[x.id,x.price_rial]))
 return sabaGoods.map(p=>({...p,price_rial:prices.get(p.id)??null}))
})
