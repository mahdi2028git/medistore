import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {validReportReferenceImage,localReportReference,maxReportReferenceBytes} from '../shared/saba-local-report-image.mjs'
test('optional local reference accepts only supported small image and releases prior bytes',()=>{
 const jpg={type:'image/jpeg',size:10},png={type:'image/png',size:maxReportReferenceBytes}
 assert.ok(validReportReferenceImage(jpg));assert.ok(validReportReferenceImage(png))
 for(const f of [null,{type:'image/svg+xml',size:1},{type:'application/pdf',size:1},{type:'image/jpeg',size:0},{type:'image/jpeg',size:maxReportReferenceBytes+1}])assert.equal(validReportReferenceImage(f),false)
 const revoked=[],created=[];const reference=localReportReference(f=>{created.push(f);return 'blob:'+created.length},x=>revoked.push(x))
 assert.equal(reference.select(jpg),'blob:1');assert.equal(reference.select(png),'blob:2');assert.deepEqual(revoked,['blob:1'])
 assert.equal(reference.select(null),null);assert.deepEqual(revoked,['blob:1','blob:2']);reference.clear();assert.deepEqual(revoked,['blob:1','blob:2'])
})
test('actual workshop report uses local reference only before submission, no upload or persistence',()=>{
 const component=readFileSync(new URL('../components/SabaLocalReportPhoto.vue',import.meta.url),'utf8'),page=readFileSync(new URL('../pages/workshop-daily-report.vue',import.meta.url),'utf8'),{descriptor,errors}=parse(component)
 assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'reference.vue',id:'reference'}).errors,[])
 assert.match(page,/<SabaLocalReportPhoto v-if="step<3&&shop"/);assert.match(component,/به سرور ارسال یا ذخیره نمی‌شود/);assert.match(component,/onBeforeUnmount\(\(\)=>reference.clear\(\)\)/)
 assert.doesNotMatch(component,/fetch\(|FormData|localStorage|sessionStorage|FileReader|\$emit|defineEmits|v-model/)
})

import * as Vue from 'vue'
import {compile} from '@vue/compiler-dom'
import {renderToString} from 'vue/server-renderer'
test('mobile first render has a non-required file picker, no image request before user selection',async()=>{
 const raw=readFileSync(new URL('../components/SabaLocalReportPhoto.vue',import.meta.url),'utf8'),{descriptor}=parse(raw)
 const render=new Function('Vue',compile(descriptor.template.content,{mode:'function'}).code)(Vue)
 const html=await renderToString(Vue.createSSRApp({render,setup(){return {input:null,preview:'',error:'',change:()=>{},failed:()=>{},clear:()=>{}}}}))
 assert.match(html,/type="file"/);assert.match(html,/اختیاری/);assert.doesNotMatch(html,/<img|\brequired\b|https?:\/\//)
 assert.match(raw,/max-width:100%/);assert.match(raw,/max-height:340px/)
})
