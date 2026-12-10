// #1078 initial offline native-engine regression; integration/CI still required.
import assert from 'node:assert/strict';
import core from '../d1-staging/app-native/match-engine.mjs';
const people=n=>Array.from({length:n},(_,i)=>({participationId:'P'+i,name:'架空'+i,attending:true,category:'member'}));
for(const [n,k,c] of [[2,2,1],[3,3,1],[6,2,2],[7,3,2],[10,2,2],[20,6,3],[40,8,4],[50,17,4],[50,2,4],[10,9,3]]){
 for(const seed of [17,37,101]){
  const roster=people(n),ids=roster.slice(0,k).map(p=>p.participationId),settings={enabledCourts:Array.from({length:c},(_,i)=>i+1),singlesIds:ids,excludedIds:[],fixedGroups:[]},history=[],counts=Array(n).fill(0);
  for(let i=1;i<=30;i++){
   const round=core.generateOne(roster,settings,history,i,seed+i*7919,40);assert.ok(round);
   const used=new Set();
   for(const court of round.courts){assert.equal(court.teamA.length,court.teamB.length);assert.ok([1,2].includes(court.teamA.length));for(const p of court.teamA.concat(court.teamB)){assert.ok(!used.has(p));used.add(p);assert.equal(ids.includes(p),court.teamA.length===1);counts[Number(p.slice(1))]++;}}
   history.push(round);
  }
  const feasible=counts.filter((_,j)=>j<k||n-k>=4);assert.ok(Math.max(...feasible)-Math.min(...feasible)<=2,JSON.stringify({n,k,c,seed,counts}));
 }
}
for(const n of [4,9,20,50]){
 const p=people(n),s={enabledCourts:[1,2,3,4],excludedIds:[],fixedGroups:[]},h=[];
 for(let i=1;i<=10;i++){const a=core.generateOne(p,s,h,i,17+i,40),b=core.generateOne(p,{...s,singlesIds:['P0']},h,i,17+i,40);assert.deepEqual(a,b);h.push(a);}
}
let st=core.create({practiceId:'PRACTICE',people:people(10),enabledCourts:[1,2],fixedGroups:[{groupId:'G1',participationIds:['P0','P1']}]});
assert.throws(()=>core.action(st,'singles',{operationId:'op-conflict',expectedSettingsVersion:1,singlesIds:['P0','P2']}),{code:'INVALID_GROUP'});
const next=core.action(st,'singles',{operationId:'op-confirm',expectedSettingsVersion:1,singlesIds:['P0','P2'],removeConflictingGroups:true});
assert.equal(next.settings.fixedGroups.length,0);assert.deepEqual(next.rounds,st.rounds);
const undone=core.action(next,'undo',{operationId:'op-undo-1',expectedSessionVersion:next.sessionVersion,expectedSettingsVersion:next.settingsVersion});
assert.equal(undone.settings.fixedGroups.length,1);assert.equal(undone.settings.singlesIds.length,0);
const regen=core.action(next,'regenerate',{operationId:'op-regen-1',expectedSessionVersion:next.sessionVersion});
assert.ok(regen.rounds.some(r=>r.courts.some(c=>c.teamA.length===1)));
console.log('#1078 initial mixed-match regression passed');
