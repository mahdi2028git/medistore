import {googleConfig,privateHeaders,googlePrefill,pendingCookie} from '../../utils/customer-google.js'
export default defineEventHandler(event=>{privateHeaders(event);return {enabled:!!googleConfig(event.context.cloudflare?.env),prefill:googlePrefill(getCookie(event,pendingCookie))}})
