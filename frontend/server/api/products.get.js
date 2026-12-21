import {readCatalog,publicCatalog} from '../utils/catalog-control'
import {photoPath,savedPhotoVersions} from '../utils/catalog-product-photo.js'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','public, max-age=30')
 const db=getDB(event),[catalog,photos]=await Promise.all([readCatalog(db),savedPhotoVersions(db)])
 return publicCatalog(catalog).map(p=>{
  const photo_url=photoPath(p.id,photos.get(p.id))
  return photo_url?{...p,photo_url}:p
 })
})
