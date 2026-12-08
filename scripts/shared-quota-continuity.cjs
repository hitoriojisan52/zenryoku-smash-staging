'use strict';
// QUOTA-CONTINUITY-FOLLOWUP-20261203 GEN1; offline advisory only.
function planQuota(input) {
  // GEN65 (#517 7515230481): no recovery investigation solely for genuine NO_DATA.
  // Planning only. No output is a deployment permit; existing live gates remain mandatory.
  const result=(state,next,details={})=>({state,next,remoteAuthorized:false,...details});
  if(!input||typeof input!=="object")return result("INVALID_INPUT","CONTINUE_INDEPENDENT");
  if(input.operation==="offline")return result("OFFLINE_CONTINUE","CONTINUE_INDEPENDENT");
  const limits={d1RowsRead:5000000,d1RowsWritten:100000,workerRequests:100000};
  const metric=input.metric,limit=Object.hasOwn(limits,metric)?limits[metric]:undefined;
  const validCount=v=>Number.isSafeInteger(v)&&v>=0;
  const now=input.now;
  if(input.operation!=="remote"||!limit||typeof input.scope!=="string"||!["stage","production"].includes(input.scope)||!validCount(now)||now>8640000000000000)
    return result("INVALID_INPUT","CONTINUE_INDEPENDENT");
  const day=new Date(now).toISOString().slice(0,10);
  const sameScope=x=>x&&x.scope===input.scope&&x.metric===metric;
  const fresh=x=>sameScope(x)&&x.day===day&&validCount(x.observedAt)&&x.observedAt<=now&&now-x.observedAt<=300000&&new Date(x.observedAt).toISOString().slice(0,10)===day;
  const evidence=input.evidence;
  if(evidence==null)return result("NOT_CHECKED","REQUEST_APPROVED_READ_ONLY_CHECK");
  if(!sameScope(evidence))return result("SCOPE_MISMATCH","REQUEST_APPROVED_READ_ONLY_CHECK");
  if(!fresh(evidence))return result("STALE_EVIDENCE","REQUEST_APPROVED_READ_ONLY_CHECK");
  if(typeof evidence.runId!=="string"||!/^[1-9]\d{0,19}$/.test(evidence.runId)||typeof evidence.head!=="string"||!/^[a-f0-9]{40}$/.test(evidence.head))
    return result("UNVERIFIED_EVIDENCE","VERIFY_EXISTING_RUN");
  if(evidence.state!=="MEASURED"){
    const reasons={NO_DATA:"USE_APPROVED_OPERATION_POLICY_NO_RECOVERY",UNAVAILABLE:"CHECK_TRANSPORT_BEFORE_RETRY",RATE_LIMIT:"RESPECT_RATE_LIMIT",ACCESS_DENIED:"CHECK_EXISTING_PERMISSION",CONFIG:"CHECK_EXISTING_CONFIGURATION",GRAPHQL_ERROR:"CHECK_QUERY_OR_PROVIDER",HTTP_ERROR:"CHECK_PROVIDER_STATUS",INVALID_RESPONSE:"CHECK_RESPONSE_CONTRACT",UNKNOWN:"INVESTIGATE_EXISTING_RUN"};
    const state=Object.hasOwn(reasons,evidence.state)?evidence.state:"UNKNOWN";
    return result(state,reasons[state]);
  }
  if(!validCount(evidence.used))return result("UNKNOWN_USAGE","VERIFY_EXISTING_RUN");
  // The future adapter must prove completeness and account mapping; do not trust arbitrary comment data.
  const reservation=input.reservation;
  if(!fresh(reservation)||reservation.complete!==true||![reservation.unreflected,reservation.parallel,reservation.normalReserve,input.operationEstimate].every(validCount))
    return result("FORECAST_UNKNOWN","RECONCILE_RESERVATIONS",{used:evidence.used,limit});
  const predicted=evidence.used+reservation.unreflected+reservation.parallel+reservation.normalReserve+input.operationEstimate;
  if(!validCount(predicted))return result("FORECAST_UNKNOWN","RECONCILE_RESERVATIONS");
  const strict=input.scope==="production"||input.policy!=="ordinary-stage";
  const ratio=predicted/limit;
  const details={used:evidence.used,limit,predicted,remaining:Math.max(0,limit-predicted),observedAt:evidence.observedAt};
  if(ratio>=0.9||(strict&&ratio>=0.7))return result("RESERVE_STOP","HOLD_REMOTE_CONTINUE_INDEPENDENT",details);
  if(ratio>=0.8&&input.essential!==true)return result("NONESSENTIAL_HOLD","HOLD_REMOTE_CONTINUE_INDEPENDENT",details);
  return result(ratio>=0.7?"HEADROOM_WARNING":"HEADROOM_ESTIMATE","REQUIRE_EXISTING_FRESH_GATE",details);
}
function selfTest(){
 const now=Date.parse("2026-12-03T04:00:00Z"),day="2026-12-03",metric="d1RowsRead",scope="stage",common={scope,metric,day,observedAt:now-1000};
 const evidence={...common,state:"MEASURED",used:100000,runId:"123",head:"a".repeat(40)};
 const reservation={...common,complete:true,unreflected:10000,parallel:100000,normalReserve:500000};
 const input={operation:"remote",scope,metric,now,evidence,reservation,operationEstimate:110000,policy:"ordinary-stage"};
 let count=0;
 const check=(change,expected)=>{const r=planQuota({...input,...change});if(r.state!==expected||r.remoteAuthorized!==false)throw Error("case "+count+": expected "+expected+" got "+r.state);count++;return r;};
 check({operation:"offline",evidence:null},"OFFLINE_CONTINUE");
 check({evidence:null},"NOT_CHECKED");
 check({evidence:{...evidence,scope:"production"}},"SCOPE_MISMATCH");
 check({evidence:{...evidence,observedAt:now-300001}},"STALE_EVIDENCE");
 check({evidence:{...evidence,day:"2026-12-02"}},"STALE_EVIDENCE");
 check({evidence:{...evidence,observedAt:now+1}},"STALE_EVIDENCE");
 check({evidence:{...evidence,runId:""}},"UNVERIFIED_EVIDENCE");
 for(const state of ["NO_DATA","UNAVAILABLE","RATE_LIMIT","ACCESS_DENIED","CONFIG","GRAPHQL_ERROR","HTTP_ERROR","INVALID_RESPONSE","UNKNOWN"])check({evidence:{...evidence,state}},state);
 const missing=check({evidence:{...evidence,state:"NO_DATA",used:undefined}},"NO_DATA");
 if(missing.next!=="USE_APPROVED_OPERATION_POLICY_NO_RECOVERY"||Object.hasOwn(missing,"used")||Object.hasOwn(missing,"remaining"))throw Error("missing is not measured or authorized");
 if(check({evidence:{...evidence,state:"RATE_LIMIT"}},"RATE_LIMIT").next!=="RESPECT_RATE_LIMIT"||check({evidence:{...evidence,state:"ACCESS_DENIED"}},"ACCESS_DENIED").next!=="CHECK_EXISTING_PERMISSION")throw Error("protected failure");
 check({evidence:{...evidence,used:null}},"UNKNOWN_USAGE");
 check({evidence:{...evidence,used:-1}},"UNKNOWN_USAGE");
 check({evidence:{...evidence,used:0}},"HEADROOM_ESTIMATE");
 check({reservation:null},"FORECAST_UNKNOWN");
 check({reservation:{...reservation,complete:false}},"FORECAST_UNKNOWN");
 check({reservation:{...reservation,parallel:null}},"FORECAST_UNKNOWN");
 check({reservation:{...reservation,observedAt:now-300001}},"FORECAST_UNKNOWN");
 check({operationEstimate:undefined},"FORECAST_UNKNOWN");
 if(check({},"HEADROOM_ESTIMATE").predicted!==820000)throw Error("sum");
 check({evidence:{...evidence,used:2800000}},"HEADROOM_WARNING");
 check({evidence:{...evidence,used:3280000}},"NONESSENTIAL_HOLD");
 check({evidence:{...evidence,used:3280000},essential:true},"HEADROOM_WARNING");
 check({evidence:{...evidence,used:3780000},essential:true},"RESERVE_STOP");
 check({evidence:{...evidence,used:2780000},policy:"unknown"},"RESERVE_STOP");
 check({scope:"production",evidence:{...evidence,scope:"production",used:2780000},reservation:{...reservation,scope:"production"}},"RESERVE_STOP");
 check({metric:"workerRequests",evidence:{...evidence,metric:"workerRequests",used:1000},reservation:{...reservation,metric:"workerRequests",unreflected:0,parallel:0,normalReserve:5000},operationEstimate:1000},"HEADROOM_ESTIMATE");
 check({metric:"d1RowsWritten",evidence:{...evidence,metric:"d1RowsWritten",used:90000},reservation:{...reservation,metric:"d1RowsWritten",unreflected:0,parallel:0,normalReserve:0},operationEstimate:0},"RESERVE_STOP");
 check({metric:"constructor"},"INVALID_INPUT");
 return count;
}
function parseOrdinaryQuotaLog(log,run,metric){
 // Caller must bind the GitHub API's run/job/step identity and fixed account mapping
 // before presenting this as evidence. Never use it as a fresh deployment gate.
 if(typeof log!=="string"||log.length>20000000||!run||run.scope!=="stage"||
    !/^[1-9]\d{0,19}$/.test(run.runId??"")||!/^[a-f0-9]{40}$/.test(run.head??"")||
    !["d1RowsRead","d1RowsWritten"].includes(metric))return null;
 const rows=log.split(/\r?\n/);
 const matches=[];
 const codes=["CONFIG","UNAVAILABLE","ACCESS_DENIED","RATE_LIMIT","HTTP_ERROR","INVALID_RESPONSE","GRAPHQL_ERROR","NO_DATA","UNKNOWN","RESERVE"];
 for(const line of rows){
  const m=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z) (ZS_APP_STAGE_ORDINARY_QUOTA: (.+)|ZS_APP_STAGE_QUOTA_PREFLIGHT_([A-Z_]+))$/.exec(line);
  if(!m)continue;
  const loggedAt=Date.parse(m[1]);
  if(!Number.isFinite(loggedAt))return null;
  if(m[4]){
   if(!codes.includes(m[4]))return null;
   matches.push({state:m[4],observedAt:loggedAt,day:new Date(loggedAt).toISOString().slice(0,10)});
   continue;
  }
  let q;try{q=JSON.parse(m[3]);}catch{return null;}
  if(!q||!["ordinary-code-90","existing-70"].includes(q.policy)||typeof q.withinReserve!=="boolean"||![q.rowsRead,q.rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0))return null;
  const at=Date.parse(q.observedAt);
  if(!Number.isFinite(at)||at>loggedAt||loggedAt-at>300000||q.day!==new Date(at).toISOString().slice(0,10)||q.day!==new Date(loggedAt).toISOString().slice(0,10))return null;
  matches.push({state:"MEASURED",observedAt:at,day:q.day,used:metric==="d1RowsRead"?q.rowsRead:q.rowsWritten,withinReserve:q.withinReserve});
 }
 const measured=matches.filter(x=>x.state==="MEASURED");
 const failures=matches.filter(x=>x.state!=="MEASURED");
 if(measured.length>1||failures.length>1||matches.length===0)return null;
 if(measured.length&&failures.length){
  if(failures[0].state!=="RESERVE"||measured[0].withinReserve!==false||measured[0].day!==failures[0].day||failures[0].observedAt<measured[0].observedAt||failures[0].observedAt-measured[0].observedAt>300000)return null;
 }
 const e=measured[0]??failures[0];
 if(e.state==="RESERVE")return null;
 const {withinReserve,...safe}=e;
 return {...safe,scope:run.scope,metric,runId:run.runId,head:run.head};
}
function logSelfTest(){
 const run={scope:"stage",runId:"123",head:"a".repeat(40)};
 const missing="2026-12-03T00:09:48.6194490Z ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA";
 const valid='2026-12-03T00:25:12.6269174Z ZS_APP_STAGE_ORDINARY_QUOTA: {"day":"2026-12-03","observedAt":"2026-12-03T00:25:11.083Z","rowsRead":2931,"rowsWritten":34,"withinReserve":true,"policy":"ordinary-code-90"}';
 let n=0;const check=(condition)=>{if(!condition)throw Error("log test "+n);n++;};
 check(parseOrdinaryQuotaLog(missing,run,"d1RowsRead")?.state==="NO_DATA");
 check(parseOrdinaryQuotaLog(valid,run,"d1RowsRead")?.used===2931);
 check(parseOrdinaryQuotaLog(valid,run,"d1RowsWritten")?.used===34);
 check(parseOrdinaryQuotaLog(valid,run,"workerRequests")===null);
 check(parseOrdinaryQuotaLog(valid,{...run,scope:"production"},"d1RowsRead")===null);
 check(parseOrdinaryQuotaLog(valid,{...run,head:"bad"},"d1RowsRead")===null);
 check(parseOrdinaryQuotaLog(valid+"\n"+valid,run,"d1RowsRead")===null);
 check(parseOrdinaryQuotaLog(valid+"\n"+missing,run,"d1RowsRead")===null);
 check(parseOrdinaryQuotaLog(valid.replace("2931","-1"),run,"d1RowsRead")===null);
 check(parseOrdinaryQuotaLog(valid.replace("2026-12-03T00:25:11.083Z","2026-12-02T23:59:59.000Z"),run,"d1RowsRead")===null);
 check(parseOrdinaryQuotaLog("no quota log",run,"d1RowsRead")===null);
 check(parseOrdinaryQuotaLog(valid.replace("2931","0"),run,"d1RowsRead")?.used===0);
 check(parseOrdinaryQuotaLog(valid.replace("withinReserve\":true","withinReserve\":false")+"\n2026-12-03T00:25:13.000Z ZS_APP_STAGE_QUOTA_PREFLIGHT_RESERVE",run,"d1RowsRead")?.used===2931);
 check(parseOrdinaryQuotaLog(valid+"\n2026-12-03T00:25:13.000Z ZS_APP_STAGE_QUOTA_PREFLIGHT_RESERVE",run,"d1RowsRead")===null);
 return n;
}
// GEN24: the shared arithmetic for the already-approved theoretical path.
// This is an advisory calculation, never a credential, a reservation claim,
// or evidence that all account activity was actually captured. The original
// measured gate and its output contract are unchanged.
function planTheoreticalQuota(input){
 const result=(state,details={})=>({state,remoteAuthorized:false,...details});
 const limits={d1RowsRead:5000000,d1RowsWritten:100000,workerRequests:100000};
 const isCount=v=>Number.isSafeInteger(v)&&v>=0;
 const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const proofId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
 if(!input||typeof input!=='object'||!['stage','production'].includes(input.scope)||!Object.hasOwn(limits,input.metric)||!isCount(input.now)||input.now>8640000000000000||!/^([a-f0-9]{64})$/.test(input.accountFingerprint||''))return result('INVALID_INPUT');
 const limit=limits[input.metric],day=new Date(input.now).toISOString().slice(0,10),threshold=limit*7/10;
 if(input.measurementState!=='NO_DATA')return result('NOT_ELIGIBLE');
 const same=x=>x&&x.scope===input.scope&&x.metric===input.metric&&x.accountFingerprint===input.accountFingerprint;
 const b=input.base,c=input.coverage,r=input.reservation,p=input.operation;
 if(!same(b)||!validDay(b.day)||b.day>day||!isCount(b.upper)||!isCount(b.observedAt)||b.observedAt>input.now||new Date(b.observedAt).toISOString().slice(0,10)!==b.day||!proofId(b.proofId))return result('BASE_UNKNOWN');
 // Even across a proven UTC reset, a missing new baseline is carried,
 // not discarded. An independently proven new-day bound may replace it
 // only when supplied as the new base with complete coverage.
 if(!same(c)||c.complete!==true||c.from!==b.observedAt||c.through>input.now||!isCount(c.through)||input.now-c.through>300000||c.through<c.from||!proofId(c.proofId)||![c.consumedUpper,c.unknownUpper,c.normalUpper,c.margin,c.fixedReserve].every(isCount)||c.fixedReserve===0)return result('COVERAGE_UNKNOWN');
 if(!same(r)||r.complete!==true||r.day!==day||!isCount(r.observedAt)||r.observedAt>input.now||input.now-r.observedAt>300000||!isCount(r.parallelUpper)||!proofId(r.proofId)||!proofId(r.generation))return result('RESERVATION_UNKNOWN');
 if(!same(p)||p.day!==day||!proofId(p.id)||!proofId(p.proofId)||!isCount(p.max)||p.reserved!==true||p.generation!==r.generation)return result('OPERATION_UNKNOWN');
 const upper=b.upper+c.consumedUpper+c.unknownUpper+r.parallelUpper+p.max+c.normalUpper+c.margin+c.fixedReserve;
 if(!isCount(upper))return result('BOUND_OVERFLOW');
 return result(upper<threshold?'THEORETICAL_HEADROOM':'RESERVE_STOP',{upper,threshold,limit,day,carriedPriorDay:b.day!==day});
}
function theoreticalSelfTest(){
 const now=Date.parse('2026-12-07T01:00:00Z'),day='2026-12-07',scope='production',metric='d1RowsRead',accountFingerprint='a'.repeat(64),common={scope,metric,accountFingerprint};
 const base={...common,day:'2026-12-06',observedAt:Date.parse('2026-12-06T23:30:00Z'),upper:10000,proofId:'base'};
 const coverage={...common,complete:true,from:base.observedAt,through:now,proofId:'coverage',consumedUpper:20000,unknownUpper:30000,normalUpper:40000,margin:50000,fixedReserve:100000};
 const reservation={...common,day,observedAt:now,complete:true,parallelUpper:60000,proofId:'reservation',generation:'g1'};
 const operation={...common,day,id:'run5',proofId:'intent',max:6144,reserved:true,generation:'g1'};
 const input={...common,now,measurementState:'NO_DATA',base,coverage,reservation,operation};
 let n=0;
 const check=(change,state)=>{const x=planTheoreticalQuota({...input,...change});if(x.state!==state||x.remoteAuthorized!==false)throw Error('theoretical '+n+': '+x.state);n++;return x};
 const x=check({},'THEORETICAL_HEADROOM');if(x.upper!==316144||x.carriedPriorDay!==true)throw Error('theoretical sum');
 for(const state of ['ACCESS_DENIED','RATE_LIMIT','GRAPHQL_ERROR','UNAVAILABLE','INVALID_RESPONSE','UNKNOWN','MEASURED'])check({measurementState:state},'NOT_ELIGIBLE');
 for(const b of [null,{...base,accountFingerprint:'b'.repeat(64)},{...base,upper:null},{...base,day},{...base,observedAt:now+1}])check({base:b},'BASE_UNKNOWN');
 for(const c of [null,{...coverage,complete:false},{...coverage,from:base.observedAt+1},{...coverage,through:now-300001},{...coverage,through:now+1},{...coverage,unknownUpper:null},{...coverage,normalUpper:null},{...coverage,fixedReserve:0},{...coverage,metric:'workerRequests'}])check({coverage:c},'COVERAGE_UNKNOWN');
 for(const r of [null,{...reservation,complete:false},{...reservation,day:base.day},{...reservation,observedAt:now-300001},{...reservation,parallelUpper:null},{...reservation,generation:''}])check({reservation:r},'RESERVATION_UNKNOWN');
 for(const p of [null,{...operation,reserved:false},{...operation,generation:'g2'},{...operation,max:null},{...operation,day:base.day}])check({operation:p},'OPERATION_UNKNOWN');
 check({base:{...base,upper:3193856}},'RESERVE_STOP'); // exact 70% edge
 check({base:{...base,upper:3193855}},'THEORETICAL_HEADROOM');
 check({base:{...base,upper:Number.MAX_SAFE_INTEGER}},'BOUND_OVERFLOW');
 check({metric:'storage'},'INVALID_INPUT');
 // No cross-account/cross-metric reuse: rebuild all scope objects.
 for(const [m,max,threshold] of [['d1RowsWritten',0,70000],['workerRequests',1000,70000]]){
  const c={...common,metric:m};const v=planTheoreticalQuota({...input,...c,base:{...base,...c,upper:100},coverage:{...coverage,...c,consumedUpper:100,unknownUpper:100,normalUpper:100,margin:100,fixedReserve:1000},reservation:{...reservation,...c,parallelUpper:100},operation:{...operation,...c,max}});
  if(v.state!=='THEORETICAL_HEADROOM'||v.threshold!==threshold||v.remoteAuthorized!==false)throw Error('metric case');n++;
 }
 return n;
}
module.exports={planQuota,parseOrdinaryQuotaLog,planTheoreticalQuota};
if(require.main===module){
 if(process.argv[2]==='--self-test'){console.log('PASS quota continuity advisory: '+(selfTest()+logSelfTest()+theoreticalSelfTest())+' cases');}
 else {console.error('Import planQuota from a verified evidence adapter; no remote operation is implemented.');process.exitCode=1;}
}
