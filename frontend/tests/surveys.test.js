import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
test('survey menu keeps existing workshop and monthly destinations',()=>{
 const page=read('pages/surveys.vue')
 for(const q of ['workshop=1','workshop=2','monthly=1'])
  assert.ok(page.includes('href="/dashboard/saba-capacity-survey?'+q+'"'))
 for(const file of ['pages/dashboard.vue','public/saba-planner-goods.mjs']){
  const menu=read(file)
  assert.ok(menu.includes('/surveys')&&menu.includes('/dashboard/saba-capacity-survey?monthly=1'))
 }
 assert.ok(page.includes("session?.role==='admin'"))
 assert.doesNotMatch(page,/localStorage|sessionStorage|<form|<input/)
})
test('hub and daily page share the same private gate',()=>{
 const middleware=read('server/middleware/saba-survey.js')
 for(const text of ["'/surveys'","'/dashboard/saba-capacity-survey'","'private, no-store'","await currentImedAdmin(event)","sendRedirect(event,'/dashboard',302)"])
  assert.ok(middleware.includes(text))
})
