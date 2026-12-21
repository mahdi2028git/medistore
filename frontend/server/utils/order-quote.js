export function normalizeOrderQuote(input) {
 if(!input || typeof input.id!=='string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.id))return null
 const {amountRial, validDays}=input
 if(!Number.isSafeInteger(amountRial)||amountRial<10||amountRial>1000000000000||amountRial%10!==0)return null
 if(!Number.isInteger(validDays)||validDays<1||validDays>30)return null
 return {id:input.id,amountRial,validDays}
}
export const insertQuoteSql = `INSERT INTO order_quotes(order_id,amount_rial,expires_at)
SELECT id,?,datetime('now','+'||?||' days') FROM orders WHERE id=? AND status='approved'
ON CONFLICT(order_id) DO NOTHING`
