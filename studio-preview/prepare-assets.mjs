import { mkdir, copyFile, readdir, writeFile } from 'node:fs/promises'
import { publicAdditionalProductionProducts } from '../frontend/shared/saba-finished-public-catalog.mjs'
const directory = new URL('./public/', import.meta.url)
await mkdir(directory, { recursive: true })
await copyFile(new URL('../frontend/public/meditoos-icon.png', import.meta.url), new URL('meditoos-icon.png', directory))

// Include exactly the publicly referenced product images, not unrelated assets.
for (const product of publicAdditionalProductionProducts) {
  for (const photo of product.photos || []) {
    if (typeof photo.url !== 'string' || !/^\/media\/products\/[a-z0-9][a-z0-9-]*\.(?:webp|jpg|jpeg|png)$/.test(photo.url)) continue
    await mkdir(new URL('media/products/', directory), { recursive: true })
    try { await copyFile(new URL('../frontend/public'+photo.url, import.meta.url), new URL('.'+photo.url, directory)) }
    catch (e) { if(e.code!=='ENOENT') throw e }
  }
}

// A read-only, automatically refreshed index of every existing frontend Vue component.
// No actual component code, backend calls, or private data is embedded in this document.
const source = new URL('../frontend/components/',import.meta.url)
async function names(dir, prefix='') {
  const result=[]
  for (const entry of await readdir(dir,{withFileTypes:true})) {
    if(entry.isDirectory())result.push(...await names(new URL(entry.name+'/',dir),prefix+entry.name+'/'))
    else if(entry.isFile()&&entry.name.endsWith('.vue'))result.push(prefix+entry.name)
  }
  return result
}
const all=(await names(source)).sort()
const available=new Map([
  ['ProductDiagram.vue','MeditoosProductDiagram'],
  ['CatalogLabelVisual.vue','MeditoosCatalogLabel'],
  ['PublicStoreInfo.vue','MeditoosPublicInfo'],
  ['AdditionalProductionCatalog.vue','MeditoosAdditionalCatalog']
])
const lines=['---','title: فهرست کامپوننت‌های مدیتوس','---','# فهرست کامپوننت‌های مدیتوس','',
  'این فهرست از ساختار واقعی پروژه تولید می‌شود. ' + all.length + ' فایل Vue شناسایی شده است.',
  '', '## بلوک‌های قابل انتخاب در ویرایشگر','',
  ...[...available].map(([name,block])=>'- `'+name+'` → `'+block+'`'),
  '- `MeditoosProductCatalog` → کاتالوگ محتوایی براساس فهرست محصولات ثبت‌شده',
  '', '## سایر کامپوننت‌های پروژه','',
  'کامپوننت‌های عملیاتی، ورود، سبد خرید، سفارش و داشبورد در اینجا فقط معرفی می‌شوند. به سیستم‌های اصلی متصل نیستند.',
  '', ...all.filter(name=>!available.has(name)).map(name=>'- `'+name+'`')]
await writeFile(new URL('./content/components.md',import.meta.url),lines.join('\n')+'\n')
console.log('CMS component inventory:',all.length,'existing Vue files')
