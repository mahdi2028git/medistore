import test from 'node:test'
import assert from 'node:assert/strict'
import {channels,channelRows,validateChannel} from '../utils/marketplace-channels.js'
test('four channels default disconnected',()=>{assert.equal(channels.length,4);assert.ok(channelRows().every(c=>c.stage==='not_registered'&&c.connection==='not_connected'))})
test('reject unknown channel and spoofed or unsafe URLs',()=>{for(const profile_url of ['javascript:alert(1)','https://basalam.com.evil.example/shop','https://user@basalam.com/shop','http://basalam.com/shop','https://basalam.com/'])assert.throws(()=>validateChannel({id:'basalam',stage:'approved',profile_url}));assert.throws(()=>validateChannel({id:'unknown',stage:'pending',profile_url:''}))})
test('registration does not imply integration',()=>{let row=validateChannel({id:'basalam',stage:'approved',profile_url:'https://basalam.com/example'});assert.equal(channelRows([row]).find(x=>x.id==='basalam').connection,'not_connected');assert.throws(()=>validateChannel({id:'basalam',stage:'approved',profile_url:''}))})
