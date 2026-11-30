'use strict';
const fail=code=>{throw Error('ZS_APP_STAGE_QUOTA_PREFLIGHT_'+code)};
async function checkQuota({account,token,fetcher=fetch,now=Date.now()}){
 if(!/^[0-9a-f]{32}$/i.test(account||'')||typeof token!=='string'||!/^\S{20,500}$/.test(token)||!Number.isFinite(now))fail('CONFIG');
 const day=new Date(now).toISOString().slice(0,10);
 const query='query EntryQuota($accountTag: string!, $day: Date!) { viewer { accounts(filter:{accountTag:$accountTag}) { d1AnalyticsAdaptiveGroups(limit:1,filter:{date_geq:$day,date_leq:$day},orderBy:[date_DESC]) { dimensions { date } sum { rowsRead rowsWritten } } } } }';
 let r,b;
 try {r=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({query,variables:{accountTag:account,day}}),signal:AbortSignal.timeout(15000)});b=await r.json();} catch {fail('UNAVAILABLE');}
 if(r?.status===401||r?.status===403)fail('ACCESS_DENIED');
 const accounts=b?.data?.viewer?.accounts, groups=accounts?.[0]?.d1AnalyticsAdaptiveGroups,g=groups?.[0];
 if(r?.ok!==true||r.redirected!==false||(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))||!Array.isArray(accounts)||accounts.length!==1||!Array.isArray(groups)||groups.length!==1||g?.dimensions?.date!==day)fail('UNKNOWN');
 const rowsRead=g.sum?.rowsRead,rowsWritten=g.sum?.rowsWritten;
 if(![rowsRead,rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0))fail('UNKNOWN');
 return {day,observedAt:new Date(now).toISOString(),rowsRead,rowsWritten,withinReserve:rowsRead<3500000&&rowsWritten<70000};
}
if(require.main===module){
 (async()=>{
  const env=process.env;
  if(env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||env.ZS_QUOTA_PREFLIGHT!=='approved-d1-quota-preflight-20261130-analytics')fail('SCOPE');
  const result=await checkQuota({account:env.ZS_APP_STAGE_ACCOUNT_ID,token:env.ZS_APP_STAGE_ANALYTICS_TOKEN});
  console.log('ZS_APP_STAGE_QUOTA_PREFLIGHT_RESULT: '+JSON.stringify(result));
  if(!result.withinReserve)fail('RESERVE');
 })().catch(e=>{console.error(/^ZS_APP_STAGE_QUOTA_PREFLIGHT_[A-Z_]+$/.test(e?.message||'')?e.message:'ZS_APP_STAGE_QUOTA_PREFLIGHT_UNKNOWN');process.exitCode=1;});
}
module.exports={checkQuota};
