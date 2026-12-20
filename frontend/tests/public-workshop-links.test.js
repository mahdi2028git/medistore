import test from 'node:test'
import assert from 'node:assert/strict'
import {publicWorkshopLink,publicWorkshopLinks} from '../server/utils/public-workshop-links.js'
const example=(n)=>'https://script.google.com/macros/s/test-deployment/exec#workshop='+n+'&key='+'z'.repeat(32)
test('workshop form link must match its own workshop and official deployment',()=>{
  assert.equal(publicWorkshopLink(1,example(1)),example(1))
  assert.equal(publicWorkshopLink(1,example(2)),null)
  assert.equal(publicWorkshopLink(2,example(2).replace('script.google.com','example.com')),null)
  assert.equal(publicWorkshopLink(2,example(2)+'&extra=1'),null)
})
test('only display a complete pair and keep existing forms on failure',async()=>{
  const db=(results)=>({prepare:()=>({all:async()=>({results})})})
  assert.deepEqual(await publicWorkshopLinks(db([{workshop:1,url:example(1)},{workshop:2,url:example(2)}])),[{workshop:1,url:example(1)},{workshop:2,url:example(2)}])
  assert.deepEqual(await publicWorkshopLinks(db([{workshop:1,url:example(1)}])),[])
  assert.deepEqual(await publicWorkshopLinks({prepare(){throw new Error('test')}}),[])
})
