'use strict';
// #1221 PO 2026-12-23 18:16 JST: repair the confirmed one-definition
// partial stage catalog only. No activation, deletion, ordinary deployment,
// DB, production, default/user links, settings, or repeated execution.
const fs=require('node:fs'),cp=require('node:child_process'),stage=require('./app-native-business-stage.cjs'),messaging=require('./app-native-messaging-deploy.cjs'),register=require('./app-native-stage-v4-register.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',PARENT='6c82d6e91b4d4609e56642dfbd85beefc72fbaa0';
const SUBJECT='approved-1221-stage-v4-recovery-20261223: #1221 partial catalog only';
const fail=()=>{throw Error('V4_STAGE_RECOVERY_NO_GO')};
function authorize(env,event,commit,now=new Date()){
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_WORKFLOW_REF!==REPO+'/'+register.WORKFLOW+'@refs/heads/main'||! /^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||!/^[0-9]+$/.test(env.GITHUB_RUN_ID||'')||event?.before!==PARENT||event?.after!==env.GITHUB_SHA||event?.head_commit?.id!==env.GITHUB_SHA||event?.ref!=='refs/heads/main'||event?.sender?.id!==357278270||event?.repository?.full_name!==REPO||event?.head_commit?.message?.split('\n')[0]!==SUBJECT||now.toISOString().slice(0,10)!=='2026-12-23')fail();
 const i=commit.indexOf('\n\n');if(i<0||commit.slice(0,i).split('\n').filter(x=>x.startsWith('parent ')).join('\n')!=='parent '+PARENT||commit.slice(i+2).split('\n')[0]!==SUBJECT)fail();
 return true;
}
function verifyDiagnostic(run,jobs){
 if(run?.id!==51292639789||run.head_sha!==PARENT||run.run_attempt!==1||run.head_branch!=='main'||run.event!=='push'||run.path!==register.WORKFLOW||run.workflow_id!==register.WORKFLOW_ID||run.repository?.full_name!==REPO||run.status!=='completed'||run.conclusion!=='success'||!Array.isArray(jobs?.jobs)||jobs.total_count!==jobs.jobs.length)fail();
 const exactly=(name,id,conclusion)=>{const a=jobs.jobs.filter(j=>j.name===name);return a.length===1&&a[0].id===id&&a[0].conclusion===conclusion&&a[0].status==='completed';};
 if(!exactly('stage-v4-diagnostic-only',158449120212,'success')||!exactly('offline-safety',158447506671,'success')||!exactly('stage-v4-registration-only',158449123311,'skipped')||!exactly('manual-new-business-stage-only',158449125364,'skipped'))fail();
}
function safeProviderLog(fetcher,log=console.log){
 return async(u,o)=>{
  const p=new URL(u).pathname,kind=p.endsWith('/content')?'IMAGE':p.endsWith('/richmenu/alias')?'ALIAS':p.endsWith('/richmenu')&&o.method==='POST'?'CREATE':'READ';
  try{
   const r=await fetcher(u,o);
   if(!r.ok&&!(r.status===404&&o.method==='GET'&&(kind==='IMAGE'||p==='/v2/bot/user/all/richmenu')))log('V4_RECOVERY_HTTP_STOP '+JSON.stringify({kind,method:o.method,status:r.status}));
   return r;
  }catch(e){log('V4_RECOVERY_TRANSPORT_STOP '+JSON.stringify({kind,method:o.method,error:e?.name==='TimeoutError'?'TIMEOUT':'TRANSPORT'}));throw e;}
 };
}
async function main(){
 const env=process.env,event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),git=args=>cp.execFileSync('git',args,{encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();
 authorize(env,event,git(['cat-file','-p',env.GITHUB_SHA]));if(!/^\S{20,500}$/.test(env.GH_TOKEN||''))fail();
 const get=async p=>{const r=await fetch('https://api.github.com/repos/'+REPO+'/actions/runs'+p,{headers:{authorization:'Bearer '+env.GH_TOKEN,accept:'application/vnd.github+json'},redirect:'manual',signal:AbortSignal.timeout(10000)});if(!r.ok||r.redirected||r.headers.get('link')||r.headers.get('retry-after'))fail();return r.json();};
 register.verifyRun(env,await get('?head_sha='+env.GITHUB_SHA+'&event=push&per_page=100'));
 verifyDiagnostic(await get('/51292639789'),await get('/51292639789/jobs?filter=latest&per_page=100'));
 const assertMain=async()=>{if(git(['ls-remote','origin','refs/heads/main'])!==env.GITHUB_SHA+'\trefs/heads/main'||new Date().toISOString().slice(0,10)!=='2026-12-23')fail();};
 await assertMain();
 await require('./d1-quota-preflight.cjs').requireOrdinaryQuota({account:register.stageConfig(env).account,token:env.ZS_APP_STAGE_ANALYTICS_TOKEN,env});
 const result=await register.registerPair({env,assertMain,proveSurface:c=>stage.proveWorker(c,{fresh:false,allowCron:true}),preflight:(c,bot)=>messaging.preflight(c,bot),fetcher:safeProviderLog(fetch),recoverOne:true});
 if(result.created!==47||result.reused!==1||![142,143].includes(result.posts)||result.linked!==0||result.publicationAllowed!==false)fail();
 console.log('V4_STAGE_RECOVERY_RESULT '+JSON.stringify(result));
}
module.exports={authorize,verifyDiagnostic,safeProviderLog,SUBJECT,PARENT};
if(require.main===module)main().catch(e=>{const allowed=new Set(['V4_STAGE_RECOVERY_NO_GO','V4_STAGE_REGISTRATION_NO_GO','V4_REGISTRATION_NO_GO','V4_READINESS_NO_GO','V4_RENDER_FONT','V4_RENDER_TIMEOUT','V4_RENDER_BINARY','V4_RENDER_EXIT','V4_RENDER_PNG_CONTRACT','PRODUCTION_MENU_TRANSPORT_NO_GO','RICH_MENU_NO_GO']);console.error('V4_STAGE_RECOVERY_STOP '+(allowed.has(e?.message)?e.message:'PROVIDER_OR_SAFETY_GATE'));process.exitCode=1;});
