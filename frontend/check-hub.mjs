import {chromium} from 'playwright'
import {createServer} from 'vite'
import vue from '@vitejs/plugin-vue'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {readFileSync} from 'node:fs'
const rows=await (await fetch('https://meditoos.ir/api/products')).json()
writeFileSync('index.html',`<html dir="rtl"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div>
<script type="module">
import {createApp,h} from 'vue'
import './assets/main.css'
import Diagram from './components/ProductDiagram.vue'
createApp({render(){return h('main',window.rows.flatMap(product=>[true,false].map(compact=>h(Diagram,{product,compact,preferPhoto:true}))))}}).mount('#app')
</script></html>`)
const server=await createServer({plugins:[vue()],server:{host:'127.0.0.1',port:5173}})
await server.listen()
const browser=await chromium.launch({channel:'chrome'})

for(const width of [360,1280]){
 const p=await browser.newPage({viewport:{width,height:800}})
 await p.addInitScript(rows=>window.rows=[...rows,{id:999999,name:'نامشخص'}],rows)
 await p.goto('http://127.0.0.1:5173/')
 await p.locator('.diagram-caption').first().waitFor({timeout:8000})
 for(const selector of ['.diagram-caption','.pv-heading','.pv-mini svg']){
  assert.equal(await p.locator(selector).count(),rows.length)
 }
 assert.equal(await p.locator('.pv-empty').count(),2)
 assert.equal(await p.locator('img').count(),0)
 console.log('PASSED',width,rows.length,'real models, compact and full; unmapped product empty')
 await p.close()
}
await browser.close();await server.close()