export default defineEventHandler(async event => {const {results}=await getDB(event).prepare('SELECT id,name,price_rial FROM products ORDER BY id LIMIT 100').all();return results})
