<script setup>
import {useId} from 'vue'
import {sabaManagerGroups,sabaQuickLinks,sabaProductionMenus,sabaMenuCurrent} from '../shared/saba-manager-navigation.mjs'
const props=defineProps({scope:{type:Object,default:null},mode:{type:String,default:'header'},compact:{type:Boolean,default:false}})
const menuId=useId(),route=useRoute(),groups=computed(()=>props.compact?sabaProductionMenus(props.scope):sabaManagerGroups(props.scope)),current=href=>{
 if(props.compact)return sabaMenuCurrent(href,route,props.scope,groups.value)
 const [path,q]=href.split('?')
 const canonical=s=>s.replace(/\/$/,'')
 if(canonical(path.split('#')[0])!==canonical(route.path))return false
 if(path.includes('#'))return route.hash===path.slice(path.indexOf('#'))
 if(q){const search=new URLSearchParams(q);return [...search].every(([key,value])=>String(route.query[key]??'')===value)}
 return !groups.value.flatMap(g=>g.items).some(l=>l.href.startsWith(path+'?')&&[...new URLSearchParams(l.href.split('?')[1])].every(([key,value])=>String(route.query[key]??'')===value))
}
</script>
<template>
 <nav v-if="groups.length" dir="rtl" :class="['saba-manager-nav',mode==='footer'?'nav-footer':'nav-header']" :aria-label="compact?(mode==='footer'?'منوی پایین تولید':'منوی تولید'):(mode==='footer'?'نقشه پایانی پنل صبا':'ناوبری مدیریت صبا')">
  <div v-if="compact" class="compact-menus">
   <details v-for="g in groups" :key="g.title" :name="menuId" class="compact-menu" @keydown.esc="e=>{e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}">
    <summary :class="{active:g.items.some(l=>current(l.href))}">{{g.title}} <span aria-hidden="true">⌄</span></summary>
    <ul class="compact-links"><li v-for="l in g.items" :key="l.href"><a :href="l.href" :aria-current="current(l.href)?'page':undefined">{{l.text}}</a></li></ul>
   </details>
  </div>
  <div v-else-if="mode==='header'" class="nav-tabs">
   <a v-for="l in sabaQuickLinks" :key="l.href" :href="l.href" :aria-current="current(l.href)?'page':undefined">{{l.text}}</a>
   <details class="nav-map"><summary>نقشه پنل <span aria-hidden="true">⌄</span></summary>
    <div class="nav-tree"><section v-for="g in groups" :key="g.title"><h3>{{g.title}}</h3><ul><li v-for="l in g.items" :key="l.href"><a :href="l.href" :aria-current="current(l.href)?'page':undefined">{{l.text}}</a></li></ul></section></div>
   </details>
  </div>
  <div v-else class="nav-tree"><section v-for="g in groups" :key="g.title"><h3>{{g.title}}</h3><ul><li v-for="l in g.items" :key="l.href"><a :href="l.href" :aria-current="current(l.href)?'page':undefined">{{l.text}}</a></li></ul></section><section><h3>خانه</h3><ul><li><a href="/dashboard/saba-management" :aria-current="current('/dashboard/saba-management')?'page':undefined">داشبورد صبا</a></li></ul></section></div>
 </nav>
</template>
<style scoped>
.saba-manager-nav{color:#193d4a;min-width:0;width:100%;box-sizing:border-box;font-family:inherit;text-align:start}.nav-tabs{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 0}.saba-manager-nav a,.saba-manager-nav summary{font-family:inherit;font-size:13px;font-weight:650;line-height:1.55;text-decoration:none;color:#155d5c}.nav-tabs>a,.nav-map>summary{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:7px 12px;border:1px solid #d5e7e4;background:#f3f9f7;border-radius:10px;box-sizing:border-box;cursor:pointer;white-space:nowrap}.saba-manager-nav a[aria-current=page]{background:#087b75;color:#fff;border-radius:8px}.nav-map{min-width:0}.nav-map[open]{flex:1 1 100%}.nav-map summary::-webkit-details-marker{display:none}.nav-map>summary{list-style:none}.nav-map[open]>summary{background:#e2f2ef}.nav-tree{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:12px;padding:12px;background:white;border:1px solid #dce8e7;border-radius:12px;box-sizing:border-box}.nav-map .nav-tree{width:100%;margin-top:7px;box-shadow:0 6px 18px #153d4b12}.nav-tree section{margin:0!important;padding:0!important;border:0!important;box-shadow:none!important;background:transparent!important;min-width:0}.nav-tree h3{margin:0 0 5px;font-size:13px;font-weight:750;color:#234957}.nav-tree ul{list-style:none;padding:0 9px 0 0;margin:0;border-inline-start:1px solid #d9e8e5;display:grid;gap:2px}.nav-tree a{display:block;min-height:33px;padding:6px 8px;box-sizing:border-box;overflow-wrap:anywhere}.nav-tree a:hover{background:#eaf5f2;color:#075c58;border-radius:8px}.saba-manager-nav :where(a,summary):focus-visible{outline:2px solid #16837b;outline-offset:2px}.nav-footer{margin:18px 0 0}.nav-footer .nav-tree{background:#f8fbfa}@media(max-width:700px){.nav-map{position:static}.nav-map .nav-tree{position:static;width:100%;box-shadow:none;margin-top:6px}.nav-map[open]{flex:1 1 100%}.nav-tabs>a,.nav-map>summary{font-size:12px;padding:7px 9px}.nav-tree{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.nav-tree a{min-height:44px}}
.compact-menus{display:flex;flex-wrap:wrap;gap:6px;max-width:100%;padding:6px 0}.compact-menu{position:relative;min-width:0}.compact-menu>summary{display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;min-height:44px;padding:8px 13px;border:1px solid #d5e7e4;background:#f3f9f7;border-radius:9px;white-space:nowrap;list-style:none;box-sizing:border-box}.compact-menu>summary::-webkit-details-marker{display:none}.compact-menu[open]>summary,.compact-menu>summary.active{background:#e2f2ef;border-color:#72aaa2;color:#075c58}.compact-links{position:absolute;inset-inline-start:0;top:calc(100% + 4px);z-index:20;min-width:200px;max-width:280px;width:max-content;list-style:none;margin:0;padding:5px;border:1px solid #dce8e7;border-radius:10px;background:white;box-shadow:0 6px 18px #153d4b1f;box-sizing:border-box}.compact-links li{margin:0}.compact-links a{display:block;min-height:42px;padding:8px 10px;overflow-wrap:anywhere;box-sizing:border-box}.compact-links a:hover{background:#eaf5f2;color:#075c58;border-radius:8px}.nav-footer .compact-links{position:static;box-shadow:none;margin-top:5px}@media(max-width:700px){.compact-menus{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.compact-menu[open]{grid-column:1/-1}.compact-menu>summary{font-size:13px;padding:7px 10px;white-space:normal}.compact-links{position:static;min-width:0;width:100%;max-width:none;margin-top:5px;box-shadow:none}.compact-links a{min-height:44px}}
</style>
