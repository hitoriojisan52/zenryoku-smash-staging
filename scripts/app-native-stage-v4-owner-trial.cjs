'use strict';
// #1221: one owner-only test link. Never register, delete, send, set default,
// change a Worker or write D1. Runtime-wide V4 synchronization stays disabled.
const fs=require('node:fs'),cp=require('node:child_process');
const register=require('./app-native-stage-v4-register.cjs'),stage=require('./app-native-business-stage.cjs'),messaging=require('./app-native-messaging-deploy.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',PARENT='c9b3b3f553166c395bfebf122d7583e6160adbbc',SUBJECT='approved-1221-stage-v4-owner-trial-20261223: #1221 one owner trial';
const fail=(reason='GATE')=>{throw Error('V4_OWNER_TRIAL_'+reason)};
const id=s=>typeof s==='string'&&/^richmenu-[a-f0-9]{32}$/.test(s),sub=s=>typeof s==='string'&&/^U[a-f0-9]{32}$/i.test(s);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function authorize(env,event,commit,now=new Date()){
 const i=commit.indexOf('\n\n');
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_WORKFLOW_REF!==REPO+'/'+register.WORKFLOW+'@refs/heads/main'||! /^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||!/^\d+$/.test(env.GITHUB_RUN_ID||'')||event?.before!==PARENT||event?.after!==env.GITHUB_SHA||event?.head_commit?.id!==env.GITHUB_SHA||event?.ref!=='refs/heads/main'||event?.sender?.id!==357278270||event?.repository?.full_name!==REPO||event?.head_commit?.message?.split('\n')[0]!==SUBJECT||now.toISOString().slice(0,10)!=='2026-12-23'||i<0||commit.slice(0,i).split('\n').filter(s=>s.startsWith('parent ')).join('\n')!=='parent '+PARENT||commit.slice(i+2).split('\n')[0]!==SUBJECT)fail('SCOPE');
}
function verifyRecovery(run,jobs){
 if(run?.id!==51343250828||run.head_sha!==PARENT||run.run_attempt!==1||run.head_branch!=='main'||run.event!=='push'||run.path!==register.WORKFLOW||run.workflow_id!==register.WORKFLOW_ID||run.repository?.full_name!==REPO||run.status!=='completed'||run.conclusion!=='success'||!Array.isArray(jobs?.jobs)||jobs.total_count!==jobs.jobs.length)fail('RECOVERY_EVIDENCE');
 for(const [name,id,status] of [['offline-safety',158619668469,'success'],['stage-v4-pixel-recovery-only',158621488224,'success'],['manual-new-business-stage-only',158621495350,'skipped']])if(jobs.jobs.filter(j=>j.name===name&&j.id===id&&j.status==='completed'&&j.conclusion===status).length!==1||jobs.jobs.filter(j=>j.name===name).length!==1)fail('RECOVERY_EVIDENCE');
}
// The prior authenticated setup owner, sole developer and sole active admin
// must be the same row. No name or ID supplied in GitHub, output or client UI.
async function ownerSql(){
 const {mySmashMemberScopeSql}=await import('../d1-staging/app-native/my-smash-read.mjs');
 return `SELECT m.line_user_id AS sub,d.role_version AS version,CASE WHEN EXISTS(SELECT 1 FROM app_smash_publication p WHERE p.singleton_key='smash' AND ${mySmashMemberScopeSql}) THEN 1 ELSE 0 END AS hidden,EXISTS(SELECT 1 FROM app_entry_tournaments t JOIN app_entry_schedule_options o USING(tournament_id) WHERE t.published=1 AND o.event_date>?) AS tournament FROM app_setup_state s JOIN members m ON m.member_id=s.bootstrap_admin_member_id JOIN app_developer_accounts d ON d.member_id=m.member_id WHERE s.singleton_key='app' AND s.state='ready' AND s.generation=2 AND m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL AND d.role_version>=1 AND (SELECT COUNT(*) FROM app_developer_accounts)=1 AND (SELECT COUNT(*) FROM members WHERE active=1 AND is_admin=1)=1 AND EXISTS(SELECT 1 FROM app_liff_sessions a JOIN app_liff_challenges h ON h.challenge_hash=a.challenge_hash AND h.browser_hash=a.browser_hash WHERE a.member_binding=m.member_id AND h.completed_at IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM withdrawal_history w WHERE w.member_id=m.member_id) AND (SELECT COUNT(*) FROM zs_app_business_stage_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_STAGE_20261124' AND auth_only=1)=1 LIMIT 2`;
}
function ownerState(rows){if(!Array.isArray(rows)||rows.length!==1||!sub(rows[0]?.sub)||!Number.isSafeInteger(rows[0].version)||rows[0].version<1||![0,1].includes(rows[0].hidden)||![0,1].includes(rows[0].tournament))fail('OWNER');return {sub:rows[0].sub,version:rows[0].version,hidden:rows[0].hidden===1,tournament:rows[0].tournament===1};}
function checkBinding(c,surface){const b=surface?.settings?.bindings?.filter(x=>x.name==='APP_NATIVE_BFF_DB');if(!Array.isArray(b)||b.length!==1||b[0].type!=='d1'||(b[0].id??b[0].database_id)!==c.id)fail('DB_BINDING');}
async function runTrial({flags,token,readOwner,snapshot,readLink,readImage,render,verifyImage,assertMain,link,log=console.log}){
 if(!flags.profilePublic||!flags.gachaPublic||!flags.memberPublic)fail('FEATURES');
 const {classifyInventory}=require('./app-native-stage-v4-diagnostic.cjs'),{inspectV4}=await import('../d1-staging/app-native/rich-menu-v4-publication.mjs'),{v4Selection}=await import('../d1-staging/app-native/rich-menu-v4.mjs'),m=await import('../d1-staging/app-native/rich-menu.mjs');
 const first=await readOwner();const before=await snapshot();
 const inv=await classifyInventory({...before,flags},token,flags.tall);if(inv.state!=='COMPLETE_DEFINITIONS_AND_ALIASES'||!inv.legacyVerified||!inv.pairReady||!inv.defaultUnchanged||inv.foreignAliasCount!==0)fail('INVENTORY');
 const v4=inspectV4({environment:'stage',full: m.STAGE_LIFF,profilePublic:flags.profilePublic,gachaPublic:flags.gachaPublic,menus:before.menus,aliases:before.aliases});
 const old=await m.discoverCatalog(token,async()=>Response.json({richmenus:before.menus.filter(x=>!v4.known.has(x.richMenuId))}),{exclusive:true,tallId:flags.tall});
 const current=await readLink(first.sub);const oldKeys=[14,15].flatMap(version=>Object.entries(old['tabbedV'+version]).filter(([,v])=>v===current).map(([key])=>({version,key})));if(!id(current)||oldKeys.length!==1)fail('PRIOR_LINK');
 const prior=oldKeys[0],catalog=v4.selected.find(x=>x.tournament===first.tournament);if(!catalog?.ready)fail('INVENTORY');
 // Preserve tab only if it is valid for the current admin and hidden gate.
 const key=v4Selection(catalog.def,{role:'admin',hidden:first.hidden,previous:prior.key}),wanted=catalog.ids[key];if(!id(wanted)||wanted===current)fail('SELECTION');
 const expected=await render(catalog.def.tiles[key]);if(await verifyImage(expected,await readImage(wanted))!==true)fail('IMAGE');
 // Preserve exact old canonical version/key in the private developer record,
 // not the LINE user ID or remote menu ID. Old image must remain present.
 const original=await readImage(current);require('./app-native-rich-menu-deploy.cjs').checkPng(Buffer.from(original));prior.imageSha256=require('node:crypto').createHash('sha256').update(original).digest('hex');
 await assertMain();if(!same(await readOwner(),first)||await readLink(first.sub)!==current||!same(await snapshot(),before))fail('CHANGED');
 log('V4_OWNER_TRIAL_PRIOR '+JSON.stringify(prior));log('V4_OWNER_TRIAL_INTENT '+JSON.stringify({version:catalog.def.version,key}));
 if(await link(first.sub,wanted)!==true)fail('ACK_UNKNOWN');
 if(await readLink(first.sub)!==wanted)fail('READBACK');
 if(!same(await readOwner(),first)||!same(await snapshot(),before))fail('POST_STATE_CHANGED');
 return {linked:1,prior,trial:{version:catalog.def.version,key},defaultChanged:false,webhookChanged:false,publicationAllowed:false};
}
module.exports={authorize,verifyRecovery,ownerSql,ownerState,checkBinding,runTrial,PARENT,SUBJECT};
async function main(){
 const env=process.env,event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),git=args=>cp.execFileSync('git',args,{encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();
 authorize(env,event,git(['cat-file','-p',env.GITHUB_SHA]));if(!/^\S{20,500}$/.test(env.GH_TOKEN||''))fail('SCOPE');
 const get=async p=>{const r=await fetch('https://api.github.com/repos/'+REPO+'/actions/runs'+p,{headers:{authorization:'Bearer '+env.GH_TOKEN,accept:'application/vnd.github+json'},redirect:'manual',signal:AbortSignal.timeout(10000)});if(!r.ok||r.redirected||r.headers.get('link')||r.headers.get('retry-after'))fail('RUN');return r.json();};
 register.verifyRun(env,await get('?head_sha='+env.GITHUB_SHA+'&event=push&per_page=100'));verifyRecovery(await get('/51343250828'),await get('/51343250828/jobs?filter=latest&per_page=100'));
 const assertMain=async()=>{if(git(['ls-remote','origin','refs/heads/main'])!==env.GITHUB_SHA+'\trefs/heads/main'||new Date().toISOString().slice(0,10)!=='2026-12-23')fail('MAIN');};await assertMain();
 const c=register.stageConfig(env);if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(env.ZS_APP_STAGE_DB_ID||'')||!/^\S{20,500}$/.test(env.ZS_APP_STAGE_D1_TOKEN||'')||env.ZS_APP_STAGE_D1_TOKEN===c.workerToken||env.ZS_APP_STAGE_D1_TOKEN===env.ZS_APP_STAGE_ANALYTICS_TOKEN)fail('DB_CONFIG');c.id=env.ZS_APP_STAGE_DB_ID;c.d1Token=env.ZS_APP_STAGE_D1_TOKEN;
 const quota=await require('./d1-quota-preflight.cjs').requireOrdinaryQuota({account:c.account,token:env.ZS_APP_STAGE_ANALYTICS_TOKEN,env});
 await stage.proveDb(c);const surface=await stage.proveWorker(c,{fresh:false,allowCron:true}),flags=register.stageFlags(c,surface);checkBinding(c,surface);
 const sql=await ownerSql();let queryCount=0,rowsRead=0;const readOwner=async()=>{if(++queryCount>3)fail('QUERY_LIMIT');const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+c.account+'/d1/database/'+c.id+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.d1Token,'content-type':'application/json'},body:JSON.stringify({sql,params:[date]}),signal:AbortSignal.timeout(15000)});if(!r.ok||r.redirected||r.headers.get('retry-after'))fail('DB_READ');const b=await r.json(),x=b?.result?.[0];if(b?.success!==true||b.result.length!==1||x?.success!==true||x.meta?.rows_written!==0||!Number.isSafeInteger(x.meta?.rows_read)||x.meta.rows_read<0)fail('DB_RESULT');rowsRead+=x.meta.rows_read;if(rowsRead>2000||quota.rowsRead+rowsRead>=3500000)fail('DB_READ_LIMIT');return ownerState(x.results);};
 const proof=await messaging.preflight(c,flags.bot);if(proof.bot!==flags.bot||!proof.basicId||proof.basicId==='@983lkprz'||proof.prior?.active!==true||proof.prior.endpoint!==c.origin+messaging.PATH)fail('IDENTITY');const token=proof.token;
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),px=require('./app-native-stage-v4-strict-pixels.cjs');
 let reads=0,posts=0,approved=null,owner=null;const transport=async(u,o)=>{const url=new URL(u);if(url.search||url.hash||url.username||url.password||o.redirect!=='manual'||o.headers?.authorization!=='Bearer '+token||o.body!==undefined)fail('TRANSPORT');const p=url.pathname;const image=url.origin==='https://api-data.line.me'&&/^\/v2\/bot\/richmenu\/richmenu-[a-f0-9]{32}\/content$/.test(p);const known=url.origin==='https://api.line.me'&&['/v2/bot/richmenu/list','/v2/bot/richmenu/alias/list','/v2/bot/user/all/richmenu'].includes(p);const linkRead=url.origin==='https://api.line.me'&&owner&&p==='/v2/bot/user/'+owner+'/richmenu';if(o.method==='GET'){if(!(image||known||linkRead)||++reads>16)fail('READ_SCOPE');}else if(o.method==='POST'){if(url.origin!=='https://api.line.me'||!owner||!approved||p!=='/v2/bot/user/'+owner+'/richmenu/'+approved||++posts!==1)fail('WRITE_SCOPE');}else fail('METHOD');const r=await fetch(u,o);if(r.redirected!==false||r.headers.get('retry-after')!==null||!(r.ok&&r.status===200||o.method==='GET'&&(linkRead||p==='/v2/bot/user/all/richmenu')&&r.status===404))fail('PROVIDER');return r;};
 const api=(p,options={})=>m.menuApi(token,p,{fetcher:transport,...options});const sort=(a,k)=>a.slice().sort((x,y)=>x[k].localeCompare(y[k]));
 const snapshot=async()=>{const menus=(await api('/richmenu/list'))?.richmenus,aliases=(await api('/richmenu/alias/list'))?.aliases,defaultId=await api('/user/all/richmenu',{missing:true});if(!Array.isArray(menus)||!Array.isArray(aliases)||defaultId!==null)fail('INVENTORY');return {menus:sort(menus,'richMenuId'),aliases:sort(aliases,'richMenuAliasId'),defaultId};};
 const result=await runTrial({flags,token,readOwner:async()=>{const o=await readOwner();if(owner!==null&&owner!==o.sub)fail('OWNER_CHANGED');owner=o.sub;return o;},snapshot,readLink:s=>m.linkedMenu(token,s,transport),readImage:async i=>{if(!id(i))fail('IMAGE');const u='https://api-data.line.me/v2/bot/richmenu/'+i+'/content';return px.boundedPng(await transport(u,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)}));},render:require('./app-native-rich-menu-deploy.cjs').renderV4Menu,verifyImage:(a,b)=>px.exactPixels(a,a)==='MATCH'&&px.exactImage(a,b),assertMain:async()=>{await assertMain();const s=await stage.proveWorker(c,{fresh:false,allowCron:true});checkBinding(c,s);if(!same(register.stageFlags(c,s),flags))fail('FEATURES_CHANGED');},link:async(s,i)=>{if(owner!==s||!id(i)||approved!==null)fail('WRITE_SCOPE');approved=i;return api('/user/'+s+'/richmenu/'+i,{method:'POST'});}});
 if(posts!==1||queryCount!==3)fail('FINAL');console.log('V4_OWNER_TRIAL_RESULT '+JSON.stringify({...result,reads,posts,queries:queryCount,rowsRead}));
}
if(require.main===module)main().catch(e=>{console.error('V4_OWNER_TRIAL_STOP '+(/^V4_OWNER_TRIAL_[A-Z_]+$/.test(e?.message)?e.message:'OTHER_GATE'));process.exitCode=1;});
