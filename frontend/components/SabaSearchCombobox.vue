<script setup>
import {computed,ref,watch,nextTick} from 'vue'
const props=defineProps({id:{type:String,required:true},query:{type:String,default:''},selectedName:{type:String,default:''},selectedCode:{type:String,default:''},options:{type:Array,default:()=>[]},label:{type:String,default:'محصول'},placeholder:{type:String,default:'نام یا مدل محصول'},required:{type:Boolean,default:false},disabled:{type:Boolean,default:false},preserveSelectionOnQuery:{type:Boolean,default:false},allowCustom:{type:Boolean,default:false},maxlength:{type:Number,default:120},limit:{type:Number,default:100}})
const emit=defineEmits(['query','select','clear'])
const opened=ref(false),active=ref(-1),input=ref(null),editingQuery=ref(false)
const shown=computed(()=>props.options.slice(0,Math.max(1,Math.min(500,Number(props.limit)||100)))),display=computed(()=>editingQuery.value?props.query:props.selectedName||props.query),activeId=computed(()=>opened.value&&active.value>=0&&shown.value[active.value]?props.id+'-option-'+active.value:undefined)
watch(()=>props.options,()=>{active.value=-1})
watch(()=>props.selectedCode,()=>{if(props.preserveSelectionOnQuery)editingQuery.value=false})
watch(()=>props.disabled,value=>{if(value)close()})
function show(){if(!props.disabled)opened.value=true}
function close(){if(props.preserveSelectionOnQuery&&props.selectedCode&&editingQuery.value)emit('query','');opened.value=false;active.value=-1;editingQuery.value=false}
function blur(){setTimeout(()=>{if(document.activeElement!==input.value)close()},160)}
function typed(event){if(props.disabled)return;if(props.preserveSelectionOnQuery)editingQuery.value=true;else if(props.selectedCode)emit('clear');emit('query',event.target.value);show();active.value=-1}
function pick(item){if(props.disabled||!item)return;emit('select',item);close();input.value?.focus();close()}
function clear(){if(props.disabled)return;editingQuery.value=false;emit('clear');emit('query','');input.value?.focus();show()}
function key(event){
 if(props.disabled||event.isComposing)return
 if(event.key==='Escape'){if(opened.value){event.preventDefault();close()}return}
 if(event.key==='Tab'){close();return}
 if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();show();if(!shown.value.length)return;active.value=event.key==='ArrowDown'?(active.value+1)%shown.value.length:active.value<=0?shown.value.length-1:active.value-1;nextTick(()=>document.getElementById(activeId.value)?.scrollIntoView({block:'nearest'}));return}
 if(event.key==='Enter'&&opened.value){if(active.value>=0){event.preventDefault();pick(shown.value[active.value])}else if(props.allowCustom){close()}else{event.preventDefault();if(props.selectedCode)close()}}
}
</script>
<template>
 <div class="combo" dir="rtl">
  <label :for="id">{{label}} <span v-if="required" class="star">*</span></label>
  <div class="field"><input :id="id" ref="input" :value="display" type="text" inputmode="search" autocomplete="off" role="combobox" aria-autocomplete="list" :aria-expanded="opened" :aria-controls="id+'-list'" :aria-activedescendant="activeId"  :aria-required="required" :required="required&&allowCustom" :disabled="disabled" :maxlength="maxlength" :placeholder="placeholder" @focus="show" @click="show" @blur="blur" @input="typed" @keydown="key"><button v-if="display&&!disabled" type="button" class="clear" aria-label="پاک کردن انتخاب" @mousedown.prevent @click="clear">×</button></div>
  <span v-if="selectedCode" class="selected-code" aria-live="polite">کد: {{selectedCode}}</span>
  <div v-if="opened" class="results">
   <ul :id="id+'-list'" role="listbox" :aria-label="label">
    <li v-for="(item,index) in shown" :id="id+'-option-'+index" :key="item.code" role="option" :aria-selected="item.code===selectedCode" :class="{highlight:index===active,selected:item.code===selectedCode}" @mousedown.prevent @click="pick(item)"><span>{{item.name}}</span><small v-if="item.code!==item.name||item.unit"><template v-if="item.code!==item.name">{{item.code}}</template> <template v-if="item.unit">· {{item.unit}}</template></small></li>
   </ul><p v-if="!shown.length" role="status">کالایی پیدا نشد.</p><p v-else-if="options.length>shown.length">برای دیدن کالاهای دیگر جستجو کنید.</p>
  </div>
 </div>
</template>
<style scoped>
.combo{position:relative;margin:0 0 16px;min-width:0}.combo label{font-weight:600;display:block;margin:0 0 8px}.star{color:#b3261e;font-size:.9rem}.field{position:relative}.field input{width:100%;box-sizing:border-box;font:inherit;min-height:46px;padding:10px 12px 10px 42px;border:1px solid #bdcfc2;border-radius:7px;background:white;color:#24342d}.field input:focus{outline:2px solid #258444;outline-offset:1px}.clear{position:absolute;left:2px;top:2px;width:42px;height:42px;background:white;border:0;border-radius:6px;color:#355e43;font-size:23px;cursor:pointer}.selected-code{font-size:.84rem;color:#355e43}.results{position:relative;border:1px solid #c5d6c9;border-radius:7px;margin-top:4px;background:white;max-height:250px;overflow:auto;overscroll-behavior:contain}.results ul{padding:0;margin:0;list-style:none}.results li{display:flex;flex-direction:column;justify-content:center;min-height:48px;gap:2px;padding:8px 12px;border-bottom:1px solid #e8eee9;cursor:pointer;overflow-wrap:anywhere}.results li.highlight,.results li:hover{background:#e8f4ec}.results li.selected{background:#d6eddd}.results small{color:#476454}.results p{margin:8px;padding:6px;color:#476454;font-size:.9rem}@media(max-width:480px){.field input{font-size:16px}}
</style>
