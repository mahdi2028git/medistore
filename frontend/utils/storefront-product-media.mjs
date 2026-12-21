const origin = 'https://meditoos.ir'
// Add an entry only after the actual item/pack has been matched to an approved photo.
// Keep the original media under public/media/products and do not list catalog diagrams here.
export const productPhotoRegistry = Object.freeze({})
export function approvedProductPhoto(productId, registry = productPhotoRegistry) {
  if (!Number.isSafeInteger(productId) || productId <= 0 || !Object.hasOwn(registry, productId)) return null
  const name = registry[productId]
  // Names are deliberately restricted so crawler metadata never points to outside or private sources.
  return typeof name === 'string' && new RegExp('^' + productId + '-[a-z0-9][a-z0-9-]{0,62}\\.(?:jpg|jpeg|png|webp)$').test(name)
    ? origin + '/media/products/' + name : null
}
export function managedProductPhoto(product) {
  const id=product?.id, url=product?.photo_url
  if(!Number.isSafeInteger(id)||id<1||typeof url!=='string')return null
  const prefix='/api/product-photos/'+id+'?v='
  return url.startsWith(prefix)&&/^[a-f0-9]{64}$/.test(url.slice(prefix.length))?url:null
}
export function storefrontProductRecord(product, registry = productPhotoRegistry) {
  if (!product || !Number.isSafeInteger(product.id) || product.id <= 0 || typeof product.name !== 'string' || !product.name.trim()) return null
  const managed = managedProductPhoto(product)
  const photo = managed ? origin+managed : approvedProductPhoto(product.id, registry)
  const record = {
    '@context':'https://schema.org',
    '@type':'Product',
    name:product.name,
    url:origin+'/products/'+product.id,
  }
  if (typeof product.description === 'string' && product.description.trim()) record.description = product.description.trim()
  if (typeof product.group === 'string' && product.group.trim()) record.category = product.group.trim()
  if (photo) record.image = [photo]
  // Storefront requests are quotations. Don't advertise a fixed price or in-stock status
  // until the selling price and purchasable inventory are independently confirmed.
  return record
}
export function safeProductJsonLd(record) {
  return JSON.stringify(record).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026')
}
