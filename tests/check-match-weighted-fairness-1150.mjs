import assert from 'node:assert/strict';
import core from '../d1-staging/app-native/match-engine.mjs';
const ids='ABCDEFGHIJKLMNO'.split('');
const people=ids.map(participationId=>({participationId,attending:true}));
const settings={enabledCourts:[1,2,3],singlesIds:['A','B','C'],fixedGroups:[
 {groupId:'T',participationIds:['D','E','F']},
 {groupId:'P',participationIds:['G','H']}
]};
const old={state:'completed',courts:[{teamA:['A'],teamB:['B']},{teamA:['D','E','F'],teamB:['G','H']},{teamA:['I','J'],teamB:['K','L']}]};
assert.deepEqual([...core.roundPointUnits(old)],[
 ['A',5],['B',5],['D',3],['E',3],['F',3],['G',4],['H',4],['I',4],['J',4],['K',4],['L',4]
]);
for(const seed of [17,37,101]) {
 const args=[people,settings,[old],2,seed,48];
 const off=core.generateOne(...args);
 assert.deepEqual(core.generateOne(people,{...settings,weightedFairness:false},[old],2,seed,48),off);
 const on=core.generateOne(people,{...settings,weightedFairness:true},[old],2,seed,48);
 assert.equal(on.courts.length,3);
 const players=on.courts.flatMap(c=>c.teamA.concat(c.teamB));
 assert.equal(new Set(players).size,players.length);
 assert.ok(players.includes('C'),'lower-point singles player should be selected');
 assert.equal(players.filter(p=>['D','E','F'].includes(p)).length%3,0);
}
const s=core.create({practiceId:'test1150',people,...settings});
const update=(state,action,operationId,extra={})=>core.action(state,action,{operationId,expectedSessionVersion:state.sessionVersion,expectedSettingsVersion:state.settingsVersion,...extra});
assert.equal(s.settings.weightedFairness,undefined);
const on=update(s,'courts','enable1150',{enabledCourts:s.settings.enabledCourts,weightedFairness:true});
assert.equal(on.settings.weightedFairness,true);
assert.deepEqual(on.rounds,s.rounds);
assert.equal(update(on,'undo','undo1150').settings.weightedFairness,undefined);
const off=update(on,'courts','disable1150',{enabledCourts:on.settings.enabledCourts,weightedFairness:false});
assert.equal(off.settings.weightedFairness,undefined);
assert.equal(update(off,'undo','undooff1150').settings.weightedFairness,true);
console.log('Weighted fairness: points, mixed capacity, OFF parity, setting and undo passed');

function doublesPairingsAfterSingles(core,weightedFairness) {
 const roster='ABCD'.split('').map(participationId=>({participationId,attending:true}));
 const history=[{state:'completed',courts:[{teamA:['A'],teamB:['B']}]}];
 const seen=new Set();
 for(let n=2;n<=7;n++){
  const round=core.generateOne(roster,{enabledCourts:[1],weightedFairness},history,n,17+n*7919,60);
  assert.equal(round.courts.length,1);
  const {teamA,teamB}=round.courts[0];
  seen.add([teamA.slice().sort().join(''),teamB.slice().sort().join('')].sort().join('/'));
  history.push({...round,state:'completed'});
 }
 return seen.size;
}
assert.ok(doublesPairingsAfterSingles(core,true)>1,'ON must not lock all doubles into the same free pairs');
assert.ok(doublesPairingsAfterSingles(core,false)>1,'OFF must still rotate free pairs');
