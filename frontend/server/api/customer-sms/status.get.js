import { smsRuntime } from '../../utils/customer-otp-event.js'
export default defineEventHandler(event=>{const cfg=smsRuntime(event);return {enabled:!!cfg,resetEnabled:!!cfg?.resetEnabled}})
