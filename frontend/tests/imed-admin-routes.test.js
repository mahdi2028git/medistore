import test from 'node:test'
import assert from 'node:assert/strict'
import {isPublicImedRoute,rewriteImedText} from '../server/utils/imed-integration.js'
test('invite registration and recovery are public, not administration',()=>{
 const token='a'.repeat(64),params=new URLSearchParams({invite:token})
 for(const path of ['/login','/forgot-password.html','/users.html'])assert.equal(isPublicImedRoute(path,'GET',params),true)
 assert.equal(isPublicImedRoute('/users.html','GET',new URLSearchParams()),false)
 assert.equal(isPublicImedRoute('/users.html','GET',new URLSearchParams({invite:'bad'})),false)
 for(const path of ['/api/invitations/verify','/api/invitations/accept'])assert.equal(isPublicImedRoute(path,'POST',params),true)
 for(const path of ['/api/admin/invitations','/api/admin/users','/api/mihan-graph'])assert.equal(isPublicImedRoute(path,'POST',params),false)
 assert.equal(isPublicImedRoute('/matching','GET',params),false)
 assert.ok(rewriteImedText("post('/api/invitations/accept',{token})").includes('/dashboard/imed-manager/api/invitations/accept'))
})
