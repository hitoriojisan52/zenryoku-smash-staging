'use strict';
// Defense in depth: restrict credential, endpoint, method, phase, exact
// mutation body and acknowledged new IDs. Unknown mutation results seal it.
// Provider job only; no standalone command.
const p=require('./t01-transfer-provider-first-use.cjs'),g=require('./t01-transfer-smoke-gate.cjs');
const {createHash}=require('node:crypto'),hash=x=>createHash('sha256').update(x).digest('hex');
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v),same=(a,b)=>stable(a)===stable(b);
const fail=x=>{throw Error('T01_SMOKE_TRANSPORT_'+x)},uuid=x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x??''),id32=x=>/^[a-f0-9]{32}$/.test(x??'');
const gb='https://api.github.com/repos/'+p.REPO+'/',base='https://api.cloudflare.com/client/v4',cb=base+'/accounts/'+p.ACCOUNT;
const parse=x=>{try{return JSON.parse(x)}catch{fail('JSON')}};
const queryBody=(sql,...params)=>({sql,params:params.map(String)});
const inventorySql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
const inv={batch:[queryBody(inventorySql)]},post={batch:[queryBody(inventorySql),queryBody("SELECT (SELECT COUNT(*) FROM members) members,(SELECT COUNT(*) FROM app_entry_tournaments) tournaments,(SELECT COUNT(*) FROM ledger_rows) ledger,(SELECT COUNT(*) FROM operation_audit) audit"),queryBody("SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1")]};
const rollback={batch:[queryBody("CREATE TABLE t01_rollback_probe(n INTEGER CONSTRAINT t01_rollback_guard CHECK(n=1))"),queryBody("INSERT INTO t01_rollback_probe VALUES(1)"),queryBody("INSERT INTO t01_rollback_probe VALUES(0)")]};
function makeTransport(c,artifact,runner,fetcher,clock=Date.now,verifyGate){
 if(c.cf===c.ro||typeof fetcher!=='function'||typeof verifyGate!=='function'||artifact?.revision!==p.CANDIDATE||!artifact?.fixture?.batch||hash(artifact.source??'')!==artifact.bundleDigest)fail('SCOPE');
 let worker,db,version,phase=0,stopped=false,queries=0,gateChecks=0,inventoryReads=0,postReads=0,snapshots=0;
 const zoneIds=new Set(),ghPaths=new Set(['git/ref/heads/main','actions/runs/'+c.runId,'actions/runs/'+g.OLD.run,'actions/runs/'+g.OLD.run+'/jobs?filter=latest&per_page=100','actions/workflows/'+p.WORKFLOW.split('/').at(-1),'actions/workflows/'+p.WORKFLOW.split('/').at(-1)+'/runs?event=issue_comment&per_page=100','issues/comments/'+c.permit,'pulls/1282','actions/runs?event=pull_request&head_sha='+p.CANDIDATE+'&per_page=100']);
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
   if(url===cb+'/workers/observability/telemetry/query'&&opt.method==='POST'){const b=parse(opt.body);if(++queries>89||!same(b,p.telemetryQuery(b?.timeframe?.from,b?.timeframe?.to))||b.timeframe.to>clock()+1000||b.timeframe.to<clock()-30000||phase!==5&&(phase!==0||queries!==1))fail('OBS_SCOPE');return fetcher(url,opt);}
   fail('RO_SCOPE');
  }
  if(auth!=='Bearer '+c.cf)fail('CF_TOKEN');
  const w=worker?cb+'/workers/workers/'+worker:null,d=db?cb+'/d1/database/'+db:null;
  if(read&&url===base+'/zones?account.id='+p.ACCOUNT+'&page=1&per_page=50&type=full,partial,secondary,internal'){
   const r=await fetcher(url,opt);if(r.ok){let j;try{j=await p.readJsonBounded(r.clone(),4*1024*1024);}catch(e){stopped=true;void r.body?.cancel().catch(()=>{});throw e;}zoneIds.clear();if(Array.isArray(j.result)&&j.result.length<=50&&j.result.every(z=>id32(z.id)&&z.account?.id===p.ACCOUNT))for(const z of j.result)zoneIds.add(z.id);}return r;
  }
  if(read&&[...zoneIds].some(z=>url===base+'/zones/'+z+'/workers/routes'))return fetcher(url,opt);
  const reads=[cb+'/workers/workers?page=1&per_page=100',cb+'/d1/database?page=1&per_page=100',...(worker?[w,w+'/versions?page=1&per_page=100']:[]),...(db?[d]:[]),...(version?[w+'/versions/'+version+'?include=modules',cb+'/workers/scripts/'+p.NAME+'/deployments',cb+'/workers/scripts/'+p.NAME+'/schedules',cb+'/workers/domains?service='+p.NAME,cb+'/workers/scripts/'+p.NAME+'/subdomain']:[])];
  if(read&&reads.includes(url))return fetcher(url,opt);
  if(opt.method!=='POST'||typeof opt.body!=='string'||gateChecks!==2)fail('MUTATION_SCOPE');
  const b=parse(opt.body);
  if(d&&url===d+'/query'){
   const snap={batch:runner.snapshotPlan(p.fixtureId).map(x=>queryBody(x.sql,...x.params))};
   if(same(b,inv)&&phase>=2&&phase<=3&&++inventoryReads<=2||same(b,post)&&phase===4&&++postReads===1||same(b,snap)&&phase===5&&++snapshots<=3)return fetcher(url,opt);
   if(phase===2&&same(b,rollback)&&inventoryReads===1){phase=3;try{return await fetcher(url,opt);}catch(e){stopped=true;throw e;}}
   if(phase===3&&inventoryReads===2&&same(b,{batch:artifact.fixture.batch})){phase=4;try{return await fetcher(url,opt);}catch(e){stopped=true;throw e;}}
   fail('SQL_SCOPE');
  }
  let op;
  if(url===cb+'/workers/workers'&&phase===0&&same(b,p.workerBody))op='worker';
  else if(url===cb+'/d1/database'&&phase===1&&same(b,{name:p.DBNAME}))op='db';
  else if(w&&url===w+'/versions?deploy=true'&&phase===4&&postReads===1){
   const exp=b.bindings?.find(x=>x.name==='T01_EXPIRES')?.text,keys=['T01_GATE','T01_AUTH','T01_AUDIT'],secrets=Object.fromEntries(keys.map(k=>[k,b.bindings?.find(x=>x.name===k)?.text]));
   if(!/^\d{13}$/.test(exp??'')||Number(exp)<clock()+800000||Number(exp)>clock()+900000||Object.values(secrets).some(v=>!/^([a-f0-9]{64})$/.test(v??''))||new Set(Object.values(secrets)).size!==3||!same(b.bindings,p.bindings(db,secrets,Number(exp)))||Object.keys(b).sort().join()!=='annotations,bindings,compatibility_date,main_module,modules'||!same(b.annotations,{'workers/tag':'zs-t01-transfer-isolated-v1','workers/message':'T01 fictional capacity validation '+p.CANDIDATE})||b.main_module!=='worker.mjs'||b.compatibility_date!=='2026-11-24'||b.modules?.length!==1||b.modules[0].name!=='worker.mjs'||b.modules[0].content_type!=='application/javascript+module'||hash(Buffer.from(b.modules[0].content_base64??'','base64'))!==artifact.bundleDigest)fail('VERSION_SCOPE');op='version';
  }
  if(!op)fail('MUTATION_SCOPE');
  // Consume an intent once regardless of result; never retry.
  try{
   const r=await fetcher(url,opt);if(!r?.ok||r.redirected!==false){stopped=true;return r;}
   let j;try{j=await p.readJsonBounded(r.clone(),256*1024);}catch(e){void r.body?.cancel().catch(()=>{});throw e;}const x=j.result;if(j.success!==true){stopped=true;return r;}
   if(op==='worker'){if(!id32(x?.id)||x.id===g.OLD.worker||x.name!==p.NAME)fail('NEW_WORKER');worker=x.id;phase=1;}
   if(op==='db'){if(!uuid(x?.uuid)||x.uuid===g.OLD.db||x.name!==p.DBNAME)fail('NEW_DB');db=x.uuid;phase=2;}
   if(op==='version'){if(!uuid(x?.id)||x.id===g.OLD.version)fail('NEW_VERSION');version=x.id;phase=5;}
   return r;
  }catch(e){stopped=true;throw e;}
 };
 ot.verifyGate=async args=>{if(stopped||gateChecks>=2||phase!==0||args?.c!==c||await verifyGate(args)!==true)fail('GATE');gateChecks++;return true;};
 return ot;
}
module.exports={makeTransport};
