import {onMounted,onBeforeUnmount} from 'vue'
import {createVisibleLiveRefresh} from '../shared/visible-live-refresh.mjs'
const changeEvent='meditoos:data-changed'
const scopes=new Set(['production-reports','production-plan','storefront','accounts'])
let clients=0,channel=null
function relay(event){const scope=event.detail?.scope;if(scopes.has(scope)&&!event.detail?.remote)channel?.postMessage({scope})}
function attachRelay(){
 if(clients++!==0)return
 window.addEventListener(changeEvent,relay)
 if(typeof BroadcastChannel!=='undefined')try{channel=new BroadcastChannel('meditoos:data-changed:v1');channel.onmessage=event=>{const scope=event.data?.scope;if(scopes.has(scope))window.dispatchEvent(new CustomEvent(changeEvent,{detail:{scope,remote:true}}))}}catch{}
}
function detachRelay(){if(--clients!==0)return;window.removeEventListener(changeEvent,relay);channel?.close();channel=null}
export function useVisibleLiveRefresh(refresh,options={}){
 let loop
 const invalidate=event=>{if(options.scopes?.includes(event.detail?.scope))loop?.invalidate()}
 onMounted(()=>{loop=createVisibleLiveRefresh({refresh,...options});attachRelay();window.addEventListener(changeEvent,invalidate);loop.start()})
 onBeforeUnmount(()=>{if(!loop)return;loop.stop();window.removeEventListener(changeEvent,invalidate);detachRelay()})
}
// No data or credentials leave the tab; the signal is only a scope name.
export function notifyVisibleLiveChange(scope){
 if(typeof window==='undefined'||!scopes.has(scope))return
 window.dispatchEvent(new CustomEvent(changeEvent,{detail:{scope,remote:true}}))
 if(typeof BroadcastChannel!=='undefined')try{if(channel)channel.postMessage({scope});else{const sender=new BroadcastChannel('meditoos:data-changed:v1');sender.postMessage({scope});setTimeout(()=>sender.close(),1000)}}catch{}
}
