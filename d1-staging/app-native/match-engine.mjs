/** Based on gas-staging/コード.gs MatchEngine. Native lineup and singles pairing follow the approved saved-round policy. */
const engineScope={};
// ==================== MatchEngine.gs ====================
/* 全力☆スマッシュ 対戦表ドメインロジック v1.0
 * Pure JavaScript: browser, Node, Apps Script V8. No IO, no secret, no deployment.
 * participationId is the only match participant key. Display numbers are derived.
 */
(function (root) {
  'use strict';
  var RANK = {member:1, student:2, visitor:3, duty:4, shuttle:5,
    'メンバー':1,'学生':2,'ビジター':3,'当番担当':4,'シャトル担当':5};
  function fail(code, message) { var e = new Error(message); e.code = code; throw e; }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function name(s) { return String(s == null ? '' : s).replace(/[\s\u00a0\u3000\u2000-\u200b]+/g, ''); }
  function id(p) { return String(p.participationId || p.participantId || ''); }
  function attending(p) { return p.attending === true || p.attendance === 'attending' || p.attendance === '参加'; }
  function numbered(participants) {
    var seen = Object.create(null);
    return (participants || []).filter(attending).map(function (p) {
      var k = id(p); if (!k || seen[k]) fail('INVALID_ROSTER', '参加者IDが不正または重複しています');
      seen[k] = 1;
      var q = Object.assign({}, p, {participationId:k, displayName:name(p.displayName || p.name),
        sortName:name(p.nameKana || p.displayName || p.name)});
      return q;
    }).sort(function (a,b) {
      var ar = RANK[a.feeCategory || a.category] || 99, br = RANK[b.feeCategory || b.category] || 99;
      return ar-br || a.sortName.localeCompare(b.sortName,'ja') || a.displayName.localeCompare(b.displayName,'ja') || a.participationId.localeCompare(b.participationId);
    }).map(function (p,i) { p.number=i+1; return p; });
  }
  function validCourts(v) {
    if (!Array.isArray(v) || !v.length || v.length>4 || new Set(v).size !== v.length ||
        v.some(function (n) { return !Number.isInteger(n) || n<1 || n>4; })) fail('INVALID_COURTS','コートは1～4の番号を指定してください');
    return v.slice().sort(function(a,b){return a-b;});
  }
  function validGroups(groups, peopleIds) {
    var used = new Set();
    return (groups || []).filter(function (g) { return g.enabled !== false; }).map(function(g,i) {
      var members = (g.participationIds || g.members || []).slice();
      var kind = members.length === 2 ? 'pair' : members.length === 3 ? 'trio' : null;
      if (!kind) fail('INVALID_GROUP','固定グループは2人または3人です');
      if (new Set(members).size !== members.length) fail('INVALID_GROUP','固定グループ内に同一参加者がいます');
      members.forEach(function (m) {
        if (!peopleIds.has(m) || used.has(m)) fail('INVALID_GROUP','固定グループに不明または重複した参加者がいます');
        used.add(m);
      });
      return {groupId:String(g.groupId || 'G'+(i+1)), kind:kind, participationIds:members};
    });
  }
  // #1078: a preference belongs to the practice session, not the global user.
  function validSingles(ids, peopleIds, groups) {
    if(ids===undefined) return [];
    if(!Array.isArray(ids)||new Set(ids).size!==ids.length||
       ids.some(function(p){return typeof p!=='string'||!peopleIds.has(p);}))
      fail('INVALID_ROSTER','シングルス設定に不明または重複した参加者がいます');
    var selected=new Set(ids);
    if(groups.some(function(g){return g.participationIds.some(function(p){return selected.has(p);});}))
      fail('INVALID_GROUP','固定ペア・トリオとシングルスは同時に設定できません');
    return ids.slice();
  }
  function singlesContext(people,settings,context){
    var selected=new Set(validSingles(settings.singlesIds,new Set(people.map(id)),
      validGroups(settings.fixedGroups||[],new Set(people.map(id)))));
    var active=context.singles.filter(function(p){return selected.has(p);});
    return active.length>=2?active:[];
  }
  function rng(seed) { var s = (Number(seed)||1)>>>0; return function() { s=(Math.imul(1664525,s)+1013904223)>>>0; return s/4294967296; }; }
  function shuffle(xs, random) { var a=xs.slice(); for(var i=a.length-1;i>0;i--){var j=Math.floor(random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
  function pairKey(a,b) {return [a,b].sort().join('|');}
  function rosterContext(people, settings) {
    var roster=numbered(people), known=new Set(roster.map(id));
    var groups=validGroups(settings.fixedGroups || [], new Set((people||[]).map(id)));
    var excluded=new Set(settings.excludedIds || []);
    // If any member of a fixed group is excluded/absent, the entire group sits out.
    var groupMembers=new Set(), eligibleGroups=[];
    groups.forEach(function(g){g.participationIds.forEach(function(p){groupMembers.add(p);});
      if(g.participationIds.every(function(p){return known.has(p)&&!excluded.has(p);}))eligibleGroups.push(g);
    });
    var singles=roster.map(id).filter(function(p){return !excluded.has(p)&&!groupMembers.has(p);});
    var eligible=singles.slice();eligibleGroups.forEach(function(g){eligible.push.apply(eligible,g.participationIds);});
    return {singles:singles, groups:eligibleGroups, eligible:eligible, eligibleSet:new Set(eligible)};
  }
  function roundPeople(r) {var ids=[]; (r.courts || []).forEach(function(c){ids.push.apply(ids,c.teamA);ids.push.apply(ids,c.teamB);});return ids;}
  // One integer unit is 0.25 pt. Mixed courts score each side separately.
  function roundPointUnits(round) {
    var units=new Map();
    for(var court of round.courts||[])for(var team of [court.teamA,court.teamB]){
      var weight=team.length===1?5:team.length===3?3:4;
      for(var player of team)if(!units.has(player))units.set(player,weight);
    }
    return units;
  }
  function weightedHistory(history) {
    var units=new Map();
    for(var round of history||[])if(round.state!=='not_played'){
      for(var [player,weight] of roundPointUnits(round))units.set(player,(units.get(player)||0)+weight);
    }
    return units;
  }
  function pointRank(eligible,prior,round) {
    var current=roundPointUnits(round);
    return eligible.map(p=>(prior.get(p)||0)+(current.get(p)||0)).sort((a,b)=>a-b).map(n=>-n);
  }
  function opponentPairCounts(history) {
    var plays={}, pairs={}, opponents={}, pastRounds=[];
    (history||[]).forEach(function(r){
      if (r.state==='not_played') return;
      var current=new Set();
      (r.courts||[]).forEach(function(c){
        var aa=c.teamA, bb=c.teamB;
        aa.concat(bb).forEach(function(p){current.add(p);});
        [aa,bb].forEach(function(team){if(team.length===2&&!c.fixedPairIds?.includes(pairKey(team[0],team[1]))) {
          var k=pairKey(team[0],team[1]);pairs[k]=(pairs[k]||0)+1;
        }});
        aa.forEach(function(x){bb.forEach(function(y){var k=pairKey(x,y);opponents[k]=(opponents[k]||0)+1;});});
      });
      current.forEach(function(p){plays[p]=(plays[p]||0)+1;});
      pastRounds.push(current);
    });
    return {plays:plays,pairs:pairs,opponents:opponents,pastRounds:pastRounds};
  }
  function scoreCandidate(round, history, eligible, prepared) {
    var h=prepared||opponentPairCounts(history), after=Object.assign({},h.plays), current=new Set(roundPeople(round));
    eligible.forEach(function(x){after[x]=(after[x]||0)+(current.has(x)?1:0);});
    var nums=eligible.map(function(p){return after[p]||0;});
    var min=nums.length?Math.min.apply(null,nums):0,max=nums.length?Math.max.apply(null,nums):0;
    var mean=nums.reduce(function(a,b){return a+b;},0)/(nums.length||1);
    var fairness=nums.reduce(function(a,b){return a+Math.pow(b-mean,2);},0);
    var penalty=(max-min)*1600+fairness*170;
    (round.courts||[]).forEach(function(c){
      [c.teamA,c.teamB].forEach(function(team){
        if(team.length!==2) return;
        var k=pairKey(team[0],team[1]);if(c.fixedPairIds && c.fixedPairIds.includes(k))return;
        penalty+=Math.pow(h.pairs[k]||0,2)*35+(h.pairs[k]||0)*90;
      });
      c.teamA.forEach(function(a){c.teamB.forEach(function(b){var n=h.opponents[pairKey(a,b)]||0;penalty+=n*12+n*n*9;});});
    });
    if(h.pastRounds.length){
      var prev=h.pastRounds[h.pastRounds.length-1];
      eligible.forEach(function(p){if(prev.has(p)===current.has(p)) penalty += 5;});
    }
    penalty-=round.courts.length*100;
    return penalty;
  }
  function compareRanks(a,b) {
    for(var i=0;i<Math.min(a.length,b.length);i++)if(a[i]!==b[i])return a[i]-b[i];
    return b.length-a.length;
  }
  function courtFormat(court) {
    return court.teamA.length===1?'singles':Math.max(court.teamA.length,court.teamB.length)===3?'trio':'doubles';
  }
  // Each entry describes a full, feasible allocation. A fixed trio is one team
  // and can face either another trio or a two-person team.
  function mixedAllocations(courts,singles,pairs,trios) {
    var capacity=Math.min(courts,Math.floor(singles/2)+Math.floor((pairs+trios)/2)),out=[];
    if(!capacity)return out;
    for(var s=0;s<=Math.min(capacity,Math.floor(singles/2));s++){
      var sides=2*(capacity-s);
      for(var t=Math.max(0,sides-pairs);t<=Math.min(sides,trios);t++){
        var p=sides-t;
        for(var cross=t%2;cross<=Math.min(t,p);cross+=2)
          out.push({singles:s,pairs:p,trios:t,cross:cross});
      }
    }
    return out;
  }
  // Pair only the already selected singles players. Doubles opponents and
  // discarded rounds are not singles history.
  function singlesPairing(history) {
    var prior=new Map(),cache=new Map(),sequence=0;
    for(var round of history||[]){
      if(!['planned','running','completed'].includes(round.state))continue;
      sequence++;
      for(var court of round.courts||[]){
        if(court.teamA.length!==1||court.teamB.length!==1)continue;
        var key=pairKey(court.teamA[0],court.teamB[0]),old=prior.get(key);
        prior.set(key,{count:(old?.count||0)+1,last:sequence});
      }
    }
    return function(players){
      var key=JSON.stringify(players.slice().sort()),match=cache.get(key);
      if(match)return match;
      // At most eight selected players (four courts). Memoize subproblems
      // within each selected set and reuse the answer across candidate trials.
      var subsets=new Map([[0,{rank:[0,0,0],pairs:[]}]]);
      function solve(mask){
        if(subsets.has(mask))return subsets.get(mask);
        var first=31-Math.clz32(mask&-mask),rest=mask&~(1<<first),best;
        for(var i=first+1;i<players.length;i++)if(rest&(1<<i)){
          var pair=[players[first],players[i]],seen=prior.get(pairKey(...pair));
          var tail=solve(rest&~(1<<i)),rank=[
            tail.rank[0]+(seen?1:0),tail.rank[1]+(seen?.count||0),tail.rank[2]+(seen?.last||0)
          ];
          if(!best||compareRanks(rank,best.rank)<0)best={rank,pairs:[pair,...tail.pairs]};
        }
        subsets.set(mask,best);
        return best;
      }
      match=solve((1<<players.length)-1);
      cache.set(key,match);
      return match;
    };
  }
  function generateMixed(settings,history,roundNumber,seed,tries,context,singlePlayers){
    var singleSet=new Set(singlePlayers),loose=context.singles.filter(p=>!singleSet.has(p));
    var fixedPairs=context.groups.filter(g=>g.kind==='pair').map(g=>g.participationIds);
    var trios=context.groups.filter(g=>g.kind==='trio').map(g=>g.participationIds);
    var pairCount=fixedPairs.length+Math.floor(loose.length/2),enabled=validCourts(settings.enabledCourts);
    var alloc=mixedAllocations(enabled.length,singlePlayers.length,pairCount,trios.length);
    if(!alloc.length)return null;
    var eligible=singlePlayers.slice();
    if(pairCount+trios.length>=2){
      eligible.push(...fixedPairs.flat(),...trios.flat());
      if(loose.length>=2)eligible.push(...loose);
    }
    var prepared=opponentPairCounts(history),random=rng(seed),streak=new Map(),formats={singles:0,doubles:0,trio:0};
    for(var round of history||[])if(round.state!=='not_played')
      for(var court of round.courts)formats[courtFormat(court)]++;
    for(var p of eligible){
      var run=0;
      for(var i=prepared.pastRounds.length-1;i>=0;i--){
        var sign=prepared.pastRounds[i].has(p)?1:-1;
        if(run*sign<0)break;
        run+=sign;
      }
      streak.set(p,run);
    }
    var points=settings.weightedFairness===true?weightedHistory(history):null;
    var count=p=>points?(points.get(p)||0):(prepared.plays[p]||0),asc=(a,b)=>a-b;
    var byPriority=(a,b)=>count(a)-count(b)||streak.get(a)-streak.get(b);
    // Within each team size, picking the least-played members first maximizes
    // the sorted post-round counts. Compare every member of a saved group:
    // members can have different histories when the group was formed mid-session.
    function sortedTeams(teams,preferStreaks){
      return shuffle(teams,random).map(members=>{
        var runs=members.map(p=>streak.get(p));
        return {members,counts:members.map(count).sort(asc),
          longestRest:Math.max(0,...runs.map(n=>-n)),
          savedRest:runs.reduce((sum,n)=>sum+(1-Math.min(n,0))**2,0),
          longestRun:Math.max(0,...runs)};
      }).sort((a,b)=>compareRanks(a.counts,b.counts)||(preferStreaks &&
        (b.longestRest-a.longestRest||b.savedRest-a.savedRest||a.longestRun-b.longestRun)))
        .map(t=>t.members);
    }
    var fixedKeys=new Set(fixedPairs.map(t=>pairKey(...t))),pairSingles=singlesPairing(history);
    var best=null,bestRank=null;
    tries=Math.min(400,Math.max(1,Number(tries)||90));
    for(var iter=0;iter<Math.ceil(tries/alloc.length);iter++){
      var ss=shuffle(singlePlayers,random).sort(byPriority),dd=shuffle(loose,random).sort(byPriority);
      var pairs=fixedPairs.slice();
      for(var j=0;j+1<dd.length;j+=2)pairs.push([dd[j],dd[j+1]]);
      pairs=sortedTeams(pairs,iter%2===0);
      var triples=sortedTeams(trios,iter%2===0);
      for(var a of alloc){
        var courts=[],chosenS=shuffle(ss.slice(0,2*a.singles),random);
        // A provisional free pair selects two people for this allocation.
        // Partner selection must still be free to cross play-count cohorts.
        var selectedPairs=pairs.slice(0,a.pairs);
        var freePlayers=shuffle(selectedPairs.filter(t=>!fixedKeys.has(pairKey(...t))).flat(),random);
        var selectedFixed=selectedPairs.filter(t=>fixedKeys.has(pairKey(...t)));
        while(freePlayers.length)selectedFixed.push([freePlayers.pop(),freePlayers.pop()]);
        var chosenP=shuffle(selectedFixed,random),chosenT=shuffle(triples.slice(0,a.trios),random);
        function add(teamA,teamB){
          courts.push({teamA,teamB,fixedPairIds:[teamA,teamB].filter(t=>t.length===2)
            .map(t=>pairKey(...t)).filter(k=>fixedKeys.has(k))});
        }
        var singles=pairSingles(chosenS);
        for(var [left,right] of singles.pairs)add([left],[right]);
        for(var k=0;k<a.cross;k++)add(chosenP.pop(),chosenT.pop());
        while(chosenP.length)add(chosenP.pop(),chosenP.pop());
        while(chosenT.length)add(chosenT.pop(),chosenT.pop());
        var candidate={roundNumber,state:'planned',courts},current=new Set(roundPeople(candidate));
        var after=[],maxRest=0,restDebt=0,maxRun=0;
        for(var who of eligible){
          var playing=current.has(who),prior=streak.get(who);
          after.push(count(who)+(playing?1:0));
          if(playing)maxRun=Math.max(maxRun,Math.max(0,prior)+1);
          else {var rest=1-Math.min(0,prior);maxRest=Math.max(maxRest,rest);restDebt+=rest*rest;}
        }
        // Lexicographic max-min fairness sees improvements to any underserved
        // participant, even when a different resting player pins the global minimum.
        var rank=points?pointRank(eligible,points,candidate):after.sort(asc).map(n=>-n);
        rank.push(maxRest,restDebt,maxRun);
        var totals={...formats};
        for(var c of courts)totals[courtFormat(c)]++;
        rank.push(...Object.values(totals).sort(asc).map(n=>-n));
        rank.push(...singles.rank);
        rank.push(scoreCandidate(candidate,history,eligible,prepared));
        if(!bestRank||compareRanks(rank,bestRank)<0){best=candidate;bestRank=rank;}
      }
    }
    best.courts=shuffle(best.courts,random).map((c,i)=>({...c,courtNumber:enabled[i]}));
    return best;
  }
  function generateOne(people, settings, history, roundNumber, seed, tries) {
    var context=rosterContext(people,settings), random=rng(seed);
    var activeSingles=singlesContext(people,settings,context);
    if(activeSingles.length>=2||context.groups.some(g=>g.kind==='trio'))
      return generateMixed(settings,history,roundNumber,seed,tries,context,activeSingles);
    var fixedTeams=context.groups.map(function(g){return {members:g.participationIds.slice(),fixed:g.kind==='pair'};});
    var numTeams=fixedTeams.length+Math.floor(context.singles.length/2);
    var courtCount=Math.min(validCourts(settings.enabledCourts).length,Math.floor(numTeams/2));
    if(courtCount<1) return null;
    var best=null,bestScore=Infinity;
    // History is immutable within this candidate loop; calculate its statistics once.
    var prepared=opponentPairCounts(history),previousPlayCount=prepared.plays;
    var points=settings.weightedFairness===true?weightedHistory(history):null,bestRank=null;
    tries=Math.min(400,Math.max(1,Number(tries)||90));
    for(var iter=0;iter<tries;iter++){
      var loose=shuffle(context.singles,random),teams=fixedTeams.map(function(t){return {members:t.members.slice(),fixed:t.fixed};});
      if(points)loose.sort((a,b)=>(points.get(a)||0)-(points.get(b)||0));
      for(var i=0;i+1<loose.length;i+=2){teams.push({members:[loose[i],loose[i+1]],fixed:false});}
      // Fairness-first team selection with randomized tie-breaking, while the
      // complete scoring function still chooses among many candidate rounds.
      teams=teams.map(function(t){return Object.assign({},t,{
        selectionScore:t.members.reduce(function(acc,p){return acc+(points?(points.get(p)||0):(previousPlayCount[p]||0));},0)/t.members.length + random()*1.1
      });}).sort(function(a,b){return a.selectionScore-b.selectionScore;});
      // Vary court/team placement without changing the chosen participant set.
      var chosen=shuffle(teams.slice(0,2*courtCount),random);
      if(points){
        // Choose who plays by points first, then let the existing repeat
        // penalties compare different free partnerships. Never split a fixed pair.
        var free=shuffle(chosen.filter(t=>!t.fixed).flatMap(t=>t.members),random);
        chosen=chosen.map(t=>t.fixed?t:{members:[free.pop(),free.pop()],fixed:false});
      }
      var enabled=validCourts(settings.enabledCourts);
      var courts=[];
      for(var c=0;c<courtCount;c++){
        var a=chosen[2*c], b=chosen[2*c+1];
        courts.push({courtNumber:enabled[c],teamA:a.members,teamB:b.members,
          fixedPairIds:[a,b].filter(function(t){return t.fixed;}).map(function(t){return pairKey(t.members[0],t.members[1]);})});
      }
      var round={roundNumber:roundNumber,state:'planned',courts:courts};
      var sc=scoreCandidate(round,history,context.eligible,prepared);
      if(points){
        var rank=pointRank(context.eligible,points,round).concat(sc);
        if(!bestRank||compareRanks(rank,bestRank)<0){best=round;bestRank=rank;}
      }else if(sc<bestScore){best=round;bestScore=sc;}
    }
    return best;
  }
  function makeSettings(input) {
    var courts=validCourts(input.enabledCourts || [1,2,3]);
    var count=Number(input.lookaheadCount == null ? 5 : input.lookaheadCount);
    if(!Number.isInteger(count)||count<1||count>10)fail('INVALID_LOOKAHEAD','先行生成数は1～10で指定してください');
    var settings={enabledCourts:courts,lookaheadCount:count,excludedIds:(input.excludedIds||[]).slice(),fixedGroups:clone(input.fixedGroups||[])};
    if(input.singlesIds!==undefined)settings.singlesIds=clone(input.singlesIds);
    if(input.weightedFairness===true)settings.weightedFairness=true;
    if(typeof input.showParticipantNumbers==='boolean')settings.showParticipantNumbers=input.showParticipantNumbers;
    return settings;
  }
  function appendPlanned(state, input) {
    var c=state.rounds.filter(function(r){return r.state==='running'||r.state==='planned';}).length;
    // existing hidden planned rounds count too, so decreasing lookahead never discards them.
    var tries=Number(input?.candidateCount)||120;
    while(c < state.settings.lookaheadCount){
      var nextNumber=state.rounds.length?Math.max.apply(null,state.rounds.map(function(x){return x.roundNumber;}))+1:1;
      var next=generateOne(state.people,state.settings,state.rounds,nextNumber,
        state.seed+nextNumber*7919+state.generation*137,tries);
      if(!next)break;
      state.rounds.push(next);state.generation++;c++;
    }
  }
  function create(input) {
    if(!input||!input.practiceId)fail('BAD_REQUEST','練習IDが必要です');
    var people=clone(input.people||[]), settings=makeSettings(input);
    numbered(people);validSingles(settings.singlesIds,new Set(people.map(id)),validGroups(settings.fixedGroups,new Set(people.map(id))));
    var state={practiceId:String(input.practiceId),people:people,settings:settings,sessionState:'ready',
      currentRound:null,rounds:[],sessionVersion:1,settingsVersion:1,seed:Number(input.seed)||17,
      generation:0,lastProgress:null,lastAction:null,undoHistory:[],appliedOperations:{}};
    appendPlanned(state,input);
    if(!state.rounds.length)fail('NO_FEASIBLE_MATCH','対戦可能な2チームを構成できません');
    return state;
  }
  function checkLineup(state, round) {
    if(!round)fail('NO_NEXT_ROUND','次の試合がありません');
    // Existing rounds retain their generated teams. Only actual attendance/exclusion,
    // stopped courts and duplicate assignment can block their start. New fixed
    // groups (including group-wide exclusion for generation) are not retroactive.
    var excluded=new Set(state.settings.excludedIds||[]),eligible=new Set(numbered(state.people).map(id).filter(function(p){return !excluded.has(p);})),allowedCourts=new Set(state.settings.enabledCourts),seen=new Set(),invalid=[];
    round.courts.forEach(function(c){
      if(!allowedCourts.has(c.courtNumber))invalid.push('使用停止中のコート '+c.courtNumber);
      c.teamA.concat(c.teamB).forEach(function(p){
        if(!eligible.has(p))invalid.push('除外・欠席中の参加者 '+p);
        if(seen.has(p))invalid.push('参加者の重複 '+p);
        seen.add(p);
      });
    });
    if(invalid.length)fail('INVALID_LINEUP',invalid.join('、'));
  }
  function requireVersion(s,n){if(Number(n)!==s.sessionVersion)fail('VERSION_CONFLICT','他の担当者が試合を更新しました');}
  function requireSettingsVersion(s,n){if(Number(n)!==s.settingsVersion)fail('VERSION_CONFLICT','他の担当者が設定を更新しました');}
  // Undo entries keep only the fields that actually changed, not an entire
  // historical session. This makes repeated undo practical in GAS sheet storage.
  function packPlanned(rounds) {
    return rounds.filter(function(r){return r.state==='planned';}).map(function(r){
      return [r.roundNumber, r.courts.map(function(c){
        return [c.courtNumber,c.teamA,c.teamB,c.fixedPairIds||[]];
      })];
    });
  }
  function unpackPlanned(packed){
    return (packed||[]).map(function(v){
      return {roundNumber:v[0],state:'planned',courts:v[1].map(function(c){
        return {courtNumber:c[0],teamA:c[1],teamB:c[2],fixedPairIds:c[3]||[]};
      })};
    });
  }
  function snapshotForUndo(s,kind,input){
    var before;
    if(kind==='start'){
      var first=s.rounds.find(function(r){return r.state==='planned';});
      before={sessionState:s.sessionState,currentRound:s.currentRound,
        roundStates:first?[[first.roundNumber,first.state]]:[]};
    }else if(kind==='advance'){
      var next=s.rounds.find(function(r){return r.state==='planned';});
      var current=s.rounds.find(function(r){return r.roundNumber===s.currentRound;});
      before={sessionState:s.sessionState,currentRound:s.currentRound,
        roundCount:s.rounds.length,generation:s.generation,
        roundStates:[current,next].filter(Boolean).map(function(r){return [r.roundNumber,r.state];})};
    }else if(kind==='finish'){
      before={sessionState:s.sessionState,currentRound:s.currentRound,
        roundStates:s.rounds.filter(function(r){return r.state==='planned'||r.state==='running';})
          .map(function(r){return [r.roundNumber,r.state];})};
    }else if(kind==='regenerate'){
      before={planned:packPlanned(s.rounds),generation:s.generation};
    }else if(kind==='lookahead'){
      before={lookaheadCount:s.settings.lookaheadCount,roundCount:s.rounds.length,generation:s.generation};
    }else if(kind==='status'){
      before={excludedIds:clone(s.settings.excludedIds)};
    }else if(kind==='courts'){
      before={enabledCourts:clone(s.settings.enabledCourts)};
      if(input.weightedFairness!==undefined)before.weightedFairness=s.settings.weightedFairness===true;
    }else if(kind==='numberDisplay'){
      before={showParticipantNumbers:s.settings.showParticipantNumbers};
    }else if(kind==='groups'){
      before={fixedGroups:clone(s.settings.fixedGroups)};
    }else if(kind==='singles'){
      before={singlesIds:clone(s.settings.singlesIds||[]),fixedGroups:clone(s.settings.fixedGroups)};
    }else return null;
    return {kind:kind,operationId:input.operationId,before:before};
  }
  function restoreUndo(s,frame){
    var b=frame.before,k=frame.kind;
    if(k==='legacy'){
      s.rounds=clone(b.rounds);s.sessionState=b.sessionState;
      s.currentRound=b.currentRound;s.generation=b.generation;s.settings=clone(b.settings);
      return;
    }
    if(k==='start'||k==='advance'||k==='finish'){
      if(b.roundCount!==undefined)s.rounds=s.rounds.slice(0,b.roundCount);
      (b.roundStates||[]).forEach(function(pair){
        var r=s.rounds.find(function(x){return x.roundNumber===pair[0];});
        if(!r)fail('UNDO_NOT_ALLOWED','復元する試合が見つかりません');r.state=pair[1];
      });
      s.sessionState=b.sessionState;s.currentRound=b.currentRound;
      if(b.generation!==undefined)s.generation=b.generation;
    }else if(k==='regenerate'){
      s.rounds=s.rounds.filter(function(r){return r.state!=='planned';}).concat(unpackPlanned(b.planned));
      s.generation=b.generation;
    }else if(k==='lookahead'){
      s.settings.lookaheadCount=b.lookaheadCount;
      s.rounds=s.rounds.slice(0,b.roundCount);s.generation=b.generation;
    }else if(k==='status'){
      s.settings.excludedIds=clone(b.excludedIds);
    }else if(k==='courts'){
      s.settings.enabledCourts=clone(b.enabledCourts);
      if(b.weightedFairness===true)s.settings.weightedFairness=true;
      if(b.weightedFairness===false)delete s.settings.weightedFairness;
    }else if(k==='numberDisplay'){
      if(typeof b.showParticipantNumbers==='boolean')s.settings.showParticipantNumbers=b.showParticipantNumbers;
      else delete s.settings.showParticipantNumbers;
    }else if(k==='groups'){
      s.settings.fixedGroups=clone(b.fixedGroups);
    }else if(k==='singles'){
      s.settings.singlesIds=clone(b.singlesIds);s.settings.fixedGroups=clone(b.fixedGroups);
    }else fail('UNDO_NOT_ALLOWED','操作履歴を復元できません');
  }
  function ensureUndoHistory(s){
    if(Array.isArray(s.undoHistory))return;
    // A v0.10 session can preserve its last one-step undo during migration.
    var old=s.lastAction;
    if(old&&old.before&&old.afterSessionVersion===s.sessionVersion&&
      old.afterSettingsVersion===s.settingsVersion){
      s.undoHistory=[{kind:'legacy',operationId:old.operationId,before:old.before}];
    }else s.undoHistory=[];
  }
  function undoAvailable(state){
    return !!(state&&(Array.isArray(state.undoHistory)?state.undoHistory.length:
      state.lastAction&&state.lastAction.before));
  }
  function action(state, kind, input) {
    input=input||{};
    if(!state)fail('BAD_REQUEST','試合セッションがありません');
    if(!/^[A-Za-z0-9_-]{8,100}$/.test(String(input.operationId||'')))fail('BAD_REQUEST','操作IDが必要です');
    var fingerprint=JSON.stringify([kind,Object.keys(input).filter(function(k){return k!=='operationId';}).sort().map(function(k){return [k,input[k]];})]);
    var previous=state.appliedOperations[input.operationId];
    if(previous){if(previous!==fingerprint)fail('OP_ID_REUSE','操作IDの再利用を検知しました');return clone(state);}
    var s=clone(state),progress=['start','advance','finish','undo','regenerate','lookahead'].includes(kind);
    if(progress)requireVersion(s,input.expectedSessionVersion);
    else requireSettingsVersion(s,input.expectedSettingsVersion);
    // The current roster is refreshed independently; undo never changes attendance.
    ensureUndoHistory(s);
    if(kind==='undo')requireSettingsVersion(s,input.expectedSettingsVersion);
    var frame=kind==='undo'?null:snapshotForUndo(s,kind,input);
    if(kind==='start'){
      if(s.sessionState!=='ready')fail('INVALID_STATE','開始できない状態です');
      var first=s.rounds.find(function(r){return r.state==='planned';});checkLineup(s,first);
      first.state='running';s.currentRound=first.roundNumber;s.sessionState='running';s.sessionVersion++;
    }else if(kind==='advance'){
      if(s.sessionState!=='running')fail('INVALID_STATE','進行中ではありません');
      var next=s.rounds.find(function(r){return r.state==='planned';});checkLineup(s,next);
      var current=s.rounds.find(function(r){return r.roundNumber===s.currentRound;});
      current.state='completed';next.state='running';s.currentRound=next.roundNumber;
      appendPlanned(s,input);s.sessionVersion++;
    }else if(kind==='finish'){
      if(!['ready','running'].includes(s.sessionState))fail('INVALID_STATE','進行終了できません');
      s.rounds.forEach(function(r){if(r.state==='running')r.state='completed';else if(r.state==='planned')r.state='not_played';});
      s.sessionState='finished';s.sessionVersion++;
    }else if(kind==='undo'){
      var prior=s.undoHistory[s.undoHistory.length-1];
      if(!prior || (input.targetOperationId&&prior.operationId!==input.targetOperationId))
        fail('UNDO_NOT_ALLOWED','これ以上戻せる操作がありません');
      restoreUndo(s,prior);
      s.undoHistory.pop();
      // Both revisions remain monotonic: a stale browser cannot override the undo.
      s.sessionVersion++;s.settingsVersion++;s.lastProgress=null;
      var latest=s.undoHistory[s.undoHistory.length-1];
      s.lastAction=latest?{kind:latest.kind,operationId:latest.operationId}:null;
    }else if(kind==='regenerate'){
      if(s.sessionState==='finished')fail('INVALID_STATE','終了済みです');
      s.rounds=s.rounds.filter(function(r){return r.state!=='planned';});
      appendPlanned(s,input);s.sessionVersion++;s.lastProgress=null;
    }else if(kind==='lookahead'){
      var n=Number(input.count);if(!Number.isInteger(n)||n<1||n>10)fail('INVALID_LOOKAHEAD','先行生成数は1～10です');
      s.settings.lookaheadCount=n;
      if(s.sessionState!=='finished')appendPlanned(s,input);
      s.settingsVersion++;s.sessionVersion++;s.lastProgress=null;
    }else if(kind==='status'){
      var who=String(input.participationId||'');
      if(!s.people.some(function(p){return id(p)===who}))fail('NOT_FOUND','参加者IDが見つかりません');
      if(!['include','exclude'].includes(input.status))fail('BAD_REQUEST','状態は参加か除外です');
      var excluded=new Set(s.settings.excludedIds);
      if(input.status==='include')excluded.delete(who);else excluded.add(who);
      s.settings.excludedIds=Array.from(excluded);s.settingsVersion++;
    }else if(kind==='courts'){
      s.settings.enabledCourts=validCourts(input.enabledCourts);s.settingsVersion++;
      if(input.weightedFairness===true)s.settings.weightedFairness=true;
      if(input.weightedFairness===false)delete s.settings.weightedFairness;
    }else if(kind==='numberDisplay'){
      if(s.sessionState==='finished')fail('INVALID_STATE','終了済みです');
      if(typeof input.showParticipantNumbers!=='boolean')fail('BAD_REQUEST','項番表示設定が必要です');
      s.settings.showParticipantNumbers=input.showParticipantNumbers;s.settingsVersion++;
    }else if(kind==='groups'){
      var groups=validGroups(input.fixedGroups,new Set(s.people.map(id)));
      validSingles(s.settings.singlesIds,new Set(s.people.map(id)),groups);
      s.settings.fixedGroups=groups.map(function(g){return {groupId:g.groupId,participationIds:g.participationIds};});s.settingsVersion++;
    }else if(kind==='singles'){
      var known=new Set(s.people.map(id)),existing=validGroups(s.settings.fixedGroups,known);
      var selected=validSingles(input.singlesIds,known,[]);
      if(input.singlesIds===undefined)fail('BAD_REQUEST','シングルス設定が必要です');
      var selectedSet=new Set(selected);
      if(input.removeConflictingGroups===true)existing=existing.filter(function(g){
        return !g.participationIds.some(function(p){return selectedSet.has(p);});
      });
      validSingles(selected,known,existing);
      s.settings.singlesIds=selected;
      if(input.removeConflictingGroups===true)s.settings.fixedGroups=existing.map(function(g){
        return {groupId:g.groupId,participationIds:g.participationIds};
      });
      s.settingsVersion++;
    }else if(kind==='roster'){
      var p=clone(input.people||[]);numbered(p);validGroups(s.settings.fixedGroups,new Set(p.map(id)));
      if(s.settings.singlesIds!==undefined){var knownIds=new Set(p.map(id));s.settings.singlesIds=s.settings.singlesIds.filter(function(x){return knownIds.has(x);});}
      s.people=p;s.settingsVersion++;
    }else fail('BAD_REQUEST','不明な操作です');
    if(frame){
      s.undoHistory.push(frame);
      s.lastAction={kind:kind,operationId:input.operationId};
      s.lastProgress=null;
    }
    s.appliedOperations[input.operationId]=fingerprint;
    return s;
  }
  function visible(state){
    if(!state)return [];
    var active=state.rounds.filter(function(r){return r.state==='planned'||r.state==='running';});
    return active.slice(0,state.settings.lookaheadCount).map(function(r){return clone(r);});
  }
  var api={normalizeName:name,numbered:numbered,create:create,action:action,visible:visible,
    checkLineup:checkLineup,generateOne:generateOne,scoreCandidate:scoreCandidate,roundPointUnits:roundPointUnits,
    undoAvailable:undoAvailable};
  root.SMMatchCore=api;
})(engineScope);



export default engineScope.SMMatchCore;
