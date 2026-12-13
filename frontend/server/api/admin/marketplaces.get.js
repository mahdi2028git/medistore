import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {channelRows} from '../../../utils/marketplace-channels.js'
export default defineEventHandler(async event=>{await requireCatalogAdmin(event);const {results}=await getDB(event).prepare('SELECT id,stage,profile_url,updated_at FROM marketplace_channels').all();return channelRows(results)})
