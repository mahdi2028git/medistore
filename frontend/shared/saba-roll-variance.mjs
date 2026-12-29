const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e7
const f=n=>Math.round(n*1e6)/1e6
const plus=(values)=>f(values.reduce((a,b)=>a+b,0))

// Nominal roll length is not actual material received. Never convert the
// difference into cutting waste or assert that the supplier caused it.
export function rollVariance(lot={},recordedNet=null,actualWaste=null){
 const laid=num(lot.laidLengthMeters)&&lot.laidLengthMeters>0&&num(lot.laidCount)&&lot.laidCount>0?f(lot.laidLengthMeters*lot.laidCount):null
 const net=num(recordedNet)?recordedNet:laid
 const waste=num(actualWaste)?actualWaste:null
 const nominal=Number.isSafeInteger(lot.rollCount)&&lot.rollCount>0&&num(lot.rollLengthMeters)&&lot.rollLengthMeters>0?f(lot.rollCount*lot.rollLengthMeters):null
 const gross=net!==null&&waste!==null?f(net+waste):null
 const remainder=lot.closedWithoutRemainder===true?0:num(lot.reusableRemainderMeters)?lot.reusableRemainderMeters:null
 const unaccounted=nominal!==null&&gross!==null?f(nominal-gross):null
 const variance=unaccounted!==null&&remainder!==null?f(unaccounted-remainder):null
 const closed=lot.closedWithoutRemainder===true
 return {laidMeters:laid,netMeters:net,netBasis:num(recordedNet)?'recorded':laid!==null?'lay':'unknown',wasteMeters:waste,nominalMeters:nominal,grossMeters:gross,reusableRemainderMeters:remainder,unaccountedMeters:unaccounted,varianceMeters:variance,closedWithoutRemainder:closed,shortfallMeters:closed&&variance!==null&&variance>=0?variance:null,overageMeters:variance!==null&&variance<0?f(-variance):null}
}
export function sumRollVariances(rows){
 if(!rows.length||rows.some(r=>!r||r.nominalMeters===null||r.grossMeters===null))return null
 const nominalMeters=plus(rows.map(r=>r.nominalMeters)),grossMeters=plus(rows.map(r=>r.grossMeters))
 return {nominalMeters,grossMeters,unaccountedMeters:f(nominalMeters-grossMeters),shortfallMeters:rows.every(r=>r.shortfallMeters!==null)?plus(rows.map(r=>r.shortfallMeters)):null}
}
