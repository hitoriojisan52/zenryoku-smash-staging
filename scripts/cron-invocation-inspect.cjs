'use strict';
// Read-only incident diagnostic. Fixed Worker, date and window; no SQL or delivery.
const NAME='zenryoku-smash-app-native-business-stage';
const START='2026-11-30T02:59:00Z',END='2026-11-30T07:30:00Z';
const FIRST=Date.parse('2026-11-30T03:00:00Z');
const QUERY=`query FollowCron($accountTag: string!) { viewer { accounts(filter:{accountTag:$accountTag}) { workersInvocationsScheduled(limit:100,filter:{scriptName:"${NAME}",datetime_geq:"${START}",datetime_lt:"${END}"},orderBy:[datetime_ASC]) { scriptName cron datetime scheduledDatetime status cpuTimeUs } } } }`;
const fail=code=>{throw Error('ZS_CRON_INSPECT_'+code);};
const millis=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|\+00:00)$/.test(s)?Date.parse(s):NaN;
async function inspectCron({account,token,fetcher=fetch}){
 if(!/^[a-f0-9]{32}$/i.test(account||'')||typeof token!=='string'||!/^\S{20,500}$/.test(token))fail('CONFIG');
 let r,b;
 try{r=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({query:QUERY,variables:{accountTag:account}}),signal:AbortSignal.timeout(15000)});}catch{fail('UNAVAILABLE');}
 if(r?.status===401||r?.status===403)fail('ACCESS_DENIED');
 if(r?.status===429)fail('RATE_LIMIT');
 if(r?.ok!==true||r.redirected!==false)fail('UNAVAILABLE');
 try{b=await r.json();}catch{fail('UNKNOWN');}
 const accounts=b?.data?.viewer?.accounts,records=accounts?.[0]?.workersInvocationsScheduled;
 if((b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))||!Array.isArray(accounts)||accounts.length!==1||!Array.isArray(records)||records.length>=100)fail('UNKNOWN');
 const events=[],seen=new Set();
 for(const x of records){
  const at=millis(x?.datetime),scheduled=millis(x?.scheduledDatetime);
  if(x?.scriptName!==NAME||!Number.isFinite(at)||at<Date.parse(START)||at>=Date.parse(END)||!Number.isFinite(scheduled)||typeof x.cron!=='string'||!/^[0-9A-Za-z*?,/ LW#-]{1,100}$/.test(x.cron)||typeof x.status!=='string'||!/^[a-zA-Z0-9_ -]{1,60}$/.test(x.status)||!(x.cpuTimeUs===null||Number.isSafeInteger(x.cpuTimeUs)&&x.cpuTimeUs>=0))fail('UNKNOWN');
  if(scheduled<FIRST||scheduled>=FIRST+600000)continue;
  const minute=Math.floor((scheduled-FIRST)/60000);seen.add(minute);
  events.push({cron:x.cron,scheduledAt:new Date(scheduled).toISOString(),observedAt:new Date(at).toISOString(),differenceMs:at-scheduled,status:x.status,cpuTimeUs:x.cpuTimeUs});
 }
 return {state:events.length?'events_observed':'no_events_returned',worker:NAME,window:{start:START,end:END},events,unobservedMinutes:Array.from({length:10},(_,i)=>i).filter(i=>!seen.has(i))};
}
module.exports={inspectCron};
// Not connected to any workflow yet. Separate marker prevents using the quota approval.
if(require.main===module){
 (async()=>{
  const e=process.env;
  if(e.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_EVENT_NAME!=='push'||e.GITHUB_RUN_ATTEMPT!=='1'||e.ZS_CRON_INSPECT!=='approved-cron-inspect-20261130')fail('SCOPE');
  console.log('ZS_CRON_INSPECT_RESULT: '+JSON.stringify(await inspectCron({account:e.ZS_APP_STAGE_ACCOUNT_ID,token:e.ZS_APP_STAGE_ANALYTICS_TOKEN})));
 })().catch(e=>{console.error(/^ZS_CRON_INSPECT_[A-Z_]+$/.test(e?.message||'')?e.message:'ZS_CRON_INSPECT_UNKNOWN');process.exitCode=1;});
}
