import {channels,validateChannel} from '../../utils/marketplace-channels.js'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','public, max-age=60')
 let rows=[];try{rows=(await getDB(event).prepare("SELECT id,stage,profile_url FROM marketplace_channels WHERE stage='approved'").all()).results||[]}catch{}
 return channels.map(c=>{let profile='';try{const r=rows.find(x=>x.id===c.id);if(r)profile=validateChannel(r).profile_url}catch{}return {id:c.id,name:c.name,url:profile||c.site,profile:!!profile}})
})
