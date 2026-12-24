import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {reserveCustomerOrderRateSql,customerOrderRateArgs} from '../server/utils/saba-customer-order-rate.mjs'
test('rate reservation is atomic across IP, phone and global; blocked request cannot consume other budget',()=>{
 const db=new DatabaseSync(':memory:')
 db.exec('CREATE TABLE saba_customer_order_rate_v1(bucket TEXT PRIMARY KEY,used INTEGER NOT NULL,expires INTEGER NOT NULL)')
 const reserve=b=>db.prepare(reserveCustomerOrderRateSql).run(...customerOrderRateArgs(b)).changes
 const bucket=(key,limit)=>({key,limit,expires:1000})
 const a=[bucket('ip1',1),bucket('phone1',3),bucket('global',3)]
 assert.equal(reserve(a),3);assert.equal(reserve(a),0)
 assert.equal(db.prepare("SELECT used FROM saba_customer_order_rate_v1 WHERE bucket='global'").get().used,1)
 assert.equal(reserve([bucket('ip2',3),bucket('phone2',3),bucket('global',3)]),3)
 assert.equal(reserve([bucket('ip3',3),bucket('phone3',3),bucket('global',3)]),3)
 assert.equal(reserve([bucket('ip4',3),bucket('phone4',3),bucket('global',3)]),0)
 assert.equal(db.prepare("SELECT count(*) n FROM saba_customer_order_rate_v1 WHERE bucket IN ('ip4','phone4')").get().n,0)
 db.close()
})
