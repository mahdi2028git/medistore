import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {readCatalog,customerProduct} from '../../utils/catalog-control'
import {photoPath,savedPhotoVersions} from '../../utils/catalog-product-photo.js'
export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event)
 const db=getDB(event),[catalog,photos]=await Promise.all([readCatalog(db),savedPhotoVersions(db)])
 return catalog.map(p=>({...p,customer:customerProduct(p),photo_url:photoPath(p.id,photos.get(p.id))}))
})
