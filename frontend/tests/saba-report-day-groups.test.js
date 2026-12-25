import test from 'node:test'
import assert from 'node:assert/strict'
import {groupWorkshopReports} from '../shared/saba-report-day-groups.mjs'
test('daily report history groups only actual submitted records by workshop and date; individual records remain reviewable',()=>{
 const reports=[{date:'1405/10/05',shop:'1',id:'native1',status:'pending',canApprove:true},{date:'1405/10/05',shop:'1',id:'native2',status:'approved'},{date:'1405/10/05',shop:'2',id:'native3',status:'registered'},{date:'1405/10/06',shop:'1',id:'native4',status:'pending'}]
 const groups=groupWorkshopReports(reports)
 assert.equal(groups.length,3);assert.equal(groups[0].date,'1405/10/06');assert.equal(groups[1].reports.length,2);assert.equal(groups[1].approved,1);assert.equal(groups[1].pending,1);assert.equal(groups[1].reports[0].id,'native1');assert.equal(groups[1].reports[0].canApprove,true);assert.deepEqual(groupWorkshopReports([]),[])
})
