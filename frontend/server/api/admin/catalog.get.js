import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {readCatalog,customerProduct} from '../../utils/catalog-control'
export default defineEventHandler(async event=>{await requireCatalogAdmin(event);return (await readCatalog(getDB(event))).map(p=>({...p,customer:customerProduct(p)}))})
