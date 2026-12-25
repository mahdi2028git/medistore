import {writeCustomerProfile,translateProfile} from '../utils/customer-profile-event'
export default defineEventHandler(async event=>{try{return await writeCustomerProfile(event)}catch(e){translateProfile(e)}})
