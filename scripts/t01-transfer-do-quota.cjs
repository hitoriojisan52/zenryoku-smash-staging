'use strict';
// Account aggregate, not per-script usage. These are estimates plus Free
// provider hard limits and a 30% reserve, not a billing ledger. Never infer
// zero from an empty analytics series.
const {ACCOUNT,gateBudget}=require('./t01-transfer-do-plan.cjs');
// Exact account dashboard observation, source in docs/Q29-T01-DO-VERIFICATION.md. Live provider quotas are still mandatory.
const FREE_OBSERVATION=Object.freeze({account:ACCOUNT,at:Date.parse('2026-12-31T05:20:00Z'),plan:'Free',monthlyUsd:0,source:'Cloudflare dashboard Workers plans Current plan'});
const DASHBOARD=Object.freeze({account:ACCOUNT,at:FREE_OBSERVATION.at,day:'2026-12-31',namespace:'3ab2d86f13974e01b6805dda4d310385',requests:84,duration:6,sqlRowsRead:0,sqlRowsWritten:0,sqlStorageUpperBytes:32768,storageDisplay:'24.58 kB',kvStorage:0});
function verifyFreePlan(observation,now){
 if(observation?.account!==ACCOUNT||observation.plan!=='Free'||observation.monthlyUsd!==0||observation.source!==FREE_OBSERVATION.source||!Number.isSafeInteger(observation.at)||now<observation.at||now-observation.at>3600000||new Date(observation.at).toISOString().slice(0,10)!==new Date(now).toISOString().slice(0,10))fail('PLAN_EVIDENCE');
 return true;
}
const fail=x=>{throw Error('T01_DO_QUOTA_'+x+'_NO_RETRY')};
// Official Cloudflare schema discovery: one root, explicit variables:{}, no guessed generated type names.
const INTROSPECTION='query T01DOMetricSchema { __schema { types { name fields { name description type { kind name ofType { kind name ofType { kind name ofType { kind name } } } } } } } }';
// Existing GEN189 proven account-wide contract, not guessed from generic docs.
const Q=Object.freeze({
 invocations:'query IsolatedDOInvocations($accountTag:string!,$start:Time!,$end:Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { durableObjectsInvocationsAdaptiveGroups(limit:1,filter:{datetime_geq:$start,datetime_lt:$end}) { sum { requests } } } } }',
 periodic:'query IsolatedDOPeriodic($accountTag:string!,$start:Time!,$end:Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { durableObjectsPeriodicGroups(limit:1,filter:{datetime_geq:$start,datetime_lt:$end}) { sum { duration rowsRead rowsWritten inboundWebsocketMsgCount } } } } }',
 storage:'query IsolatedDOStorage($accountTag:string!,$start:Time!,$end:Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { durableObjectsSqlStorageGroups(limit:1000,filter:{datetime_geq:$start,datetime_lt:$end}) { dimensions { namespaceId } max { storedBytes } } } } }'
});
const DATASETS=['durableObjectsInvocationsAdaptiveGroups','durableObjectsPeriodicGroups','durableObjectsSqlStorageGroups'];
const LEGACY_SQL_STORAGE='durableObjectsSqlStorageGroups';
const finite=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0,integer=x=>Number.isSafeInteger(x)&&x>=0;
function verifyMetricSchema(r,emit=()=>{}){
 const types=r?.data?.__schema?.types;if(!Array.isArray(types)||types.length===0||new Set(types.map(x=>x.name)).size!==types.length)fail('SCHEMA');
 const get=n=>{const t=types.find(x=>x.name===n);if(!t||!Array.isArray(t.fields))fail('SCHEMA_TYPE');return t;};
 const field=(obj,name)=>{const rows=obj?.fields;if(!Array.isArray(rows)||rows.filter(x=>x.name===name).length!==1)fail('SCHEMA_FIELD');return rows.find(x=>x.name===name);};
 const ref=f=>{let t=f.type;for(let n=0;n<5&&t&&!t.name;n++)t=t.ofType;if(typeof t?.name!=='string')fail('SCHEMA_REF');return get(t.name);};
 const account=types.filter(t=>DATASETS.every((n,i)=>{const f=Array.isArray(t.fields)&&t.fields.find(f=>f.name===n);if(!f)return false;let rt=f.type;for(let j=0;j<5&&rt&&!rt.name;j++)rt=rt.ofType;const d=types.find(x=>x.name===rt?.name);return Array.isArray(d?.fields)&&d.fields.some(x=>x.name===(i===2?'max':'sum'));}));
 if(account.length!==1)fail('SCHEMA_ACCOUNT');
 const inv=ref(field(account[0],'durableObjectsInvocationsAdaptiveGroups')),periodic=ref(field(account[0],'durableObjectsPeriodicGroups')),storage=ref(field(account[0],LEGACY_SQL_STORAGE));
 const sumP=ref(field(periodic,'sum')),sumI=ref(field(inv,'sum')),maxS=ref(field(storage,'max')),dimS=ref(field(storage,'dimensions'));
 // Report only the schema field names relevant to the failed lookup, never raw data or secrets.
 const names=o=>o.fields.map(f=>f.name).filter(n=>typeof n==='string'&&/^[a-zA-Z][a-zA-Z0-9_]{0,65}$/.test(n)).slice(0,100);
 emit({phase:'DO_SCHEMA_FIELDS',periodic:names(sumP),invocations:names(sumI),storage:names(maxS),storageDimensions:names(dimS)});
 const duration=field(sumP,'duration'),d=String(duration.description??'').toLowerCase();
 // Existing runtime audit directly measures GB-seconds from duration. The live schema must not contradict that unit.
 if(/\b(?:milliseconds?|microseconds?|nanoseconds?|seconds?)\b/.test(d)&&!/(?:gb|gib|gigabyte)/i.test(d))fail('DURATION_UNIT');
 emit({phase:'DO_DURATION_UNIT',provenance:'EXISTING_GEN189_DURATION_GB_SECONDS',schemaExplicit:/(?:gb[- ]?(?:s|sec|second)|gib[- ]?(?:s|sec|second)|gigabyte[- ]?second|gigabyte seconds)/i.test(d)});
 for(const n of ['rowsRead','rowsWritten','inboundWebsocketMsgCount'])field(sumP,n);field(sumI,'requests');field(dimS,'namespaceId');
 field(maxS,'storedBytes');
 return 'GB_SECONDS';

}
// Fixed non-sensitive error categories; never log API response values, query content, tokens or raw errors.
function classifyGraphQL(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||v.errors==null&&!v.data)return 'EMPTY';
 if(v.errors==null)return v.data&&typeof v.data==='object'&&!Array.isArray(v.data)?'OK':'EMPTY';
 if(!Array.isArray(v.errors))return 'MALFORMED';
 if(v.errors.length===0)return v.data&&typeof v.data==='object'&&!Array.isArray(v.data)?'OK':'EMPTY';
 const joined=v.errors.map(x=>String(x?.message??'')).join(' ').toLowerCase();
 if(/permission|authori[sz]|access denied|forbidden|not allowed/.test(joined))return 'ACCESS';
 if(/field|type|schema|variable|argument|validation|syntax/.test(joined))return 'SCHEMA';
 if(/limit|rate|quota|too many/.test(joined))return 'LIMIT';
 return 'OTHER';
}
function parseUsage(b,unit,namespaces,closed,now,dashboard=DASHBOARD){
 if(unit!=='GB_SECONDS')fail('DURATION_UNIT');
 const {parseMetric,parseStorage}=require('./shared-role-isolated-runtime-audit.cjs');
 const i=parseMetric(b.invocations,DATASETS[0],['requests']),p=parseMetric(b.periodic,DATASETS[1],['duration','rowsRead','rowsWritten','inboundWebsocketMsgCount']),s=parseStorage(b.storage);
 const states={invocations:i.state,periodic:p.state,storage:s.state};
 if(!Array.isArray(namespaces)||namespaces.some(n=>n.use_sqlite!==true)||new Set(namespaces.map(n=>n.id)).size!==namespaces.length)fail('NAMESPACE_INVENTORY');
 const ids=s.state==='OBSERVED_NAMESPACE_MAXIMA'?b.storage.data.viewer.accounts[0][LEGACY_SQL_STORAGE].map(x=>x.dimensions.namespaceId).sort():[];
 if(ids.some(id=>!namespaces.some(n=>n.id===id)))fail('STORAGE_NAMESPACE');
 const complete=i.state==='MEASURED_ESTIMATE'&&p.state==='MEASURED_ESTIMATE'&&s.state==='OBSERVED_NAMESPACE_MAXIMA'&&JSON.stringify(ids)===JSON.stringify(namespaces.map(n=>n.id).sort());
 const measured={doRequests:i.state==='MEASURED_ESTIMATE'?i.requests+(p.state==='MEASURED_ESTIMATE'?p.inboundWebsocketMsgCount:0):p.state==='MEASURED_ESTIMATE'?p.inboundWebsocketMsgCount:0,doGbSeconds:p.state==='MEASURED_ESTIMATE'?Math.ceil(p.duration):0,doRowsRead:p.state==='MEASURED_ESTIMATE'?p.rowsRead:0,doRowsWritten:p.state==='MEASURED_ESTIMATE'?p.rowsWritten:0,doStorageBytes:s.state==='OBSERVED_NAMESPACE_MAXIMA'?s.bytes:0};
 if(!Object.values(measured).every(integer))fail('METRIC');
 if(complete)return {states,mode:'MEASURED_ESTIMATE',q:measured};
 // No empty series is treated as zero. A distinct, positively observed current dashboard baseline plus
 // verified complete closed legacy namespace and bounded new one-object private test is a conservative upper bound.
 if(!['NO_DATA','MEASURED_ESTIMATE'].includes(i.state)||!['NO_DATA','MEASURED_ESTIMATE'].includes(p.state)||!['NO_DATA','OBSERVED_NAMESPACE_MAXIMA'].includes(s.state))return {states,q:null};
 if(!closed||closed.verified!==true||closed.account!==ACCOUNT||closed.oldNamespace!==dashboard.namespace||closed.namespaceIds?.length!==namespaces.length||JSON.stringify([...closed.namespaceIds].sort())!==JSON.stringify(namespaces.map(n=>n.id).sort())||namespaces.length<1||namespaces.length>2||!Number.isSafeInteger(closed.at)||!Number.isSafeInteger(now)||closed.at>now||now-closed.at>90000||now<dashboard.at||now-dashboard.at>3600000||new Date(now).toISOString().slice(0,10)!==dashboard.day)return {states,q:null};
 // Reject evidence of unexpected concurrent use, rather than hiding it beneath the fixed test envelope.
 const bound={doRequests:500,doGbSeconds:1000,doRowsRead:1000,doRowsWritten:1000,doStorageBytes:dashboard.sqlStorageUpperBytes+1024*1024};
 if(Object.keys(bound).some(k=>measured[k]>bound[k]))fail('UNEXPECTED_USAGE');
 return {states,mode:'DASHBOARD_BASELINE_BOUNDED',q:bound};
}
function parseLogQuota(limit,usage,day){
 if(limit?.plan!=='free'||limit.status!=='normal'||limit.sample_rate!==1||!['events','bytes'].includes(limit.limit?.unit)||!integer(limit.limit?.daily)||!Array.isArray(usage?.breakdown)||!integer(usage.events)||usage.breakdown.some(x=>Date.parse(x.bin)!==Date.parse(day+'T00:00:00.000Z')||!integer(x.count)||!integer(x.eventSize))||usage.breakdown.reduce((n,x)=>n+x.count,0)!==usage.events)fail('LOG_QUOTA');
 return {logUnit:limit.limit.unit,logLimit:limit.limit.unit==='bytes'?limit.limit.daily:Math.min(limit.limit.daily,200000),logUsage:limit.limit.unit==='bytes'?usage.breakdown.reduce((n,x)=>n+x.eventSize,0):usage.events};
}
async function observeQuota({gql,observation,quota,workerQuota,now,unit,namespaces,proveClosed,freeObservation=FREE_OBSERVATION,dashboard=DASHBOARD,emit=()=>{}}){
 verifyFreePlan(freeObservation,now);
 if(dashboard.account!==ACCOUNT||dashboard.namespace!==DASHBOARD.namespace||dashboard.at!==freeObservation.at||dashboard.day!==new Date(now).toISOString().slice(0,10)||!integer(dashboard.requests)||dashboard.requests<84||dashboard.requests>500||!integer(dashboard.duration)||dashboard.duration<6||dashboard.duration>1000||dashboard.sqlRowsRead!==0||dashboard.sqlRowsWritten!==0||dashboard.sqlStorageUpperBytes!==32768||dashboard.kvStorage!==0)fail('DASHBOARD_EVIDENCE');
 const end=new Date(now).toISOString(),day=end.slice(0,10),start=day+'T00:00:00.000Z';
 const d=await quota(now),w=await workerQuota(now),u=unit??verifyMetricSchema(await gql({query:INTROSPECTION,variables:{}}),emit);
 if(d?.withinReserve!==true||d.day!==day||w?.state!=='MEASURED_ESTIMATE'||w.periodStart?.slice(0,10)!==day)fail('EXISTING_RESERVE');
 const b={};
 for(const [k,query] of Object.entries(Q))b[k]=await gql({query,variables:{accountTag:ACCOUNT,start,end}});
 let usage=parseUsage(b,u,namespaces);emit({phase:'DO_QUOTA_STATES',...usage.states});
 if(!usage.q&&['NO_DATA','MEASURED_ESTIMATE'].includes(usage.states.invocations)&&['NO_DATA','MEASURED_ESTIMATE'].includes(usage.states.periodic)&&['NO_DATA','OBSERVED_NAMESPACE_MAXIMA'].includes(usage.states.storage)&&typeof proveClosed==='function'){const proof=await proveClosed();usage=parseUsage(b,u,namespaces,proof,Math.max(now,proof?.at??now),dashboard);}
 if(!usage.q)fail('NO_COMPLETE_ESTIMATE');
 emit({phase:'DO_QUOTA_MODE',mode:usage.mode,billingExact:false,actualLiveMetricsComplete:usage.mode==='MEASURED_ESTIMATE'});
 const log=parseLogQuota(await observation('/observability/usage/limit'),await observation('/workers/observability/usage?from='+String(Date.parse(start))+'&to='+String(now)),day);
 return {unit:u,q:{doUsageMode:usage.mode,billingExact:false,freePlan:true,day,at:now,d1Read:d.rowsRead,d1Write:d.rowsWritten,workerRequests:w.requests,...usage.q,...log}};
}
module.exports={classifyGraphQL,DASHBOARD,FREE_OBSERVATION,verifyFreePlan,INTROSPECTION,Q,DATASETS,verifyMetricSchema,parseUsage,parseLogQuota,observeQuota};
