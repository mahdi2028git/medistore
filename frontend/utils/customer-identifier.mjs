// Normalize customer identity without changing backend authentication.
export function classifyCustomerIdentifier(input) {
  const clean=String(input??'').trim()
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)&&clean.length<=254) return {kind:'email',value:clean}
  const phone=clean.replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x06f0)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x0660)).replace(/[\s\-()]/g,'')
  const match=phone.match(/^(?:0|\+98|0098|98)?(9\d{9})$/)
  return match?{kind:'phone',value:'0'+match[1]}:null
}
