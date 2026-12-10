import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {readCatalog} from '../../utils/catalog-control'
export default defineEventHandler(async event=>{await requireCatalogAdmin(event);return readCatalog(getDB(event))})
