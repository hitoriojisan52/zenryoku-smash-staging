// Synthetic practice sessions. A trio is an intact three-person side, including 3v2.
import assert from 'node:assert/strict';
import core from '../d1-staging/app-native/match-engine.mjs';

function fixture(singles, trios, pairs, loose, courts) {
  const n = singles + 3*trios + 2*pairs + loose;
  const ids = Array.from({length:n}, (_,i) => 'P'+i);
  const people = ids.map(participationId => ({participationId, attending:true}));
  const groups = [];
  let offset = singles;
  for (const size of [...Array(trios).fill(3), ...Array(pairs).fill(2)]) {
    groups.push({participationIds:ids.slice(offset, offset+size)});
    offset += size;
  }
  return {people, settings:{singlesIds:ids.slice(0,singles), fixedGroups:groups,
    enabledCourts:[1,2,3,4].slice(0,courts)}, ids};
}

function checkSeries(args, seed, length, tries, requiredFormats) {
  const [s,t,p,l,c] = args;
  const {people, settings, ids} = fixture(...args);
  const effective = s>=2?s:0, free = l+s-effective;
  const sides = t+p+Math.floor(free/2);
  const capacity = Math.min(c, Math.floor(effective/2)+Math.floor(sides/2));
  const feasible = ids.filter((_,i) => i<effective || (sides>=2 &&
    (i>=s && i<s+3*t+2*p || free>=2)));
  const history = [], formats = {S:0,D:0,T:0};
  const stats = Object.fromEntries(ids.map(id=>[id,{plays:0,maxRest:0,maxRun:0,streak:0}]));
  for(let r=1; r<=length; r++) {
    const round = core.generateOne(people,settings,history,r,seed+r*7919,tries);
    if(!capacity){assert.equal(round,null);break;}
    assert.equal(round.courts.length,capacity);
    assert.deepEqual(round.courts.map(x=>x.courtNumber),settings.enabledCourts.slice(0,capacity));
    const used = new Set();
    for(const {teamA,teamB} of round.courts) {
      const size = Math.max(teamA.length,teamB.length);
      formats[['','S','D','T'][size]]++;
      for(const team of [teamA,teamB]) {
        assert.ok(team.length>=1 && team.length<=3);
        if(size!==1)assert.ok(team.length>=2);
        for(const id of team) {
          assert.ok(feasible.includes(id) && !used.has(id));
          assert.equal(effective>0 && settings.singlesIds.includes(id),size===1);
          used.add(id);
        }
        const group=settings.fixedGroups.find(g=>team.some(id=>g.participationIds.includes(id)));
        if(group)assert.deepEqual(team,group.participationIds);
        if(team.length===3)assert.ok(group);
      }
    }
    for(const id of ids) {
      const v=stats[id];
      if(used.has(id)){v.plays++;v.streak=Math.max(0,v.streak)+1;v.maxRun=Math.max(v.maxRun,v.streak);}
      else {v.streak=Math.min(0,v.streak)-1;v.maxRest=Math.max(v.maxRest,-v.streak);}
    }
    history.push(round);
  }
  if(length>=30 && capacity) {
    for(const id of feasible) assert.ok(stats[id].plays>0,JSON.stringify({args,seed,id,stats}));
    for(const format of requiredFormats)assert.ok(formats[format]>0,JSON.stringify({args,seed,formats}));
  }
  return {args,seed,length,formats,stats,capacity,feasible};
}

