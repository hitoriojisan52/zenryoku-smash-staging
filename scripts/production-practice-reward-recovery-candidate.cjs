'use strict';
// Shared plan builder for #1267, old five-practice rule. The aggregate
// SELECT remains a distinct read-only route. The fixed positive-only writer
// can call correctionPlan only via its separately owner-permitted workflow.
const reason=require('./production-bonus-migration-diagnostic-once.cjs');
const {mySmashRewardPending}=require('../d1-staging/app-native/my-smash-rewards.mjs');
const MAX_ENTRIES=1000,MAX_NORMAL_ABS=3,MAX_BONUS_ABS=24,MAX_PER_MEMBER=40;
const fail=c=>{throw Error('PROD_REWARD_RECOVERY_'+c)};
const need=(v,c)=>{if(!v)fail(c)};
function only(s,from,to){need(s.indexOf(from)>=0&&s.indexOf(from)===s.lastIndexOf(from),'SQL_SCOPE');return s.replace(from,to);}
const planRows="(SELECT json_group_array(json_array(source_id,kind,entries,delta)) FROM (SELECT * FROM diff LIMIT "+(MAX_PER_MEMBER+1)+"))";
// Canonical visitor source is the exact SQLite json_array(practice_id,
// participant_id) representation. The old reconciliation CTE intentionally
// extracts the practice from the first element, so this recovery must
// separately fail closed on malformed/extended/noncanonical visitor sources.
const invalidVisitor="(CASE WHEN kind<>'visitor' THEN 0 WHEN json_valid(source_id) THEN CASE WHEN json_type(source_id)='array' AND json_array_length(source_id)=2 AND json_type(source_id,'$[0]')='text' AND json_type(source_id,'$[1]')='text' AND length(json_extract(source_id,'$[0]'))>0 AND length(json_extract(source_id,'$[1]'))>0 AND source_id=json_array(json_extract(source_id,'$[0]'),json_extract(source_id,'$[1]')) THEN 0 ELSE 1 END ELSE 1 END)";
const planStats="(SELECT json_array(COUNT(*),COALESCE(SUM(CASE WHEN delta>0 THEN delta ELSE 0 END),0),COALESCE(SUM(CASE WHEN delta<0 THEN -delta ELSE 0 END),0),COALESCE(SUM(CASE WHEN kind='practice' THEN delta ELSE 0 END),0),COALESCE(MAX(ABS(delta)),0),COALESCE(SUM(typeof(delta)<>'integer' OR source_id IS NULL OR typeof(source_id)<>'text' OR source_id='' OR kind NOT IN ('practice','duty','shuttle','visitor') OR ABS(delta)<>CASE WHEN kind IN ('duty','shuttle') THEN 2 ELSE 3 END OR "+invalidVisitor+"<>0),0)) FROM diff)";
function writeSource(){
 const captured=mySmashRewardPending({prepare(sql){return{bind(...params){return{sql,params};}};}},'M-FICTIONAL','2026-12-28T00:00:00.000Z');
 const start='WITH params(member_id,at_raw) AS (VALUES(?,?)), ',tail=" SELECT CASE WHEN EXISTS(SELECT 1 FROM states WHERE state='unknown') THEN 2";
 need(captured.sql.startsWith(start)&&captured.sql.endsWith(' AS pending')&&captured.sql.indexOf(tail)>0&&captured.sql.indexOf(tail)===captured.sql.lastIndexOf(tail)&&captured.params.length===2&&(captured.sql.match(/\?/g)||[]).length===2,'SOURCE');
 const cte=only(captured.sql.slice(0,captured.sql.indexOf(tail)),start,'WITH params(member_id,at_raw) AS (VALUES(x.member_id,?1)), ');
 // The immediately preceding transaction guard checks the full production
 // proof and every count. This projection uses the same source CTE and
 // exact eligibility, without repeating the deeper diagnostic CTE.
 return "WITH recovery_members AS MATERIALIZED (SELECT m.member_id FROM members m JOIN app_smash_profiles p USING(member_id) WHERE m.active=1 AND p.consent='accepted' AND p.owner_enabled=1 AND p.developer_stopped=0), reasons AS MATERIALIZED (SELECT x.member_id,1 AS eligible,COALESCE((SELECT SUM(delta) FROM app_smash_ticket_journal j WHERE j.member_id=x.member_id AND kind IN ('practice','practice_adjust')),0) AS p,COALESCE((SELECT SUM(delta) FROM app_smash_ticket_journal j WHERE j.member_id=x.member_id AND kind IN ('practice_bonus','practice_bonus_adjust')),0) AS b, ("+cte+" SELECT json_array(0,0,0,0,json("+planRows+"),json("+planStats+"))) AS proof FROM recovery_members x)";
}
function source(){
 const base=reason.guardedSql(),prefix='SELECT * FROM (',marker=' SELECT (SELECT COUNT(*) FROM ready) AS ready';
 need(base.startsWith(prefix)&&base.endsWith(' FROM reasons)')&&base.indexOf(marker)===base.lastIndexOf(marker),'SQL_SCOPE');
 const offset=base.indexOf(marker);need(offset>0,'SQL_SCOPE');
 let head=base.slice(prefix.length,offset).trim().replace('?','?1');
 const totals=base.slice(offset,-1);
 // Embed the bounded plan in the existing canonical source probe. The
 // individual entries are intermediate SQL only, never returned by preview.
 head=only(head,'json_array(pending,unproved,missingReceipt,duplicateReceipt)','json_array(pending,unproved,missingReceipt,duplicateReceipt,json(planned),json(stats))');
 head=only(head,' AS duplicateReceipt))'," AS duplicateReceipt, "+planRows+" AS planned, "+planStats+" AS stats))");
 return {head,totals};
}
const stat=i=>"COALESCE(json_extract(proof,'$[5]["+i+"]'),0)";
const n=stat(0),add=stat(1),remove=stat(2),nextP='(p+'+stat(3)+')',max=stat(4),invalid=stat(5);
const bd='(('+nextP+'/15)*3-b)',future='(('+nextP+'/9)*3-('+nextP+'/15)*3)';
const positive=x=>'CASE WHEN '+x+'>0 THEN '+x+' ELSE 0 END',negative=x=>'CASE WHEN '+x+'<0 THEN -'+x+' ELSE 0 END';
const sum=x=>'COALESCE(SUM(CASE WHEN eligible=1 THEN '+x+' ELSE 0 END),0)';
function previewSql(){
 const {head,totals}=source();
 const invalidMember="eligible=1 AND (("+n+">0)<>rewardDiff OR "+n+">"+MAX_PER_MEMBER+" OR COALESCE(json_type(proof,'$[4]'),'')<>'array' OR COALESCE(json_type(proof,'$[5]'),'')<>'array' OR "+n+"<>COALESCE(json_array_length(json_extract(proof,'$[4]')),-1) OR "+nextP+"<0 OR typeof("+nextP+")<>'integer' OR "+nextP+"%3<>0 OR "+bd+"%3<>0 OR "+max+">"+MAX_NORMAL_ABS+" OR ABS("+bd+")>"+MAX_BONUS_ABS+" OR "+invalid+"<>0 OR "+future+"<0)";
 const otherReason="practiceNetInvalid+bonusNetInvalid+oldBonusMismatch+rewardUnknown+receiptMissing+receiptDuplicate+proofOther";
 const normalRows=sum(n),bonusRows=sum('('+bd+'<>0)'),totalRows='('+normalRows+'+'+bonusRows+')';
 const fields=[
 "(CASE WHEN (SELECT COUNT(*) FROM ready)=1 AND COALESCE(SUM("+otherReason+"),0)=0 AND COALESCE(SUM("+invalidMember+"),0)=0 AND "+totalRows+"<="+MAX_ENTRIES+" THEN 1 ELSE 0 END) AS planValid",
 normalRows+' AS normalEntries',bonusRows+' AS bonusEntries',totalRows+' AS correctionEntries',sum(add)+' AS normalAdd',sum(remove)+' AS normalRemove',sum(positive(bd))+' AS bonusAdd',sum(negative(bd))+' AS bonusRemove',
 sum("CASE WHEN "+n+">0 AND (SELECT COALESCE(SUM(j.delta),0) FROM app_smash_ticket_journal j WHERE j.member_id=reasons.member_id)+"+add+"-"+remove+"+"+bd+"<0 THEN 1 ELSE 0 END")+' AS negativeBalanceMembers',
 sum('('+future+'>0)')+' AS futureMembers',sum(future)+' AS futureTickets','COALESCE(MAX(CASE WHEN eligible=1 THEN '+future+' ELSE 0 END),0) AS futureMax'
 ];
 need(totals.endsWith(' FROM reasons'),'SQL_SCOPE');
 return checkedSql(head+totals.slice(0,-' FROM reasons'.length)+', '+fields.join(', ')+' FROM reasons');
}
const previewKeys=['planValid','normalEntries','bonusEntries','correctionEntries','normalAdd','normalRemove','bonusAdd','bonusRemove','negativeBalanceMembers','futureMembers','futureTickets','futureMax'];
function checkedSql(sql){need(!sql.includes(';')&&Buffer.byteLength(sql)<=32768,'SQL_SCOPE');return sql;}
function classifyPreview(row){
 need(row&&typeof row==='object'&&!Array.isArray(row)&&previewKeys.every(k=>Number.isSafeInteger(row[k])&&row[k]>=0),'SHAPE');
 const base=reason.classify(Object.fromEntries(Object.entries(row).filter(([k])=>!previewKeys.includes(k))));
 const x=Object.fromEntries(previewKeys.map(k=>[k,row[k]]));
 need(x.planValid===1&&base.blocked===base.rewardDiff&&base.reasonOverlap===0&&base.reasonMismatch===0&&base.reasonUnion===base.rewardDiff&&base.rewardUnknown===0&&base.receiptMissing===0&&base.receiptDuplicate===0&&base.proofOther===0&&base.oldBonusMismatch===0&&base.practiceNetInvalid===0&&base.bonusNetInvalid===0,'SOURCE_BLOCKED');
 need(x.correctionEntries===x.normalEntries+x.bonusEntries&&x.correctionEntries<=MAX_ENTRIES&&base.rewardDiff<=x.normalEntries&&x.normalEntries<=base.rewardDiff*MAX_PER_MEMBER&&x.bonusEntries<=base.rewardDiff&&x.negativeBalanceMembers<=base.rewardDiff&&x.normalAdd+x.normalRemove>=x.normalEntries&&x.normalAdd+x.normalRemove<=x.normalEntries*MAX_NORMAL_ABS&&x.bonusAdd+x.bonusRemove>=x.bonusEntries&&x.bonusAdd+x.bonusRemove<=x.bonusEntries*MAX_BONUS_ABS&&x.bonusAdd%3===0&&x.bonusRemove%3===0&&x.futureMembers<=base.eligible&&x.futureTickets%3===0&&x.futureTickets<=30000&&x.futureMax%3===0&&x.futureTickets>=x.futureMembers*3&&x.futureMax<=x.futureTickets&&x.futureTickets<=x.futureMax*x.futureMembers,'COUNTS');
 return {...base,...x};
}
// The separate executor must independently authorize the recorded aggregate preview,
// exact totals, source/version, a unique fixed permit-derived operation hash,
// quota, shared exclusion, one atomic D1 batch and no replay. This function is
// transport-free; the read path cannot call it.
function correctionPlan({at,operationHash,expected}){
 need(typeof at==='string'&&Number.isFinite(Date.parse(at))&&new Date(at).toISOString()===at&&/^[a-f0-9]{64}$/.test(operationHash||''),'PLAN');
 const x=classifyPreview(expected);need(x.correctionEntries>0,'NO_CHANGES');
 const prefix='SMASH-RECON-RECOVERY-'+operationHash, keys=Object.keys(x);
 need(keys.every(k=>/^[a-zA-Z]+$/.test(k)),'KEYS');
 const match=keys.map(k=>k+'='+x[k]).join(' AND '),prep=(sql,...params)=>({sql:checkedSql(sql),params});
 const absent="NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal WHERE operation_id=?2 OR substr(operation_id,1,length(?2)+1)=?2||':')";
 const post='planValid=1 AND blocked=0 AND rewardDiff=0 AND eligible='+x.eligible+' AND excluded='+x.excluded+' AND inactiveHistory='+x.inactiveHistory+' AND excludedResidual='+x.excludedResidual+' AND correctionEntries=0 AND pending='+x.futureMembers+' AND tickets='+x.futureTickets+' AND maxDelta='+x.futureMax;
 const head=writeSource(),field=i=>"json_extract(j.value,'$["+i+"]')";
 // Both normal and recalculated old bonus deltas are inserted using the same
 // before-image and one statement inside the caller's atomic batch.
 const normal="SELECT ?2||':'||"+field(0)+",member_id,CASE WHEN "+field(2)+"=0 THEN "+field(1)+" ELSE "+field(1)+"||'_adjust' END,"+field(0)+","+field(3)+",?1 FROM reasons CROSS JOIN json_each(proof,'$[4]') j WHERE eligible=1";
 const bonus="SELECT ?2,member_id,CASE WHEN EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.member_id=reasons.member_id AND j.kind IN ('practice_bonus','practice_bonus_adjust')) THEN 'practice_bonus_adjust' ELSE 'practice_bonus' END,'SMASH-PRACTICE-BONUS',"+bd+",?1 FROM reasons WHERE eligible=1 AND "+bd+"<>0";
 return Object.freeze([
  prep("SELECT CASE WHEN "+match+" AND "+absent+" THEN 1 ELSE json_extract('REWARD_RECOVERY_GUARD','$.ok') END AS authorized FROM ("+previewSql()+")",at,prefix),
  prep(head+" INSERT INTO app_smash_ticket_journal(operation_id,member_id,kind,source_id,delta,at_raw) "+normal+" UNION ALL "+bonus,at,prefix),
  prep("SELECT CASE WHEN changes()="+x.correctionEntries+" THEN 1 ELSE json_extract('REWARD_RECOVERY_COUNT','$.ok') END AS authorized"),
  prep("SELECT CASE WHEN "+post+" THEN 1 ELSE json_extract('REWARD_RECOVERY_POST','$.ok') END AS authorized FROM ("+previewSql()+")",at)

 ]);
}
module.exports={previewSql,classifyPreview,correctionPlan,MAX_ENTRIES};
