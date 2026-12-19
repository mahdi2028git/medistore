import {beginEmail} from '../../utils/customer-email-pilot'
export default defineEventHandler(event=>readBody(event).then(body=>beginEmail(event,body)))