// Vary every headcount and court count, including insufficient players and a lone
// selected player. Each pattern keeps its real sizes at the roster boundaries.
let boundaryCases=0;
for(let n=2;n<=50;n++)for(let c=1;c<=4;c++) {
  for(const [s,t,p] of [[n,0,0],[0,0,0],[0,Math.floor(n/3),0],[Math.min(n,3),0,0],
    [Math.max(0,n-6),Math.min(2,Math.floor(n/3)),0],[0,Math.min(1,Math.floor(n/3)),0],
    [Math.min(3,n),Math.min(2,Math.floor((n-Math.min(3,n))/3)),0],[1,0,Math.floor((n-1)/4)]]) {
    const args=[s,t,p,n-s-3*t-2*p,c];
    checkSeries(args,17,1,1,[]);
    if(process.env.MATCH_FULL_SWEEP==='1'){
      const free=args[3]+(s===1?1:0),pairs=p+Math.floor(free/2);
      const formats=[...(s>=2?'S':''),...(pairs>=2?'D':''),...(t>0 && pairs+t>=2?'T':'')];
      for(const seed of [17,37,101])checkSeries(args,seed,30,12,formats);
    }
    boundaryCases++;
  }
}
const series=[
  [[3,1,1,4,2],'SDT'], [[3,0,0,8,2],'SD'], [[2,2,2,1,2],'SDT'],
  [[3,1,1,4,1],'SDT'], [[3,1,1,4,3],'SDT'], [[2,2,0,0,1],'ST'],
  [[0,2,0,0,1],'T'], [[0,1,0,2,1],'T'], [[0,1,0,4,1],'DT'],
  [[0,0,0,4,1],'D'], [[2,0,0,0,1],'S'], [[3,0,0,0,1],'S'],
  [[6,3,2,4,4],'SDT'], [[5,3,3,30,4],'SDT'], [[50,0,0,0,1],'S'],
  [[2,0,0,48,1],'SD'], [[1,1,2,7,2],'DT'], [[0,0,3,18,2],'D']
];
for(const [args,formats] of series)for(const seed of [17,37,101]) {
  const result=checkSeries(args,seed,50,120,formats);
  const players=result.feasible.map(id=>result.stats[id]);
  if(args.join() === '3,1,1,4,2'){
    assert.ok(Math.max(...players.map(p=>p.plays))-Math.min(...players.map(p=>p.plays))<=2);
    assert.ok(players.every(p=>p.maxRest<=3));
  }
  if(process.env.MATCH_METRICS==='1')console.log(JSON.stringify(result));
}

// Ordinary action path: saving settings preserves stored rounds. Replenishment
// and regeneration must both apply the new policy, with exact undo restoration.
const {people,settings}=fixture(3,1,1,4,2);
let state=core.create({practiceId:'MIXED',people,...settings,singlesIds:[],lookaheadCount:5});
let seq=0;
function act(kind,extra={}) {
  state=core.action(state,kind,{operationId:'mixed-op-'+(++seq),expectedSessionVersion:state.sessionVersion,
    expectedSettingsVersion:state.settingsVersion,...extra});
}
const saved=structuredClone(state.rounds);
act('singles',{singlesIds:settings.singlesIds});
assert.deepEqual(state.rounds,saved);
act('start');act('advance');
const running=structuredClone(state.rounds.filter(r=>r.state!=='planned'));
const before=structuredClone(state.rounds);
act('regenerate');
const isSingles=r=>r.courts.some(c=>c.teamA.length===1);
assert.deepEqual(state.rounds.filter(r=>r.state!=='planned'),running);
assert.ok(state.rounds.filter(r=>r.state==='planned').some(isSingles));
act('undo',{targetOperationId:'mixed-op-'+seq});
assert.deepEqual(state.rounds,before);
for(let i=0;i<12;i++)act('advance');
assert.ok(state.rounds.filter(r=>r.roundNumber>saved.length).some(isSingles));
for(const id of ['P0','P1'])act('status',{participationId:id,status:'exclude'});
act('regenerate');
let planned=state.rounds.filter(r=>r.state==='planned');
assert.ok(planned.length && planned.every(r=>!isSingles(r)));
assert.deepEqual(state.settings.singlesIds,settings.singlesIds);
assert.ok(planned.flatMap(r=>r.courts.flatMap(c=>[...c.teamA,...c.teamB])).every(id=>id!=='P0' && id!=='P1'));
act('status',{participationId:'P0',status:'include'});
act('regenerate');
assert.ok(state.rounds.filter(r=>r.state==='planned').some(isSingles));
// An absent fixed member takes their entire group out until all return.
act('roster',{people:people.map(p=>({...p,attending:p.participationId!=='P3'}))});
act('regenerate');
assert.ok(state.rounds.filter(r=>r.state==='planned').flatMap(r=>r.courts.flatMap(c=>[...c.teamA,...c.teamB])).every(id=>!['P3','P4','P5'].includes(id)));
act('roster',{people});
act('regenerate');
assert.ok(state.rounds.filter(r=>r.state==='planned').some(r=>r.courts.some(c=>[c.teamA,c.teamB].some(team=>team.length===3))));


