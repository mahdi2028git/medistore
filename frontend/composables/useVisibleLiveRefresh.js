import {onMounted,onBeforeUnmount} from 'vue'
import {createVisibleLiveRefresh} from '../shared/visible-live-refresh.mjs'
export function useVisibleLiveRefresh(refresh,options={}){
 let loop
 onMounted(()=>{loop=createVisibleLiveRefresh({refresh,...options});loop.start()})
 onBeforeUnmount(()=>loop?.stop())
}
