import {identity} from '../../utils/planning-team.js'
import {readWorkshopRegistration} from '../../utils/workshop-registration.mjs'
export default defineEventHandler(async event=>readWorkshopRegistration(await identity(event,false,{ensureSchema:false})))