// Four free players with unequal personal histories still have six legal
// partnerships when all must play. A fixed trio and fixed pair stay intact.
{
  const group=(...participationIds)=>({participationIds});
  const fixedGroups=[group('E','F','G'),group('H','I')];
  const people=Array.from('ABCDEFGHI',participationId=>({participationId,attending:true}));
  let st=core.create({practiceId:'PARTNERS',people,fixedGroups,enabledCourts:[1,2],
    lookaheadCount:4,excludedIds:['C','D','H']});
  let op=0;
  function action(kind,extra={}){
    st=core.action(st,kind,{operationId:'partners-'+(++op),expectedSessionVersion:st.sessionVersion,
      expectedSettingsVersion:st.settingsVersion,...extra});
  }
  action('start');
  for(const id of ['C','D','H'])action('status',{participationId:id,status:'include'});
  action('regenerate');
  for(let i=0;i<20;i++)action('advance');
  const partnerships=new Map();
  for(const round of st.rounds.slice(1,21)){
    assert.equal(round.courts.length,2);
    for(const team of round.courts.flatMap(c=>[c.teamA,c.teamB])){
      if(!team.every(p=>'ABCD'.includes(p)))continue;
      const key=team.slice().sort().join('');
      partnerships.set(key,(partnerships.get(key)||0)+1);
    }
  }
  assert.equal(partnerships.size,6);
  assert.ok(Math.max(...partnerships.values())-Math.min(...partnerships.values())<=3);
}

// Independent small-roster oracle. Enumerate player subsets and validate
// whole-group sides and even loose players before counting complete courts.
for(const args of [[3,1,1,4,2],[2,2,1,1,2],[0,1,2,3,1],[3,0,1,4,2]]){
  const {ids,people,settings}=fixture(...args),singles=new Set(settings.singlesIds);
  const grouped=new Set(settings.fixedGroups.flatMap(g=>g.participationIds));
  const legal=[];
  for(let mask=0;mask<2**ids.length;mask++){
    const chosen=ids.filter((_,i)=>mask & (1<<i));
    const s=chosen.filter(id=>singles.has(id)).length;
    const loose=chosen.filter(id=>!singles.has(id)&&!grouped.has(id)).length;
    const groups=settings.fixedGroups.map(g=>g.participationIds.filter(id=>chosen.includes(id)).length);
    if(s%2 || loose%2 || groups.some((n,i)=>n>0 && n!==settings.fixedGroups[i].participationIds.length))continue;
    const sides=groups.filter(Boolean).length+loose/2;
    const courts=(s+sides)/2;
    if(sides%2===0 && courts>0 && courts<=args[4])legal.push({courts,chosen});
  }
  const capacity=Math.max(...legal.map(x=>x.courts));
  const candidates=legal.filter(x=>x.courts===capacity);
  for(const seed of [17,37,101]){
    // Fixed groups can be registered after people accumulated different play counts.
    const history=[];
    for(let r=0;r<4;r++){
      const players=[ids[(r+seed)%ids.length],ids[(r+seed+1)%ids.length]];
      history.push({state:'completed',courts:[{teamA:players.slice(0,1),teamB:players.slice(1)}]});
    }
    const counts=ids.map(id=>history.filter(r=>r.courts.some(c=>[...c.teamA,...c.teamB].includes(id))).length);
    const vector=chosen=>counts.map((n,i)=>n+Number(chosen.includes(ids[i]))).sort((a,b)=>a-b);
    function compare(a,b){for(let i=0;i<a.length;i++)if(a[i]!==b[i])return b[i]-a[i];return 0;}
    const optimal=candidates.map(c=>vector(c.chosen)).sort(compare)[0];
    const round=core.generateOne(people,settings,history,5,seed,1);
    assert.equal(round.courts.length,capacity);
    assert.deepEqual(vector(round.courts.flatMap(c=>[...c.teamA,...c.teamB])),optimal);
  }
}

// Forming fixed groups mid-practice can give partners equal counts but quite
// different consecutive runs. Compare the longest active streak in each group.
{
  const people=Array.from('ABCDEFGWXYZ',participationId=>({participationId,attending:true}));
  const settings={enabledCourts:[1],excludedIds:Array.from('WXYZ'),
    fixedGroups:['AB','CD','EFG'].map(s=>({participationIds:Array.from(s)}))};
  const played=[[1,2,3,4,5,6,7,15],[8,9,10,11,12,13,14,15],
    [1,2,3,4,5,6,14,15],[1,2,3,4,5,6,14,15]];
  const history=Array.from({length:15},(_,i)=>({state:'completed',roundNumber:i+1,
    courts:played.flatMap((rounds,j)=>rounds.includes(i+1)?
      [{courtNumber:j+1,teamA:['ABCD'[j]],teamB:['WXYZ'[j]]}]:[])}));
  for(const seed of [17,37,101]){
    const r=core.generateOne(people,settings,history,16,seed,120);
    assert.deepEqual(r.courts.flatMap(c=>[...c.teamA,...c.teamB]).sort(),Array.from('CDEFG'));
  }
}
console.log('#1078 format fairness passed',boundaryCases,'boundary cases,',series.length*3,'50-round series');
