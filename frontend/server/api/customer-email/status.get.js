import {emailPilotEnabled,emailPublicEnabled,emailPrivate} from '../../utils/customer-email-pilot'
export default defineEventHandler(event=>{emailPrivate(event);return {enabled:emailPilotEnabled(event),publicEnabled:emailPublicEnabled(event)}})
