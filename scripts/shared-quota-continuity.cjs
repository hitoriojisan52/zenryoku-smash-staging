'use strict';
// QUOTA-CONTINUITY-FOLLOWUP-20261203 GEN1; offline advisory only.
function planQuota(input) {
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
    const reasons={NO_DATA:"CHECK_ANALYTICS_COVERAGE",UNAVAILABLE:"CHECK_TRANSPORT_BEFORE_RETRY",RATE_LIMIT:"RESPECT_RATE_LIMIT",ACCESS_DENIED:"CHECK_EXISTING_PERMISSION",CONFIG:"CHECK_EXISTING_CONFIGURATION",GRAPHQL_ERROR:"CHECK_QUERY_OR_PROVIDER",HTTP_ERROR:"CHECK_PROVIDER_STATUS",INVALID_RESPONSE:"CHECK_RESPONSE_CONTRACT",UNKNOWN:"INVESTIGATE_EXISTING_RUN"};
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
module.exports={planQuota,parseOrdinaryQuotaLog};
if(require.main===module){
 if(process.argv[2]==='--self-test'){console.log('PASS quota continuity advisory: '+(selfTest()+logSelfTest())+' cases');}
 else {console.error('Import planQuota from a verified evidence adapter; no remote operation is implemented.');process.exitCode=1;}
}
