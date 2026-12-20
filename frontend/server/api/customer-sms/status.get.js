import { smsRuntime } from '../../utils/customer-otp-event.js'
export default defineEventHandler(event=>{setHeader(event,'Cache-Control','private, no-store');const cfg=smsRuntime(event);return {enabled:!!cfg,resetEnabled:!!cfg?.resetEnabled}})
