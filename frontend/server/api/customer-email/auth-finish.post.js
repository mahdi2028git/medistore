import {verifyCustomerEmailAuth} from '../../utils/customer-email-auth.js'
import {customerEmailRequest} from '../../utils/customer-email-request.js'
export default customerEmailRequest(verifyCustomerEmailAuth)
