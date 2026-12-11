'use strict';
// Existing strict production measurement only. No initial-setup, recovery, authorization or deployment path.
// Error prefixes deliberately match the historical exports and classifiers.
const {checkQuota}=require('./d1-quota-preflight.cjs');
const stop=c=>{throw Error('PRODUCTION_INIT_PACKAGE_NO_GO_'+c)};
const fail=c=>{throw Error('PRODUCTION_INIT_PREFLIGHT_NO_GO_'+c)};
// #1078: one measured-read exception, never NO_DATA; default remains 70%.
function readCeilingFor(policy,now){
 if(policy===undefined)return 3500000;
 if(policy!=='v12-2026-12-10'||!Number.isFinite(now)||new Date(now).toISOString().slice(0,10)!=='2026-12-10')stop('QUOTA');
 return 4750000;
}
function verifyQuota(q,now=Date.now(),readPolicy){
 const at=Date.parse(q?.observedAt),ceiling=readCeilingFor(readPolicy,now);
 const reserveValid=readPolicy===undefined?q?.withinReserve===true:q?.withinReserve===(q?.rowsRead<3500000&&q?.rowsWritten<70000);
 if(!reserveValid||!Number.isFinite(at)||at>now||now-at>300000||q.day!==new Date(now).toISOString().slice(0,10)||![q.rowsRead,q.rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0)||q.rowsRead+50000>=ceiling||q.rowsWritten+2000>=70000)stop('QUOTA');
 return true;
}
const requestReserve=1000,workerCeiling=70000; // existing production policy; unchanged
async function checkWorkerQuota({account,token,fetcher=fetch,now=Date.now()}={}){
 if(!/^[a-f0-9]{32}$/.test(account||'')||!/^\S{20,500}$/.test(token||'')||!Number.isFinite(now))fail('CONFIG');
 const day=new Date(now).toISOString().slice(0,10),start=day+'T00:00:00.000Z',end=new Date(now).toISOString();
 const query='query ProductionWorkerQuota($accountTag: string, $start: string, $end: string) { viewer { accounts(filter:{accountTag:$accountTag}) { workersInvocationsAdaptive(limit:2,filter:{datetime_geq:$start,datetime_leq:$end}) { sum { requests } } } } }';
 let r,b;try{r=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({query,variables:{accountTag:account,start,end}}),signal:AbortSignal.timeout(15000)});if(!r.ok||r.redirected!==false)fail('WORKER_ANALYTICS_HTTP');b=await r.json()}catch(e){if(e?.message==='PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_ANALYTICS_HTTP')throw e;fail('WORKER_ANALYTICS_UNAVAILABLE')}
 if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('WORKER_ANALYTICS_ERROR');
 const a=b?.data?.viewer?.accounts,g=a?.[0]?.workersInvocationsAdaptive;
 if(!Array.isArray(a)||a.length!==1||!Array.isArray(g))fail('WORKER_ANALYTICS_UNKNOWN');
 if(g.length===0)fail('WORKER_NO_DATA');
 const requests=g[0]?.sum?.requests;
 if(g.length!==1||!Number.isSafeInteger(requests)||requests<0)fail('WORKER_ANALYTICS_UNKNOWN');
 return {day,observedAt:end,requests,withinReserve:requests+requestReserve<workerCeiling};
}
function verifyCombinedQuota(q,now=Date.now(),readPolicy){
 verifyQuota(q?.d1,now,readPolicy);
 const w=q?.worker,at=Date.parse(w?.observedAt);
 if(w?.withinReserve!==true||at<Date.parse(q.d1.observedAt)||w.day!==new Date(now).toISOString().slice(0,10)||!Number.isFinite(at)||at>now||now-at>300000||!Number.isSafeInteger(w.requests)||w.requests<0||w.requests+requestReserve>=workerCeiling)fail('WORKER_RESERVE');
 return true;
}
async function collectQuota({account,token,fetcher=fetch,clock=Date.now,readD1=checkQuota,readWorker=checkWorkerQuota,report=()=>{},readPolicy}={}){
 readCeilingFor(readPolicy,clock());
 const d1=await readD1({account,token,fetcher,now:clock()});
 const n=clock();
 const safeInt=v=>Number.isSafeInteger(v)&&v>=0?v:null;
 const safeTime=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v?v:null;
 const d1Evidence={day:/^\d{4}-\d\d-\d\d$/.test(d1?.day||'')?d1.day:null,observedAt:safeTime(d1?.observedAt),rowsRead:safeInt(d1?.rowsRead),rowsWritten:safeInt(d1?.rowsWritten),readCeiling:readCeilingFor(readPolicy,n),writeCeiling:70000,readReserve:50000,writeReserve:2000};
 try{verifyQuota(d1,n,readPolicy)}catch(e){report('PUBLIC_D1_QUOTA_MEASURED',{...d1Evidence,decision:'STOP'});throw e}
 report('PUBLIC_D1_QUOTA_MEASURED',{...d1Evidence,decision:'PASS'});
 const worker=await readWorker({account,token,fetcher,now:clock()});
 const q={d1,worker},workerEvidence={day:/^\d{4}-\d\d-\d\d$/.test(worker?.day||'')?worker.day:null,observedAt:safeTime(worker?.observedAt),requests:safeInt(worker?.requests),ceiling:workerCeiling,reserve:requestReserve};
 try{verifyCombinedQuota(q,clock(),readPolicy)}catch(e){report('PUBLIC_WORKER_QUOTA_MEASURED',{...workerEvidence,decision:'STOP'});throw e}
 report('PUBLIC_WORKER_QUOTA_MEASURED',{...workerEvidence,decision:'PASS'});return q;
}

module.exports={verifyQuota,checkWorkerQuota,verifyCombinedQuota,collectQuota,requestReserve,workerCeiling};
