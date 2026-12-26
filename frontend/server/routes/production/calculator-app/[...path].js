import {handleSabaRequest} from '../../../utils/saba-integration'
import {requireInternalProduction} from '../../../utils/saba-internal-access'
export default defineEventHandler(async event=>{await requireInternalProduction(event);return handleSabaRequest(event)})
