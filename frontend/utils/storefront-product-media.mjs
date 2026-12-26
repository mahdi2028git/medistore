const origin = 'https://meditoos.ir'
// Add an entry only after the actual item/pack has been matched to an approved photo.
// Keep the original media under public/media/products and do not list catalog diagrams here.
export const productPhotoRegistry = Object.freeze({
  2078097:'2078097-drape.webp',
  2078834:'2078834-set.webp',
  2078084:'2078084-cap-navy.webp',
  2078107:'2078107-drape-navy.webp',
  2078915:'2078915-sheet-set-white.webp'
})

// Illustrations are separate from real product photos and structured data.
const samples = new Set([2078033, 2078046, 2078074, 2078103, 2078110, 2078115, 2078798, 2078814, 2078884, 2078890, 2078894, 2078895, 2078897, 2078923, 2078929, 2079100, 2079172, 2079195])
export function packageTitle(product) {
  if (!samples.has(product?.id) || typeof product.name !== 'string') return ''
  const name = product.name.trim().replace(/(\d)\s*[xX*]\s*(?=\d)/g, '$1×').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
  return name.length <= 42 ? name : ''
}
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
// Render approved static files relative to the current origin, not an extra absolute host.
export function displayPhotoCandidates(product, registry = productPhotoRegistry) {
  const managed=managedProductPhoto(product)
  const approved=approvedProductPhoto(product?.id,registry)
  return [...new Set([managed,approved?.slice(origin.length)].filter(Boolean))]
}
// Original supplementary photos remain unchanged; retouched references are
// labelled explicitly and never replace the approved image in structured data.
export function supplementaryProductPhotos(product) {
  if(managedProductPhoto(product))return []
  if(product?.id===2078915)return [{url:'/media/products/2078915-sheet-set-edited.webp',caption:'تصویر ویرایش‌شده از بسته واقعی ست ملحفه کشدار و روبالشتی',edited:true}]
  if(product?.id!==2078107)return []
  return [
    {url:'/media/products/2078107-drape-navy-angle.webp',caption:'نمای دیگر بسته شان دولایه ۱۵۰×۱۶۰'},
    {url:'/media/products/2078107-drape-navy-packs.webp',caption:'نمای بسته‌های شان در کنار کلاه بیمار'},
    {url:'/media/products/2078107-drape-edited.webp',caption:'تصویر ویرایش‌شده از بسته واقعی شان دولایه ۱۵۰×۱۶۰',edited:true}
  ]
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
