import { smsRuntime } from '../../utils/customer-otp-event.js'
export default defineEventHandler(event=>({enabled:!!smsRuntime(event)}))
