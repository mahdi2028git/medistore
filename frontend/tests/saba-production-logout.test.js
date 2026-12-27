import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileScript,compileTemplate} from '@vue/compiler-sfc'
import {leaveProductionSession} from '../shared/saba-production-logout.mjs'
test('verified owner revokes both sessions, workshop revokes own, visitor cannot, failure is not success',async()=>{
 const calls=[],request=async(path,options)=>{calls.push([path,options.method]);return {ok:true}}
 await leaveProductionSession(request,{admin:true,allowed:['1','2']})
 assert.deepEqual(calls,[['/api/logout','POST'],['/dashboard/imed-manager/api/logout','POST']])
 calls.length=0;await leaveProductionSession(request,{admin:false,allowed:['1']});assert.deepEqual(calls,[['/api/logout','POST']])
 calls.length=0;await assert.rejects(leaveProductionSession(request,{allowed:[]}));assert.equal(calls.length,0)
 await assert.rejects(leaveProductionSession(async path=>({ok:path==='/api/logout'}),{admin:true,allowed:['1','2']}))
})
test('production shared heading shows sign-out only after verified scope, replaces private route and reloads bfcache',()=>{
 const src=readFileSync(new URL('../layouts/production.vue',import.meta.url),'utf8'),{descriptor,errors}=parse(src);assert.deepEqual(errors,[])
 const script=compileScript(descriptor,{id:'logout'});assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'production.vue',id:'logout',compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
 assert.match(src,/<header v-if="scope\?\.allowed\?\.length\|\|scope\?\.manager"/);assert.match(src,/خروج از حساب/);assert.match(src,/clearOperatorDrafts\(\)/);assert.match(src,/<slot v-if="!signedOut"\/>/);assert.match(src,/navigateTo\(legacyApp.value\?'\/workshop-daily-report':'\/production',\{external:true,replace:true\}\)/);assert.match(src,/event.persisted\)window.location.reload\(\)/)
})
