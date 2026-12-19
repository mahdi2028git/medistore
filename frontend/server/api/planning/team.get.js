import {identity,readPlanning} from '../../utils/planning-team.js'
export default defineEventHandler(async event=>readPlanning(await identity(event),getQuery(event)))
