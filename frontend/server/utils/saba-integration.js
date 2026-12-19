// Mount the existing Saba calculator under the Meditoos domain.
// No cookies, authorization headers, private APIs or database access are forwarded.
export const SABA_PREFIX = '/dashboard/saba-production-planner'
const ROOT = SABA_PREFIX + '/'
const PATHS = new Set(['/','/settings','/v2-preview','/saba-offline.js','/saba-manifest.webmanifest','/saba-icon-192.png','/saba-icon-512.png'])
const ORIGINAL = 'https://saba-capacity-planner.mahdigithub28.workers.dev'
export function sabaPath(path) {
  if (path === SABA_PREFIX || path === ROOT) return '/'
  if (!path.startsWith(ROOT)) return null
  const suffix = path.slice(SABA_PREFIX.length)
  return PATHS.has(suffix) ? suffix : null
}
export function rewriteSabaHtml(html) {
  // Enhance only the real calculator shell. Keep the upstream program and
  // existing local order keys intact. No private values are embedded in HTML.
  if (html.includes('id="shop"') && html.includes('id="product"') && !html.includes('id="saba-goods"')) {
    html=html.replace(/<main\b[^>]*>/i,tag=>tag+'<style>@media screen{#saba-goods.expanded~*{display:none!important}}</style><div id="saba-goods" class="noprint"></div><script type="module" src="/saba-planner-goods.mjs"></script>')
  }
  return html
    .replace(/(["'])\/(settings|v2-preview|saba-offline\.js|saba-manifest\.webmanifest|saba-icon-(?:192|512)\.png)(?=[#?/"'])/g, (_, q, path) => q + ROOT + path)
    .replace(/((?:href|location\.href)\s*=\s*["'])\/(?=[#"'?])/g, '$1' + ROOT)
    .replace(/https:\/\/medistore-nuxt\.mahdigithub28\.workers\.dev\/admin\b/g, '/dashboard')
}
export function rewriteSabaManifest(manifest) {
  return {...manifest, id: ROOT, start_url: ROOT, scope: ROOT,
    icons: (manifest.icons || []).map(icon => ({...icon, src: ROOT + icon.src.replace(/^\//, '')}))}
}
export function rewriteSabaWorker(js) {
  // Scope navigation interception and cache keys to the calculator alone.
  return js.replace(/saba-calculator-offline-v1/g, 'meditoos-saba-offline-v1')
    .replace(/(["'])\/(settings|v2-preview)(?=["'])/g, (_,q,path) => q + ROOT + path)
    .replace(/(["'])\/(?=["'])/g, (_,q) => q + ROOT)
}
export async function handleSabaRequest(event) {
  const url = getRequestURL(event)
  const method = getMethod(event)
  if (method !== 'GET' && method !== 'HEAD') return new Response(null,{status:405,headers:{allow:'GET, HEAD'}})
  const suffix = sabaPath(url.pathname)
  if (suffix === null) return new Response('مسیر یافت نشد',{status:404})
  if (url.pathname === SABA_PREFIX) return new Response(null,{status:308,headers:{location:ROOT+url.search,'cache-control':'no-store'}})
  // This mount owns its install metadata. A 200 HTML fallback from the
  // upstream router must never be parsed as a manifest.
  if (suffix === '/saba-manifest.webmanifest') {
    const manifest = rewriteSabaManifest({
      name:'تولیدیار صبا', short_name:'تولیدیار', lang:'fa', dir:'rtl', display:'standalone',
      icons:[192,512].map(n=>({src:'/saba-icon-'+n+'.png', sizes:n+'x'+n, type:'image/png'}))
    })
    return new Response(method==='HEAD'?null:JSON.stringify(manifest),{
      headers:{'content-type':'application/manifest+json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}
    })
  }
  // Upstream icon URLs return the HTML shell. Reuse the storefront's
  // published PNGs while retaining the app-specific URLs in the manifest.
  if (suffix === '/saba-icon-192.png' || suffix === '/saba-icon-512.png') {
    const location = suffix === '/saba-icon-192.png' ? '/meditoos-icon-192.png' : '/meditoos-icon.png'
    return new Response(null,{status:302,headers:{location,'cache-control':'no-store'}})
  }
  const upstream = event.context.cloudflare?.env?.SABA_PLANNER
  if (!upstream) return new Response('تولیدیار موقتاً در دسترس نیست',{status:503})
  const response = await upstream.fetch(new Request(ORIGINAL + suffix + url.search,{method,redirect:'manual'}))
  if (!response.ok) return new Response('تولیدیار موقتاً در دسترس نیست',{status:response.status>=500?503:response.status})
  const headers = new Headers({'cache-control':'no-store','x-content-type-options':'nosniff'})
  const contentType = response.headers.get('content-type') || 'application/octet-stream'
  headers.set('content-type',contentType)
  if (suffix === '/saba-offline.js') {
    headers.set('service-worker-allowed',ROOT)
    if (contentType.includes('text/html')) {
      // The upstream shell is not executable. Keep navigation network-only
      // until the original JavaScript worker is available again.
      headers.set('content-type','application/javascript; charset=utf-8')
      return new Response(method==='HEAD'?null:'/* Saba: network only */',{headers})
    }
  }
  if (method === 'HEAD') return new Response(null,{headers})
  if (suffix === '/saba-offline.js') return new Response(rewriteSabaWorker(await response.text()),{headers})
  if (contentType.includes('text/html')) return new Response(rewriteSabaHtml(await response.text()),{headers})
  return new Response(response.body,{headers})
}
