import {readCatalog,publicCatalog} from '../utils/catalog-control'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','public, max-age=30');return publicCatalog(await readCatalog(getDB(event)))})
