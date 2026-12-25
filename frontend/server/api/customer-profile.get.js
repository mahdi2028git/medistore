import {readCustomerProfile,translateProfile} from '../utils/customer-profile-event'
export default defineEventHandler(async event=>{try{return await readCustomerProfile(event)}catch(e){translateProfile(e)}})
