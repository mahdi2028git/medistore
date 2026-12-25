import {computed,ref,onMounted,onBeforeUnmount,watch} from 'vue'
import {safeSemanticQuery} from '../shared/saba-public-semantic-search.mjs'
// Existing lexical results are immediate. Only a safe product-only zero-result
// query may use optional neural suggestions, never on every keystroke.
export function usePublicSemanticSearch(query,lexical,eligible,enabled=()=>true){
 const ids=ref([]),pending=ref(false),memory=new Map()
 let timer=null,controller=null,stop=null,revision=0,attempts=0
 function clear(){revision++;if(timer)clearTimeout(timer);timer=null;if(controller)controller.abort();controller=null;ids.value=[];pending.value=false}
 const candidateRows=computed(()=>eligible.value.filter(p=>p.orderable===true))
 const near=computed(()=>{if(lexical.value.length)return [];const byId=new Map(candidateRows.value.map(p=>[p.id,p]));return ids.value.map(x=>byId.get(x)).filter(Boolean)})
 onMounted(()=>{stop=watch([()=>query.value,()=>lexical.value.length,()=>candidateRows.value.map(p=>p.id).join(','),enabled],()=>{
  clear();const safe=safeSemanticQuery(query.value)
  if(!enabled()||lexical.value.length||!safe||!candidateRows.value.length)return
  if(memory.has(safe)){ids.value=memory.get(safe);return}
  if(attempts>=12)return
  const rev=revision
  timer=setTimeout(async()=>{if(rev!==revision)return;attempts++;pending.value=true;const c=new AbortController();controller=c
   const timeout=setTimeout(()=>c.abort(),2200)
   try{const response=await fetch('/api/saba-public-semantic-search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:safe}),signal:c.signal,cache:'no-store'});if(!response.ok)return;const x=await response.json();if(rev!==revision||!x||x.mode!=='semantic'||!Array.isArray(x.ids))return;const found=[...new Set(x.ids.filter(r=>Number.isSafeInteger(r?.id)&&Number.isFinite(r.score)).map(r=>r.id))].slice(0,5);if(found.length){memory.set(safe,found);ids.value=found}}
   catch{}finally{clearTimeout(timeout);if(rev===revision){pending.value=false;controller=null}}
  },500)
 },{immediate:true})})
 onBeforeUnmount(()=>{if(stop)stop();clear()})
 return {near,pending}
}
