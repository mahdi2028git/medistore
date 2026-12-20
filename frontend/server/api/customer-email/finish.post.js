import {finishEmail} from '../../utils/customer-email-pilot'
export default defineEventHandler(event=>readBody(event).then(body=>finishEmail(event,body)))
