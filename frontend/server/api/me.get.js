export default defineEventHandler(async event=>{const user=await currentUser(event);if(!user)throw createError({statusCode:401,statusMessage:'ابتدا وارد شوید'});setHeader(event,'Cache-Control','private, no-store');return publicUser(user)})

