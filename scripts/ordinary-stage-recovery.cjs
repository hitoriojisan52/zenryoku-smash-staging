'use strict';
// Recovery is a fresh ordinary dispatch, not a rerun of a one-time activation.
const repo='hitoriojisan52/zenryoku-smash-staging',path='.github/workflows/app-native-business-stage.yml';
const fail=()=>{throw Error('ZS_APP_STAGE_RECOVERY_NOT_PROVEN')};
const id=v=>typeof v==='string'&&/^[1-9][0-9]{0,14}$/.test(v);
const sha=v=>typeof v==='string'&&/^[0-9a-f]{40}$/.test(v);
const allowed=new Set(['ACCOUNT_ID','DB_ID','ORIGIN','LINE_CHANNEL_ID','READY','WORKER_TOKEN','D1_TOKEN','LINE_SECRET','KEY_SEED','SETUP_APPROVAL','SETUP_ACTIVATION','MESSAGING_CHANNEL_ID','MESSAGING_SECRET','MODE','ORDINARY_RECOVERY_PROOF'].map(x=>'ZS_APP_STAGE_'+x));
function ordinaryScopeCommon(env){
 return env.GITHUB_REPOSITORY===repo&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW_REF===`${repo}/${path}@refs/heads/main`&&id(env.GITHUB_RUN_ID)&&sha(env.GITHUB_SHA)&&env.ZS_APP_STAGE_MODE==='update-schedule'&&env.ZS_APP_STAGE_SETUP_ACTIVATION==='20261124-schedule-test-approved'&&!Object.entries(env).some(([k,v])=>k.startsWith('ZS_APP_STAGE_')&&v&&!allowed.has(k));
}
// Exact user-approved issue-comment lane. No dispatch impersonation; normal
// issue comments must neither authorize remote action nor hold the shared lock.
const ownerId=357278270,approvalPrefix='ZS_STAGE_D1_MISSING_APPROVAL_V1';
const approvalTitle=id=>'ZS stage missing approval '+id;
function commentProof(env){return env.GITHUB_SHA+':'+env.GITHUB_RUN_ID+':'+env.ZS_QUOTA_APPROVAL_ID+':'+env.ZS_RECOVERY_RUN_ID;}
function commentHost(env){return env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY_ID==='1459765623'&&env.GITHUB_ACTOR==='hitoriojisan52'&&env.GITHUB_ACTOR_ID===String(ownerId)&&env.GITHUB_JOB==='manual-new-business-stage-only';}
function commentScope(env){return env.GITHUB_EVENT_NAME==='issue_comment'&&commentHost(env)&&id(env.ZS_QUOTA_APPROVAL_ID)&&id(env.ZS_RECOVERY_RUN_ID)&&env.ZS_QUOTA_COMMENT_PROOF===commentProof(env);}
function verifyCommentEvent(env,event,now=Date.now()){
 const c=event?.comment,at=Date.parse(c?.created_at),parts=typeof c?.body==='string'?c.body.split(' '):[];
 if(!ordinaryScopeCommon(env)||env.GITHUB_EVENT_NAME!=='issue_comment'||!commentHost(env)||env.ZS_QUOTA_COMMENT_PROOF||env.ZS_QUOTA_APPROVAL_ID||env.ZS_RECOVERY_RUN_ID||event.action!=='created'||event.repository?.full_name!==repo||event.repository?.id!==1459765623||event.sender?.id!==ownerId||event.sender?.login!=='hitoriojisan52'||event.issue?.number!==745||event.issue.state!=='open'||event.issue.pull_request!=null||c?.user?.id!==ownerId||c.user?.login!=='hitoriojisan52'||c.author_association!=='OWNER'||c.created_at!==c.updated_at||c.minimized===true||!id(String(c.id))||parts.length!==4||parts[0]!==approvalPrefix||parts[1]!==env.GITHUB_SHA||!id(parts[2])||parts[2]===env.GITHUB_RUN_ID||!Number.isFinite(at)||!Number.isFinite(now)||at>now||now-at>1800000||parts[3]!==new Date(now).toISOString().slice(0,10)||new Date(at).toISOString().slice(0,10)!==parts[3])fail();
 const result={ZS_QUOTA_APPROVAL_ID:String(c.id),ZS_RECOVERY_RUN_ID:parts[2]};
 return {...result,ZS_QUOTA_COMMENT_PROOF:commentProof({...env,...result})};
}
function recoveryScopeAllowed(env,proofRequired=true){
 return ordinaryScopeCommon(env)&&(env.GITHUB_EVENT_NAME==='workflow_dispatch'||commentScope(env))&&(!proofRequired||env.ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF===env.GITHUB_SHA);
}
// A normal code-only push or already-proven recovery, never a special activation.
// The quota-check step alone receives the Analytics token; it does not change scope.
function ordinaryUpdateScopeAllowed(env,mode=env.ZS_APP_STAGE_MODE){
 const scope={...env};delete scope.ZS_APP_STAGE_ANALYTICS_TOKEN;
 if(mode!=='update-schedule'||!ordinaryScopeCommon(scope))return false;
 return scope.GITHUB_EVENT_NAME==='push'?!scope.ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF:recoveryScopeAllowed(scope);
}
async function verifyStoppedRuns(env,{fetcher=fetch,token=env.GH_TOKEN,sourceId=env.ZS_RECOVERY_RUN_ID}={}){
 if(!recoveryScopeAllowed(env,false)||env.ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF||!id(sourceId)||sourceId===env.GITHUB_RUN_ID||typeof token!=='string'||!/^\S{20,500}$/.test(token))fail();
 const base=`https://api.github.com/repos/${repo}/actions/runs`;
 async function get(url){
  let r,b;try{r=await fetcher(url,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false||r.headers?.get('link'))fail();b=await r.json();}catch{fail()}return b;
 }
 // The existing exact-SHA proof remains mandatory for every prior attempt at
 // the stopped revision. Cross-version recovery additionally requires the
 // latest relevant workflow history and an explicit non-runtime diff.
 const commentRun=r=>r?.event==='issue_comment'&&/^ZS stage missing approval [1-9][0-9]{0,14}$/.test(r.display_title||'');
 const recoveryRun=r=>['push','workflow_dispatch'].includes(r.event)||commentRun(r);
 const same=(r,rev)=>r?.repository?.full_name===repo&&r.path===path&&r.head_sha===rev&&r.head_branch==='main'&&recoveryRun(r)&&r.run_attempt===1&&Number.isSafeInteger(r.id)&&r.id>0&&Number.isSafeInteger(r.run_number)&&r.run_number>0&&Number.isSafeInteger(r.workflow_id)&&r.workflow_id>0;
 function inventory(b){
  if(!Array.isArray(b?.workflow_runs)||!Number.isSafeInteger(b.total_count)||b.total_count!==b.workflow_runs.length||b.total_count>100||new Set(b.workflow_runs.map(r=>r?.id)).size!==b.workflow_runs.length)fail();
  return b.workflow_runs;
 }
 const exact=async rev=>inventory(await get(base+'?branch=main&head_sha='+rev+'&per_page=100')).filter(r=>r?.path===path&&recoveryRun(r));
 const currentRuns=await exact(env.GITHUB_SHA);
 if(currentRuns.some(r=>!same(r,env.GITHUB_SHA)))fail();
 const current=currentRuns.find(r=>String(r.id)===env.GITHUB_RUN_ID);
 if(!current||current.event!==env.GITHUB_EVENT_NAME||(commentScope(env)&&current.display_title!==approvalTitle(env.ZS_QUOTA_APPROVAL_ID))||current.status!=='in_progress'||current.conclusion!==null)fail();
 let prior=currentRuns.filter(r=>r!==current).sort((a,b)=>b.run_number-a.run_number);
 // Do not replay a comment or ignore an earlier comment-driven mutation.
 if(prior.some(commentRun))fail();
 if(commentScope(env)&&!prior.length)fail();
 if(!prior.length){
  const source=await get(base+'/'+sourceId);
  if(!sha(source?.head_sha)||source.head_sha===env.GITHUB_SHA||!same(source,source.head_sha)||String(source.id)!==sourceId||source.workflow_id!==current.workflow_id||source.run_number>=current.run_number||source.status!=='completed'||source.conclusion!=='failure'||typeof source.created_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(source.created_at)||!Number.isFinite(Date.parse(source.created_at)))fail();
  // Query the entire bounded interval for this exact workflow. Any later
  // success, failure, cancellation, special action, or unknown run blocks
  // cross-version recovery. Never select an older run to skip a newer one.
  const interval=inventory(await get(`https://api.github.com/repos/${repo}/actions/workflows/${current.workflow_id}/runs?branch=main&created=${encodeURIComponent('>='+source.created_at)}&per_page=100`));
  if(interval.length!==2||!interval.some(r=>r.id===current.id&&same(r,env.GITHUB_SHA)&&r.run_number===current.run_number&&r.workflow_id===current.workflow_id&&r.status==='in_progress'&&r.conclusion===null&&r.event==='workflow_dispatch')||!interval.some(r=>r.id===source.id&&same(r,source.head_sha)&&r.workflow_id===source.workflow_id&&r.run_number===source.run_number&&r.status==='completed'&&r.conclusion==='failure'&&r.event===source.event))fail();
  prior=(await exact(source.head_sha)).sort((a,b)=>b.run_number-a.run_number);
  if(prior.some(r=>!same(r,source.head_sha))||!prior.length||prior[0].id!==source.id||prior[0].run_number!==source.run_number)fail();
  const diff=await get(`https://api.github.com/repos/${repo}/compare/${source.head_sha}...${env.GITHUB_SHA}`);
  // Executable offline/diagnostic exceptions are pinned to the already
  // reviewed versions from #837/#836. A future change to those entry points
  // needs a fresh ordinary push or an explicitly reviewed pin update.
  const pinned=new Map([['.github/workflows/ai-approved-actions.yml','366266d64d36076096727e70018088a4c7a5003c'],['.github/workflows/development-continuity-check.yml','608fe7201814e45c4ba98a116f56846068f1182f'],['scripts/ai-approved-actions.cjs','843caf0525bb26218168f886feb86c0846af2899'],['scripts/d1-quota-preflight.cjs','fe357af72531ba3c366ce42ffee1c86aa2d12f2f']]);
  const safeFile=f=>{
   const p=f?.filename;
   if(typeof p!=='string'||!['added','modified','removed'].includes(f.status)||f.previous_filename!=null)return false;
   if(pinned.has(p))return f.status!=='removed'&&f.sha===pinned.get(p);
   return /^(?:AGENTS|README)\.md$/.test(p)||/^docs\/[A-Za-z0-9_./-]+\.md$/.test(p)&&!p.split('/').includes('..')||['tests/check-ai-approved-actions.cjs','tests/check-d1-quota-diagnostic.cjs','scripts/ordinary-stage-recovery.cjs','tests/check-ordinary-stage-recovery.cjs'].includes(p);
  };
  // A full, bounded forward comparison is required; no runtime, schema,
  // stage deployment workflow, asset, rename or unknown path may pass.
  if(diff?.status!=='ahead'||diff.base_commit?.sha!==source.head_sha||diff.merge_base_commit?.sha!==source.head_sha||diff.behind_by!==0||!Number.isSafeInteger(diff.ahead_by)||diff.ahead_by<1||diff.ahead_by>50||diff.total_commits!==diff.ahead_by||!Array.isArray(diff.commits)||diff.commits.length!==diff.ahead_by||diff.commits.at(-1)?.sha!==env.GITHUB_SHA||!Array.isArray(diff.files)||diff.files.length>=300||diff.files.some(f=>!safeFile(f))||new Set(diff.files.map(f=>f.filename)).size!==diff.files.length)fail();
 }
 // An individual missing-data approval cannot skip a prior measured stop.
 // Use exactly one preceding deployment attempt; the ordinary non-override
 // recovery path retains its existing history checks.
 if(env.ZS_QUOTA_APPROVAL_ID&&prior.length!==1)fail();
 if(!prior.length||String(prior[0].id)!==sourceId||prior.some(r=>r.workflow_id!==current.workflow_id||r.run_number>=current.run_number||r.status!=='completed'||r.conclusion!=='failure'))fail();
 // Do not treat a failed special activation as an ordinary deployment.
 // Only conventional merge titles are accepted for prior pushes; reserved
 // or future custom activation markers cannot be replayed. A prior
 // dispatch must itself have passed the ordinary recovery proof.
 const ordinaryPush=r=>typeof r?.head_commit?.message==='string'&&/^Merge (?:PR|pull request) #[1-9][0-9]*(?:[: \n]|$)/.test(r.head_commit.message);
 if(prior.some(r=>r.event==='push'&&!ordinaryPush(r)))fail();
 const expectedJobs=new Set(['offline-safety','quota-preflight','receipt-discovery-key','receipt-discovery','manual-new-business-stage-only']);
 for(const r of prior){
  const b=await get(base+'/'+r.id+'/jobs?filter=latest&per_page=100');
  if(!Array.isArray(b?.jobs)||b.total_count!==b.jobs.length||b.jobs.length!==expectedJobs.size||new Set(b.jobs.map(j=>j?.name)).size!==expectedJobs.size||b.jobs.some(j=>!expectedJobs.has(j?.name)||j.run_id!==r.id||j.status!=='completed'))fail();
  const ordinary=b.jobs.find(j=>j.name==='manual-new-business-stage-only'),offline=b.jobs.find(j=>j.name==='offline-safety');
  if(offline.conclusion!=='success'||ordinary.conclusion!=='failure'||b.jobs.some(j=>j!==ordinary&&j!==offline&&j.conclusion!=='skipped')||!Array.isArray(ordinary.steps))fail();
  const gate=ordinary.steps.filter(s=>s.name==='Verify current D1 daily reserve before ordinary stage update'),action=ordinary.steps.filter(s=>s.name==='Dedicated approved stage action');
  const mainGate=ordinary.steps.filter(s=>s.name==='Verify current main before any remote action'),proofGate=ordinary.steps.filter(s=>s.name==='Verify prior stopped ordinary deployments');
  if(mainGate.length!==1||proofGate.length!==1||mainGate[0].status!=='completed'||mainGate[0].conclusion!=='success'||proofGate[0].status!=='completed'||proofGate[0].conclusion!==(r.event==='push'?'skipped':'success')||!(mainGate[0].number<proofGate[0].number&&proofGate[0].number<gate[0]?.number))fail();
  if(gate.length!==1||action.length!==1||gate[0].status!=='completed'||gate[0].conclusion!=='failure'||action[0].status!=='completed'||action[0].conclusion!=='skipped'||!(gate[0].number<action[0].number))fail();
 }
 return env.GITHUB_SHA;
}
if(require.main===module){
 (async()=>{const proof=await verifyStoppedRuns(process.env);const file=process.env.GITHUB_ENV;if(typeof file!=='string'||!file)fail();require('node:fs').appendFileSync(file,'ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF='+proof+'\n');console.log('ZS_APP_STAGE_RECOVERY_PROVEN');})().catch(()=>{console.error('ZS_APP_STAGE_RECOVERY_NOT_PROVEN');process.exitCode=1});
}
module.exports={ordinaryUpdateScopeAllowed,recoveryScopeAllowed,verifyStoppedRuns,verifyCommentEvent,commentScope};
