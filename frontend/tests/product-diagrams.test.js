import test from 'node:test'
import assert from 'node:assert/strict'
import {productParts} from '../utils/product-diagrams.js'
import {registeredCatalog} from '../server/utils/registered-catalog.js'
test('all registered models have diagrams, not an invented fallback',()=>{
 assert.equal(registeredCatalog.length,23)
 for(const p of registeredCatalog){const parts=productParts(p);assert.ok(parts.length,p.name);assert.equal(new Set(parts.map(x=>x.key)).size,parts.length)}
 assert.deepEqual(productParts({id:-1}),[])
})
test('set contents follow registered labels',()=>{
 for(const id of [2078834,2078884,2078890,2078894,2078895])assert.equal(productParts({id}).length,3)
 assert.deepEqual(productParts({id:2078897}).map(x=>x.kind),['gown','cap'])
 for(const id of [2078915,2078923])assert.equal(productParts({id}).length,2)
 assert.equal(productParts({id:2078107})[0].width,150)
 assert.equal(productParts({id:2079100})[0].kind,'drape-hole')
})
