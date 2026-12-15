import { readCatalog, publicCatalog } from '../../utils/catalog-control'

const origin = 'https://meditoos.ir'

export default defineEventHandler(async (event) => {
  const catalog = publicCatalog(await readCatalog(getDB(event)))
  const products = catalog.map((product) => ({
    id: String(product.id),
    hoshmarket_id: null,
    title: product.name,
    description: product.description || product.specs.map(({ label, value }) => `${label}: ${value}`).join('، '),
    brand: 'مدیتوس',
    category: product.group,
    image_urls: '',
    source_url: `${origin}/products/${product.id}`,
  }))
  setHeader(event, 'Cache-Control', 'public, max-age=60')
  return {
    schema_version: 'store_import_products_v1',
    site_url: origin,
    count: products.length,
    products,
  }
})
