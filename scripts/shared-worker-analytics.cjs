'use strict';
// Observability only. Adaptive Analytics is not a billing ledger or proof of a quota.
// No script filter: obtain the account aggregate, not just the circle's Worker.
const query='query StageWorkerUsage($accountTag: string!, $start: Time!, $end: Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { workersInvocationsAdaptive(limit:1,filter:{datetime_geq:$start,datetime_lt:$end}) { sum { requests } } } } }';
const invalid=code=>({state:code,source:'workersInvocationsAdaptive',billingExact:false,remoteAuthorized:false});
async function checkWorkerAnalytics({account,token,fetcher=fetch,now=Date.now()}={}){
 if(typeof account!=='string'||!/^[a-f0-9]{32}$/i.test(account)||typeof token!=='string'||!/^\S{20,500}$/.test(token)||!Number.isSafeInteger(now)||now<0||now>8640000000000000)return invalid('CONFIG');
 const end=new Date(now).toISOString(),day=end.slice(0,10),start=day+'T00:00:00.000Z';
 if(start===end)return invalid('NO_DATA');
 let r;
 try{r=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({query,variables:{accountTag:account,start,end}}),signal:AbortSignal.timeout(15000)});}catch{return invalid('UNAVAILABLE')}
 if(r?.status===401||r?.status===403)return invalid('ACCESS_DENIED');
 if(r?.status===429)return invalid('RATE_LIMIT');
 if(r?.redirected!==false)return invalid('UNKNOWN');
 if(r?.ok!==true)return invalid('HTTP_ERROR');
 let b;try{b=await r.json()}catch{return invalid('INVALID_RESPONSE')}
 if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))return invalid('GRAPHQL_ERROR');
 const a=b?.data?.viewer?.accounts;
 if(!Array.isArray(a)||a.length!==1||!Array.isArray(a[0]?.workersInvocationsAdaptive))return invalid('UNKNOWN');
 const rows=a[0].workersInvocationsAdaptive;
 if(!rows.length)return invalid('NO_DATA');
 if(rows.length!==1||!Number.isSafeInteger(rows[0]?.sum?.requests)||rows[0].sum.requests<0)return invalid('UNKNOWN');
 return {state:'MEASURED_ESTIMATE',source:'workersInvocationsAdaptive',billingExact:false,remoteAuthorized:false,requests:rows[0].sum.requests,periodStart:start,periodEnd:end};
}
module.exports={checkWorkerAnalytics};
