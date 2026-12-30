'use strict';
// Retained isolated target only: one version upload, no new resource or SQL writes. Unknown mutation results seal the transport.
// Provider job only; no standalone command.
const p=require('./t01-transfer-cold-provider.cjs'),g=require('./t01-transfer-cold-gate.cjs'),old=require('../t01-transfer-retained/old-stop-proof.cjs'),second=require('../t01-transfer-history/second-stop-proof.cjs'),third=require('../t01-transfer-cold-smoke/third-stop-proof.cjs'),fourth=require('../t01-transfer-begin-smoke/fourth-stop-proof.cjs'),fifth=require('../t01-transfer-sixth-smoke/fifth-stop-proof.cjs'),sixth=require('./sixth-stop-proof.cjs');
const {createHash}=require('node:crypto'),hash=x=>createHash('sha256').update(x).digest('hex');
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v),same=(a,b)=>stable(a)===stable(b);
const fail=x=>{throw Error('T01_SMOKE_TRANSPORT_'+x)},uuid=x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x??''),id32=x=>/^[a-f0-9]{32}$/.test(x??'');
const gb='https://api.github.com/repos/'+p.REPO+'/',base='https://api.cloudflare.com/client/v4',cb=base+'/accounts/'+p.ACCOUNT;
const parse=x=>{try{return JSON.parse(x)}catch{fail('JSON')}};
const queryBody=(sql,...params)=>({sql,params:params.map(String)});
const inventorySql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
const inv={batch:[queryBody(inventorySql)]},post={batch:[queryBody(inventorySql),queryBody("SELECT (SELECT COUNT(*) FROM members) members,(SELECT COUNT(*) FROM app_entry_tournaments) tournaments,(SELECT COUNT(*) FROM ledger_rows) ledger,(SELECT COUNT(*) FROM operation_audit) audit"),queryBody("SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1")]};
function makeTransport(c,artifact,runner,fetcher,clock=Date.now,verifyGate){
 if(c.cf===c.ro||typeof fetcher!=='function'||typeof verifyGate!=='function'||artifact?.revision!==p.CANDIDATE||artifact.fixtureRevision!==p.fixtureRevision||!artifact?.fixture?.batch||hash(artifact.source??'')!==artifact.bundleDigest||artifact.bundleDigest!==c.bundle)fail('SCOPE');
 const worker=old.OLD.worker,db=old.OLD.database;let version,attempted=false,stopped=false,queries=0,canaryQueries=0,oldTelemetry=0,gateChecks=0,postReads=0,baselineReads=0,snapshots=0,preservedReads=0;
 const zoneIds=new Set(),ghPaths=new Set(['git/ref/heads/main','actions/runs/'+c.runId,'actions/runs/'+g.OLD.run,'actions/runs/'+g.OLD.run+'/jobs?filter=latest&per_page=100','actions/runs/'+fifth.DIAG.run,'actions/runs/'+fifth.DIAG.run+'/jobs?filter=latest&per_page=100','actions/workflows/'+p.WORKFLOW.split('/').at(-1),'actions/workflows/'+p.WORKFLOW.split('/').at(-1)+'/runs?event=issue_comment&per_page=100','issues/comments/'+c.permit,'pulls/1282','actions/runs?event=pull_request&head_sha='+p.CANDIDATE+'&per_page=100']);
 const ot=async (url,opt)=>{
  if(stopped||opt?.redirect!=='manual'||!['GET','POST'].includes(opt.method))fail('STOP_OR_METHOD');
  const u=new URL(url),auth=opt.headers?.authorization,read=opt.method==='GET'&&opt.body===undefined;
  if(url.startsWith(gb)){if(!read||auth!=='Bearer '+c.gh||!ghPaths.has(url.slice(gb.length)))fail('GH_SCOPE');const r=await fetcher(url,opt);if(r?.ok===true&&r.headers?.get('link'))fail('GH_PAGINATION');return r;}
  const ro=auth==='Bearer '+c.ro;
  if(ro&&url===base+'/graphql'&&opt.method==='POST'){
   const b=parse(opt.body),day=new Date(clock()).toISOString().slice(0,10);
   if(Object.keys(b).sort().join()!=='query,variables'||b.variables?.accountTag!==p.ACCOUNT)fail('GRAPH_SCOPE');
   const allowed=[['query EntryQuota($accountTag: string!, $day: Date!) { viewer { accounts(filter:{accountTag:$accountTag}) { d1AnalyticsAdaptiveGroups(limit:1,filter:{date_geq:$day,date_leq:$day},orderBy:[date_DESC]) { dimensions { date } sum { rowsRead rowsWritten } } } } }',b.variables.day===day&&Object.keys(b.variables).sort().join()==='accountTag,day'],['query StageWorkerUsage($accountTag: string!, $start: Time!, $end: Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { workersInvocationsAdaptive(limit:1,filter:{datetime_geq:$start,datetime_lt:$end}) { sum { requests } } } } }',Object.keys(b.variables).sort().join()==='accountTag,end,start'&&b.variables.start===day+'T00:00:00.000Z'&&Date.parse(b.variables.end)<=clock()+1000&&Date.parse(b.variables.end)>=clock()-30000]];
   if(!allowed.some(([q,v])=>q===b.query&&v))fail('GRAPH_SCOPE');
   return fetcher(url,opt);
  }
  if(ro){
   if(read&&url===cb+'/observability/usage/limit')return fetcher(url,opt);
   if(read&&url.startsWith(cb+'/workers/observability/usage?from=')){if([...u.searchParams.keys()].join()!=='from,to'||Number(u.searchParams.get('from'))!==Date.parse(new Date(clock()).toISOString().slice(0,10)+'T00:00:00Z')||Number(u.searchParams.get('to'))>clock()+1000||Number(u.searchParams.get('to'))<clock()-30000)fail('USAGE_SCOPE');return fetcher(url,opt);}
   if(url===cb+'/workers/observability/telemetry/query'&&opt.method==='POST'){
    const b=parse(opt.body);
    if(!version){if(attempted||++oldTelemetry>6||clock()<sixth.SIX.end||!same(b,[old.window,second.window,third.window,fourth.window,fifth.window,sixth.window][oldTelemetry-1]))fail('OLD_OBS_SCOPE');return fetcher(url,opt);}
    if((snapshots===0?++canaryQueries>16:++queries>88)||!same(b,p.telemetryQuery(b?.timeframe?.from,b?.timeframe?.to))||b.timeframe.from<sixth.SIX.end||b.timeframe.to>clock()+1000||b.timeframe.to<clock()-30000)fail('OBS_SCOPE');return fetcher(url,opt);
   }
   fail('RO_SCOPE');
  }
  if(auth!=='Bearer '+c.cf)fail('CF_TOKEN');
  const w=worker?cb+'/workers/workers/'+worker:null,d=db?cb+'/d1/database/'+db:null;
  if(read&&url===base+'/zones?account.id='+p.ACCOUNT+'&page=1&per_page=50&type=full,partial,secondary,internal'){
   const r=await fetcher(url,opt);if(r.ok){let j;try{j=await p.readJsonBounded(r.clone(),4*1024*1024);}catch(e){stopped=true;void r.body?.cancel().catch(()=>{});throw e;}zoneIds.clear();if(Array.isArray(j.result)&&j.result.length<=50&&j.result.every(z=>id32(z.id)&&z.account?.id===p.ACCOUNT))for(const z of j.result)zoneIds.add(z.id);}return r;
  }
  if(read&&[...zoneIds].some(z=>url===base+'/zones/'+z+'/workers/routes'))return fetcher(url,opt);
  const reads=[cb+'/workers/workers?page=1&per_page=100',cb+'/d1/database?page=1&per_page=100',w,w+'/versions?page=1&per_page=100',d,w+'/versions/'+old.OLD.version+'?include=modules',w+'/versions/'+second.SECOND.version+'?include=modules',w+'/versions/'+third.THIRD.version+'?include=modules',w+'/versions/'+fourth.FOURTH.version+'?include=modules',w+'/versions/'+fifth.F.version+'?include=modules',w+'/versions/'+sixth.SIX.version+'?include=modules',cb+'/workers/scripts/'+p.NAME+'/deployments',cb+'/workers/scripts/'+p.NAME+'/schedules',cb+'/workers/domains?service='+p.NAME,cb+'/workers/scripts/'+p.NAME+'/subdomain',...(version?[w+'/versions/'+version+'?include=modules']:[])];
  if(read&&reads.includes(url))return fetcher(url,opt);
  if(opt.method!=='POST'||typeof opt.body!=='string')fail('MUTATION_SCOPE');
  const b=parse(opt.body);
  if(url===d+'/query'){
   const snap={batch:runner.snapshotPlan(p.fixtureId).map(x=>queryBody(x.sql,...x.params))};
   // Retained database is SELECT-only, before and after version change.
   if(!attempted&&gateChecks===1&&oldTelemetry===6&&same(b,post)&&++postReads===1||!attempted&&gateChecks===1&&postReads===1&&same(b,{batch:[...sixth.countsPlan,...sixth.rowsPlan]})&&++baselineReads===1||version&&gateChecks===2&&same(b,snap)&&++snapshots<=3||version&&gateChecks===2&&snapshots>=2&&same(b,{batch:[...sixth.rowsPlan,...sixth.emptyPlan]})&&++preservedReads===1)return fetcher(url,opt);
   fail('SQL_SCOPE');
  }
  if(url!==w+'/versions?deploy=true'||gateChecks!==2||attempted||version||clock()<sixth.SIX.end||oldTelemetry!==6||postReads!==1||baselineReads!==1)fail('MUTATION_SCOPE');
  const exp=b.bindings?.find(x=>x.name==='T01_EXPIRES')?.text,keys=['T01_GATE','T01_AUTH','T01_AUDIT'],secrets=Object.fromEntries(keys.map(k=>[k,b.bindings?.find(x=>x.name===k)?.text]));
  if(!/^\d{13}$/.test(exp??'')||Number(exp)<clock()+800000||Number(exp)>clock()+900000||Object.values(secrets).some(v=>!/^([a-f0-9]{64})$/.test(v??''))||new Set(Object.values(secrets)).size!==3||!same(b.bindings,p.bindings(db,secrets,Number(exp)))||Object.keys(b).sort().join()!=='annotations,bindings,compatibility_date,main_module,modules'||!same(b.annotations,{'workers/tag':'zs-t01-transfer-isolated-v1','workers/message':'T01 fictional capacity validation '+p.CANDIDATE})||b.main_module!=='worker.mjs'||b.compatibility_date!=='2026-11-24'||b.modules?.length!==1||b.modules[0].name!=='worker.mjs'||b.modules[0].content_type!=='application/javascript+module'||hash(Buffer.from(b.modules[0].content_base64??'','base64'))!==artifact.bundleDigest||artifact.bundleDigest!==c.bundle)fail('VERSION_SCOPE');
  attempted=true;
  try{
   const r=await fetcher(url,opt);if(!r?.ok||r.redirected!==false){stopped=true;return r;}
   let j;try{j=await p.readJsonBounded(r.clone(),256*1024);}catch(e){void r.body?.cancel().catch(()=>{});throw e;}
   if(j.success!==true||!uuid(j.result?.id)||sixth.prior.some(x=>x.version===j.result.id)){stopped=true;fail('VERSION_ACK');}version=j.result.id;return r;
  }catch(e){stopped=true;throw e;}
 };
 ot.verifyGate=async args=>{if(stopped||gateChecks>=2||attempted||args?.c!==c||await verifyGate(args)!==true)fail('GATE');gateChecks++;return true;};
 return ot;
}
module.exports={makeTransport};
