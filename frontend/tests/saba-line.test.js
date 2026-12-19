import test from 'node:test'
import assert from 'node:assert/strict'
import {routeFor} from '../public/saba-line.mjs'
test('approved route, combined station, roll only, missing and confirmed custom route',()=>{
 const item={shop:2,code:'4129999',name:'لباس بیمار زنانه نمونه'}
 assert.deepEqual(routeFor(item).stages,['برش','دوخت و دکمه‌زنی','اتو','بسته‌بندی'])
 const roll={shop:2,code:'3109999',name:'رول ملحفه نمونه'}
 assert.deepEqual(routeFor(roll,['برش','دوخت']).stages,['برش','رول‌کردن'])
 const gown={shop:1,code:'3019999',name:'گان بیمار نمونه'}
 assert.deepEqual(routeFor(gown).stages,[])
 assert.deepEqual(routeFor(gown,['برش','دوخت','زیگزاگ','بسته‌بندی']).stages,['برش','دوخت','زیگزاگ','بسته‌بندی'])
})