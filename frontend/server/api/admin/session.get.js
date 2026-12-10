import {currentImedAdmin} from '../../utils/imed-integration'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','private, no-store');if(!(await currentImedAdmin(event)))throw createError({statusCode:403,statusMessage:'دسترسی مدیر لازم است'});return {role:'admin'}})
