import test from 'node:test'
import assert from 'node:assert/strict'
import { translateCatalog, englishValue } from '../server/utils/english-catalog.mjs'
import { registeredCatalog } from '../../frontend/server/utils/registered-catalog.js'
test('all 23 original approved models have English titles',()=>{
 const rows=translateCatalog(registeredCatalog)
 assert.equal(rows.length,23)
 assert.ok(rows.every(r=>r.translated&&r.title&&!/[\u0600-\u06ff]/.test(r.title)))
 assert.equal(rows.find(r=>r.id===2079195).title,'Surgical gown')
 assert.equal(rows.find(r=>r.id===2078834).title,'Patient gown, cap and trousers set')
})
test('projection includes only public fields and never guesses a price or photo',()=>{
 const [p]=translateCatalog([{id:2079195,name:'گان جراح',group:'گان و ست بیمار',gtin:'private',price_rial:null,photo_url:'https://bad.example/photo.jpg',specs:[{label:'وضعیت استریل',value:'غیر استریل'}]}])
 assert.deepEqual(p.specs,[{label:'Sterility',value:'Non-sterile'}])
 assert.equal(p.priceRial,null);assert.equal(p.photo,null);assert.equal(p.gtin,undefined)
 assert.equal(p.originalUrl,'https://meditoos.ir/products/2079195')
 assert.equal(englishValue('۶۰×۶۰ سانتی متر'),'60×60 cm')
})
test('unknown public model is labelled as pending translation',()=>{
 const [p]=translateCatalog([{id:99999,name:'مدل جدید',orderable:false}])
 assert.equal(p.translated,false);assert.equal(p.sourceName,'مدل جدید');assert.equal(p.orderable,false)
 assert.throws(()=>translateCatalog(null))
})
