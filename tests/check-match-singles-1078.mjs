// #1078 initial offline native-engine regression; integration/CI still required.
import assert from 'node:assert/strict';
import core from '../d1-staging/app-native/match-engine.mjs';
const people=n=>Array.from({length:n},(_,i)=>({participationId:'P'+i,name:'架空'+i,attending:true,category:'member'}));
for(const [n,k,c] of [[2,2,1],[3,3,1],[6,2,2],[7,3,2],[10,2,2],[20,6,3],[29,7,3],[40,8,4],[50,17,4],[50,2,4],[10,9,3]]){
 for(const seed of [17,37,101]){
  const roster=people(n),ids=roster.slice(0,k).map(p=>p.participationId),settings={enabledCourts:Array.from({length:c},(_,i)=>i+1),singlesIds:ids,excludedIds:[],fixedGroups:[]},history=[],counts=Array(n).fill(0);
  const attainable=Math.min(c,Math.floor(k/2)+Math.floor((n-k)/4));
  for(let i=1;i<=30;i++){
   const round=core.generateOne(roster,settings,history,i,seed+i*7919,40);assert.ok(round);assert.equal(round.courts.length,attainable);
   const used=new Set();
   for(const court of round.courts){assert.equal(court.teamA.length,court.teamB.length);assert.ok([1,2].includes(court.teamA.length));for(const p of court.teamA.concat(court.teamB)){assert.ok(!used.has(p));used.add(p);assert.equal(ids.includes(p),court.teamA.length===1);counts[Number(p.slice(1))]++;}}
   history.push(round);
  }
  const feasible=counts.filter((_,j)=>j<k||n-k>=4);
  // Three singles players rotate one court; four doubles players must all
  // play to fill the other. After 30 rounds, 20 vs 30 is unavoidable.
  if(n===7&&k===3&&c===2){assert.deepEqual(counts,[20,20,20,30,30,30,30]);}
  else assert.ok(Math.max(...feasible)-Math.min(...feasible)<=2,JSON.stringify({n,k,c,seed,counts}));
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
// Explicit small-session creation and one-person fallback/recovery.
for(const n of [2,3]){const p=people(n),ids=p.slice(0,2).map(x=>x.participationId);const state=core.create({practiceId:'SMALL-'+n,people:p,singlesIds:ids,enabledCourts:[1],lookaheadCount:2});assert.ok(state.rounds.every(r=>r.courts.every(c=>c.teamA.length===1&&c.teamB.length===1)));assert.throws(()=>core.create({practiceId:'SMALL-BAD-'+n,people:p,singlesIds:[ids[0]],enabledCourts:[1]}),{code:'NO_FEASIBLE_MATCH'});}
const p12=people(12),cfg12={enabledCourts:[1,2,3],singlesIds:['P0','P1','P2'],excludedIds:[],fixedGroups:[{groupId:'G1',participationIds:['P3','P4','P5']},{groupId:'G2',participationIds:['P6','P7']}]},history12=[];
for(let i=1;i<=30;i++){const r=core.generateOne(p12,cfg12,history12,i,17+i,40);assert.equal(r.courts.length,3);for(const g of cfg12.fixedGroups){const hit=r.courts.flatMap(c=>[c.teamA,c.teamB]).find(t=>t.some(p=>g.participationIds.includes(p)));if(hit)assert.deepEqual(hit,g.participationIds);}history12.push(r);}
const fallback=core.generateOne(p12,{...cfg12,excludedIds:['P0','P1']},[],1,17,40);assert.ok(fallback.courts.every(c=>c.teamA.length>=2&&c.teamB.length>=2));assert.ok(fallback.courts.flatMap(c=>c.teamA.concat(c.teamB)).every(p=>!['P0','P1'].includes(p)));
const resumed=core.generateOne(p12,{...cfg12,excludedIds:['P1']},[fallback],2,18,40);assert.equal(resumed.courts.length,3);assert.ok(resumed.courts.some(c=>c.teamA.length===1&&c.teamB.length===1));
// Nonconsecutive enabled courts and excluded fixed-team member: only the
// feasible courts are filled, and the whole inactive fixed team sits out.
const sparse={...cfg12,enabledCourts:[1,3,4],excludedIds:['P3']};
const sr=core.generateOne(p12,sparse,[],1,17,40);assert.equal(sr.courts.length,2);assert.deepEqual(sr.courts.map(c=>c.courtNumber),[1,3]);assert.ok(sr.courts.flatMap(c=>c.teamA.concat(c.teamB)).every(p=>!['P3','P4','P5'].includes(p)));
assert.throws(()=>core.action(next,'singles',{operationId:'op-stale1',expectedSettingsVersion:1,singlesIds:[]}),{code:'VERSION_CONFLICT'});
assert.deepEqual(core.action(next,'singles',{operationId:'op-confirm',expectedSettingsVersion:1,singlesIds:['P0','P2'],removeConflictingGroups:true}),next);
console.log('#1078 mixed-match regression passed');
await import('./check-match-format-fairness-1078.mjs');

// #1172: normalize only the opponents; keep the chosen players and courts.
const letters=[...'ABCDEFGHIJKL'];
const rematchPeople=letters.map(participationId=>({participationId,attending:true}));
const singlesIds=letters.slice(0,4);
const singlePairs=r=>r.courts.filter(c=>c.teamA.length===1).map(c=>[...c.teamA,...c.teamB].sort().join('')).sort();
function bestUnseen(players,seen){
 if(!players.length)return 0;
 return Math.max(...players.slice(1).map((p,k)=>Number(!seen.has([players[0],p].sort().join('')))+
  bestUnseen(players.slice(1).filter((_,j)=>j!==k),seen)));
}
for(const weightedFairness of [false,true]){
 const st=core.create({practiceId:'MIXED-1172',people:rematchPeople,singlesIds,enabledCourts:[1,2,3,4],lookaheadCount:5,seed:17,candidateCount:120,weightedFairness});
 function assertOptimal(rounds){
  const seen=new Set();
  for(const r of rounds){
   const pairs=singlePairs(r);
   assert.equal(r.courts.length,4);
   assert.equal(pairs.filter(p=>!seen.has(p)).length,bestUnseen(pairs.join('').split(''),seen));
   for(const p of pairs)seen.add(p);
  }
  return seen;
 }
 assert.equal(assertOptimal(st.rounds.slice(0,3)).size,6);
 assertOptimal(st.rounds);
 const started=core.action(st,'start',{operationId:'1172-op-start',expectedSessionVersion:st.sessionVersion});
 const next=core.action(started,'advance',{operationId:'1172-op-advance',expectedSessionVersion:started.sessionVersion});
 const rebuilt=core.action(next,'regenerate',{operationId:'1172-op-regenerate',expectedSessionVersion:next.sessionVersion});
 assert.deepEqual(rebuilt.rounds.slice(0,2),next.rounds.slice(0,2));
 assert.equal(assertOptimal(rebuilt.rounds.slice(0,3)).size,6);
 const reversed=core.action(rebuilt,'undo',{operationId:'1172-op-undo',expectedSessionVersion:rebuilt.sessionVersion,expectedSettingsVersion:rebuilt.settingsVersion});
 assert.deepEqual(reversed.rounds,next.rounds);
}
const conf={enabledCourts:[1,2],singlesIds,excludedIds:[],fixedGroups:[]};
const fake=(state,a,b)=>({state,courts:[{teamA:a,teamB:b}]});
const regular=[fake('completed',['A'],['C']),fake('planned',['A'],['D'])];
const discarded=fake('not_played',['A'],['B']);
const doubles=fake('completed',['A','C'],['B','D']);
assert.deepEqual(singlePairs(core.generateOne(rematchPeople.slice(0,4),conf,[...regular,discarded,doubles],3,17,120)),['AB','CD']);
console.log('#1172 singles rematch regression passed');
