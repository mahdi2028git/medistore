<script setup>
import {digits,solar} from '../shared/saba-survey.mjs'
defineProps(['row','fields'])
function set(row,k,t,v){
 const raw=digits(v).trim()
 row[k]=t==='n'&&/^\d+$/.test(raw)?Number(raw):v
}
</script>
<template>
 <div class="inputs">
  <label v-for="[k,label,type] in fields" :key="k">
   {{label}}
   <select v-if="Array.isArray(type)" v-model="row[k]"><option value="">انتخاب کنید</option><option v-for="x in type" :key="x">{{x}}</option></select>
   <input v-else-if="type==='check'" type="checkbox" v-model="row[k]">
   <input v-else :type="type==='time'?'time':'text'" :value="row[k]" :inputmode="type==='n'?'numeric':'text'"
    :placeholder="type==='date'?'۱۴۰۵/۰۱/۰۱':''" @input="set(row,k,type,$event.target.value)">
   <small v-if="type==='date'&&row[k]&&!solar(row[k])">تاریخ شمسی نامعتبر</small>
  </label>
 </div>
</template>
<style scoped>
.inputs{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,165px),1fr))}
label{display:grid;gap:4px;align-content:start;font-size:14px;min-width:0}
.inputs label input:not([type=checkbox]),.inputs label select{box-sizing:border-box;width:100%;min-width:0;font-size:16px;min-height:44px}
small{color:#a52d19}
</style>
