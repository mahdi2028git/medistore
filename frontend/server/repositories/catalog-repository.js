// Repository: all catalogue reads use the same read-only batch and field order.
// Neither the storefront nor the admin panel changes the storage schema here.
export const CATALOG_READ_QUERIES=Object.freeze([
 'SELECT id,name,gtin,irc_code,ir_code,status FROM catalog_registration_updates',
 'SELECT product_id,visible,featured FROM catalog_visibility',
 'SELECT id,price_rial FROM products',
 'SELECT product_id,payload FROM catalog_product_profiles'
]);
export async function readCatalogTables(db){
 const responses=await db.batch(CATALOG_READ_QUERIES.map(sql=>db.prepare(sql)));
 if(!Array.isArray(responses)||responses.length!==CATALOG_READ_QUERIES.length)
   throw Error('Incomplete catalogue data');
 return {
  updates:responses[0].results,
  visibility:responses[1].results,
  prices:responses[2].results,
  profiles:responses[3].results
 };
}
