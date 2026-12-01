export default defineEventHandler(async event=>{const user=await currentUser(event);if(!user)throw createError({statusCode:401,statusMessage:'ابتدا وارد شوید'});return user})
