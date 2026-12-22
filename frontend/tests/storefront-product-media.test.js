import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {packageTitle,approvedProductPhoto,storefrontProductRecord,safeProductJsonLd,productPhotoRegistry} from '../utils/storefront-product-media.mjs'
const item={id:2078033,name:'گان بیمار',group:'البسه بیمار',price_rial:99000,description:'مدل تک'}
test('request-only listing has no fake photo, offer, or stock declaration',()=>{
  const data=storefrontProductRecord(item,{})
  assert.equal(data['@type'],'Product')
  assert.equal(data.url,'https://meditoos.ir/products/2078033')
  assert.ok(!('image' in data))
  assert.ok(!('offers' in data))
  assert.ok(!('availability' in data))
})
test('real product image is isolated to exact product and same origin',()=>{
  const src='2078033-front.webp'
  assert.equal(approvedProductPhoto(item.id,{2078033:src}),'https://meditoos.ir/media/products/'+src)
  assert.equal(approvedProductPhoto(2078034,{2078034:src}),null)
  for(const name of ['https://elsewhere.test/2078033-front.jpg','2078033-../front.jpg','2078033-front.svg','2078033-front.jpg?x=y']){
    assert.equal(approvedProductPhoto(item.id,{2078033:name}),null)
  }
  assert.equal(storefrontProductRecord(null),null)
})
test('malicious markup is escaped without changing product values',()=>{
  const record=storefrontProductRecord({...item,name:'</script><img src=x>'})
  const body=safeProductJsonLd(record)
  assert.ok(!body.includes('<'))
  assert.deepEqual(JSON.parse(body),record)
})
test('every configured photo must be present in public assets',()=>{
  for(const [id,file] of Object.entries(productPhotoRegistry)){
    assert.ok(approvedProductPhoto(Number(id)), 'Invalid product photo '+id)
    assert.ok(existsSync(new URL('../public/media/products/'+file,import.meta.url)), 'Missing '+file)
  }
})

test('package previews stay out of the photo registry and product metadata',()=>{
  const p={id:2078103,name:'شان دولایه 80x80'}
  assert.equal(packageTitle(p),'شان دولایه ۸۰×۸۰')
  assert.equal(storefrontProductRecord(p).image,undefined)
  for(const id of [2078097,2078834]){
    assert.equal(packageTitle({id,name:'test'}),'')
    assert.ok(approvedProductPhoto(id))
  }
  for(const id of [2078064,123]) assert.equal(packageTitle({id,name:'test'}),'')
  for(const file of ['package.webp','paper.webp']) assert.ok(existsSync(new URL('../public/media/products/'+file,import.meta.url)))
})
