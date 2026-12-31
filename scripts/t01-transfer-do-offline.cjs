'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{performance}=require('node:perf_hooks'),{createHash}=require('node:crypto');
const cp=require('node:child_process'),candidate=path.resolve(process.argv[2]??'candidate'),runtime=path.resolve(process.argv[3]??'runtime'),root=path.resolve(__dirname,'..');
const actual=cp.execFileSync('git',['-C',candidate,'rev-parse','HEAD'],{encoding:'utf8',timeout:15000}).trim();
if(actual!=='1f7fab43471eb89087b95469ba88d10be1f25dca')throw Error('SOURCE_DRIFT');
const {Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[runtime]})),esbuild=require(require.resolve('esbuild',{paths:[runtime]}));
const {runTransfer}=require('./t01-transfer-history/t01-transfer-runner.cjs'),{compileFixture}=require('./t01-transfer-business-tenth/t01-transfer-cold-provider.cjs');
const cfg=require(path.join(candidate,'scripts/t01-transfer-isolated-fixture.cjs')),fixture=compileFixture(cfg);
assert.equal(fixture.inventoryDigest,'37128732279901e7d88c4511ba39b4c8209a2659ed9065d90ca0318a92cc6b3c');
async function build(){
 const x=await esbuild.build({absWorkingDir:candidate,stdin:{contents:fs.readFileSync(path.join(__dirname,'t01-transfer-do-worker.mjs'),'utf8'),resolveDir:path.join(candidate,'scripts'),sourcefile:'scripts/t01-transfer-do-worker.mjs'},bundle:true,format:'esm',platform:'browser',target:'es2022',write:false,legalComments:'none',logLevel:'silent',metafile:true,external:['cloudflare:workers']});
 if(x.outputFiles.length!==1||Object.values(x.metafile.outputs).some(o=>o.imports.some(i=>i.path!=='cloudflare:workers'||!i.external))||Object.keys(x.metafile.inputs).some(p=>p.startsWith('../')||p.includes('node_modules/')))throw Error('BUNDLE_SCOPE');
 return x.outputFiles[0].text;
}
const rev='e8e419abfb54be42266e30ce125ed74f5e2da5ee',id='t01-fiction-'+createHash('sha256').update(rev).digest('hex').slice(0,12),ORIGIN='https://t01-capacity-isolated.invalid',NAME='zenryoku-smash-t01-transfer-isolated',sec={T01_GATE:'a'.repeat(64),T01_AUTH:'b'.repeat(64),T01_AUDIT:'c'.repeat(64)},now=Date.now(),expiry=String(now+890000);
const pins={origin:ORIGIN,worker:NAME,database:'11111111-1111-1111-1111-111111111111',deployment:'22222222-2222-2222-2222-222222222222',version:'33333333-3333-3333-3333-333333333333',revision:rev};
(async()=>{
 const source=await build(); console.log('DO_BUNDLE_SHA256',createHash('sha256').update(source).digest('hex'));
 const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,workers:[{name:'t01-do-local',modules:true,script:source,compatibilityDate:'2026-11-24',d1Databases:{T01_DB:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'},d1Persist:false,durableObjects:{T01_COMPUTE:{className:'T01TransferCompute',useSQLite:true}},bindings:{...sec,T01_FIXTURE:id,T01_REVISION:rev,T01_EXPIRES:expiry}}]}));
 try{
 const readiness=async(over={})=>mf.dispatchFetch(ORIGIN+'/d1-app/v1/t01-compute/readiness',{method:'GET',headers:{authorization:'Bearer '+sec.T01_GATE,'x-zs-t01-trace':'1'.repeat(16),...over}});
 const no=await readiness({authorization:'Bearer '+'0'.repeat(64)});assert.equal(no.status,403);
 const yes=await readiness();assert.equal(yes.status,200);assert.match(yes.headers.get('x-zs-t01-compute-id'),/^[a-f0-9]{64}$/);assert.equal(yes.headers.get('x-zs-t01-trace'),'1'.repeat(16));
 const noTrace=await readiness({'x-zs-t01-trace':'wrong'});assert.equal(noTrace.status,403);
 const db=await mf.getD1Database('T01_DB','t01-do-local');const q=fixture.batch;for(let i=0;i<q.length;i+=25)await db.batch(q.slice(i,i+25).map(x=>db.prepare(x.sql).bind(...x.params)));
 let dispatched=0;const durations=[];
 const request=async({path,method,body,traceId,headers})=>{const t=performance.now(),res=await mf.dispatchFetch(ORIGIN+path,{method,headers:{origin:ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json',authorization:'Bearer '+sec.T01_GATE,'x-zs-t01-trace':traceId,...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),j=await res.json();dispatched++;durations.push({path,wall:performance.now()-t,status:res.status});if(dispatched<=6||res.status!==200)console.log('local',dispatched,path,res.status,j.error??null);const exchange=path.endsWith('/auth/liff/exchange');if(exchange&&res.status===200)assert.deepEqual(j,{ok:true});return {traceId:res.headers.get('x-zs-t01-trace'),status:res.status,data:exchange&&res.status===200?{}:j.data,code:j.error,cookies:res.headers.getSetCookie()};};
 const measureGroup=async rows=>rows.map(r=>({scriptName:NAME,scriptVersion:{id:pins.version},outcome:'ok',cpuTimeMs:0,wallTimeMs:0,event:{request:{url:ORIGIN+r.path,method:r.method,headers:{'x-zs-t01-trace':r.traceId}},response:{status:r.status}}}));
 const readFixed=async plan=>{const out=await db.batch(plan.map(x=>db.prepare(x.sql).bind(...x.params)));return Object.fromEntries(plan.map((x,i)=>[x.name,out[i].results]));};
 const provider=require('./t01-transfer-do-provider.cjs');
 const checkBoundary=async()=>({...provider.boundaryReceipt({database:pins.database,version:pins.version,deployment:pins.deployment,validUntil:Date.now()+90000}),revision:rev});
 const inventory="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
 const state="SELECT (SELECT COUNT(*) FROM members) members,(SELECT COUNT(*) FROM app_entry_tournaments) tournaments,(SELECT COUNT(*) FROM ledger_rows) ledger,(SELECT COUNT(*) FROM operation_audit) audit";
 const marker="SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1",auth="SELECT (SELECT COUNT(*) FROM app_liff_sessions) sessions,(SELECT COUNT(*) FROM app_liff_challenges) challenges";
 const snapshotPlan=require('./t01-transfer-history/t01-transfer-runner.cjs').snapshotPlan(id);
 const pre=await db.batch([...([inventory,state,marker,auth].map(sql=>({sql,params:[]}))),...snapshotPlan].map(x=>db.prepare(x.sql).bind(...x.params)));
 assert.equal(provider.verifyEmptyFixture(pre.map(x=>x.results),fixture),true);
 const result=await runTransfer({scope:{fixtureId:id,fixtureRevision:rev,year:2027,isolated:true,noOutboundLine:true},pins,request,measureGroup,readFixed,checkBoundary,mode:'full'});
 assert.equal(result.calls,414);assert.equal(result.raceSingleCommit,true);assert.equal((await db.prepare('PRAGMA foreign_key_check').all()).results.length,0);
 console.log(JSON.stringify({localOnly:true,realD1Local:true,sameWorkerDO:true,calls:result.calls,snapshots:result.snapshots,groups:result.groups,raceSingleCommit:true,providerEvidence:false,timingEvidence:false,mockTelemetry:true,maxWallMs:Math.max(...durations.map(x=>x.wall)),totalWallMs:durations.reduce((v,x)=>v+x.wall,0)}));
 }finally{await mf.dispose();}
})().catch(e=>{console.error('STOP',e.message,e.partial&&{calls:e.partial.calls,observed:e.partial.observed,last:e.partial.evidence?.at(-1)?.name});process.exitCode=1;});
