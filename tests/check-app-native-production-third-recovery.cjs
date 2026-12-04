'use strict';
const assert=require('node:assert/strict');
const {verifyInitialVersionInventory,versionHash}=require('../scripts/app-native-production-initialization-transport.cjs');
const {assertThirdHistory,createCombinedExecutor,secondExpected}=require('../scripts/app-native-production-third-recovery.cjs');
const ids=['11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333'];
const v={success:true,result:ids.map((id,i)=>({id,number:i+1,urls:[]})),result_info:{page:1,count:3,total_count:3,total_pages:1}};
assert.equal(verifyInitialVersionInventory(v,ids[2],versionHash(ids[1]),versionHash(ids[0])),true);
for(const change of [x=>x.result.pop(),x=>x.result_info.total_count=4,x=>x.result[0].number=3,x=>x.result[1].urls=['unexpected'],x=>x.result[0].id=ids[1]]){const x=structuredClone(v);change(x);assert.throws(()=>verifyInitialVersionInventory(x,ids[2],versionHash(ids[1]),versionHash(ids[0])),/THIRD_INVENTORY/);}
assert.throws(()=>verifyInitialVersionInventory(v,ids[2],versionHash(ids[1])),/RECOVERY_INVENTORY/);
assert.throws(()=>assertThirdHistory(secondExpected,{},Date.now()),/HISTORY_CAP/);
assert.throws(()=>createCombinedExecutor({env:{},event:{}}),/SCOPE/);
console.log('Production third-version inventory and scope checks PASS (offline only)');
