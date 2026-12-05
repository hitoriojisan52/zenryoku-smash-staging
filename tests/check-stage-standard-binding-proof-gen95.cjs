'use strict';
const assert=require('node:assert/strict');
const {retained,routeProof,verifyVersion,ACCOUNT,SEED,Z}=require('../scripts/stage-standard-binding-proof-gen95.cjs');
const {pack,NAME}=require('../scripts/stage-standard-deploy-probe.cjs');
const id='a'.repeat(32),zone='b'.repeat(32),other='c'.repeat(32),fresh='11111111-1111-4111-8111-111111111111';
const W='/workers/workers',S='/workers/scripts/'+NAME,V=W+'/'+id+'/versions',P='?page=1&per_page=100';
const res=result=>({success:true,result}), list=a=>({...res(a),result_info:{page:1,count:a.length,total_count:a.length,total_pages:a.length?1:0}});
const version=(k)=>{const p=pack(k);return {id:k==='seed'?SEED:fresh,number:k==='seed'?1:2,urls:[],bindings:[],main_module:p.main,compatibility_date:p.metadata.compatibility_date,modules:[{name:p.main,content_type:'application/javascript+module',content_base64:Buffer.from(p.modules[p.main]).toString('base64')}]};};
async function fixture(fault){
 let writes=0,deployed=false;const reports=[];
 const worker=()=>({id,name:NAME,subdomain:{enabled:fault==='public',previews_enabled:false},observability:{enabled:false},logpush:false,deployed_on:deployed?'2026-01-01T00:00:00Z':null});
 const read=async path=>{
  if(path===W+P)return list([{id:other,name:'other'},worker()]);
  if(path===W+'/'+id)return res(worker());
  if(path==='/workers/domains?service='+NAME)return res(fault==='domain'?[{}]:[]);
  if(path===S+'/schedules')return res({schedules:[]});
  if(path===S+'/subdomain')return res({enabled:false,previews_enabled:false});
  if(path===V+P)return list(deployed?[{id:SEED},{id:fresh}]:[{id:fault==='wrong-seed'?fresh:SEED}]);
  if(path===V+'/'+SEED+'?include=modules'){const v=version('seed');if(fault==='seed-code')v.modules[0].content_base64='changed';if(['alternate','alternate-missing','alternate-nonempty','alternate-wrong','post-alternate'].includes(fault))delete v.bindings;return res(v)}
  if(path===S+'/versions/'+SEED){return res({id:fault==='alternate-wrong'?fresh:SEED,number:1,resources:fault==='alternate-missing'?{}:{bindings:fault==='alternate-nonempty'?[{}]:[]}})}
  if(path===S+'/versions/'+fresh)return res({id:fresh,number:2,resources:{bindings:[]}});
  if(path===V+'/'+fresh+'?include=modules'){const v=version('standard');if(fault==='post-alternate')delete v.bindings;return res(v)}
  if(path===S+'/deployments'+P)return res({deployments:deployed||fault==='active'?[{versions:[{version_id:fresh,percentage:100}]}]:[]});
  if(path===S+'/secrets')return res(fault==='secret'?[{}]:[]);
  if(path===S+'/settings')return res({bindings:[],compatibility_date:pack('standard').metadata.compatibility_date});
  throw Error('unexpected '+path);
 };
 const zoneRead=async path=>{
  if(path===Z){if(fault==='zone-missing')return res([]);return list([{id:zone,account:{id:ACCOUNT}}])}
  assert.equal(path,'/zones/'+zone+'/workers/routes');
  return res(fault==='route'||fault==='post-route'&&deployed?[{id:other,pattern:'example.com/*',script:NAME}]:[{id:other,pattern:'example.com/*',script:'other'}]);
 };
 let error,result;
 try{result=await retained({read,zoneRead,authorize:async()=>{if(fault==='quota')throw Error('quota')},upload:async(path,body)=>{assert.equal(path,S);assert.deepEqual(JSON.parse(await body.get('metadata').text()).bindings,[]);writes++;deployed=true;if(fault==='unknown')throw Error('unknown')},content:async()=>new Response(pack('standard').modules[pack('standard').main],{headers:{'content-type':'application/javascript'}}),report:s=>reports.push(s)})}catch(e){error=e}
 return {writes,error,result,reports};
}
(async()=>{
 const ok=await fixture('');if(ok.error)throw ok.error;assert.equal(ok.writes,1);assert(ok.result.seedRetained&&ok.result.closed);assert(ok.reports.includes('PASS'));
 for(const f of ['alternate-missing','alternate-nonempty','alternate-wrong','public','domain','wrong-seed','seed-code','active','secret','zone-missing','route','quota']){const r=await fixture(f);assert(r.error,f);assert.equal(r.writes,0,f);assert(!r.reports.includes('PASS'))}
 for(const f of ['alternate','post-alternate']){const r=await fixture(f);if(r.error)throw r.error;assert.equal(r.writes,1);assert(r.reports.includes('VERSION_BINDINGS_ALTERNATE'))}
 for(const f of ['unknown','post-route']){const r=await fixture(f);assert(r.error,f);assert.equal(r.writes,1);assert(!r.reports.includes('PASS'))}
 await assert.rejects(routeProof([{id:zone,account:{id:other}}],async()=>res([])));
 await assert.rejects(routeProof([{id:zone,account:{id:ACCOUNT}}],async()=>res([{}])));
 assert.equal(await routeProof([],async()=>{throw Error('unexpected')}),'');
 const fs=require('node:fs'),path=require('node:path');
 const source=fs.readFileSync(path.join(__dirname,'../scripts/stage-standard-binding-proof-gen95.cjs'),'utf8');
 const workflow=fs.readFileSync(path.join(__dirname,'../.github/workflows/stage-standard-binding-proof-gen95.yml'),'utf8');
 assert(!workflow.includes('github.run_number'));assert(workflow.includes('queue: max'));assert(source.includes('b.total_count===1&&b.workflow_runs?.length===1'));
 assert(source.includes("path===W+P||path==='/workers/domains?service='+NAME?meta:editor"));
 console.log('STANDARD_RETAINED_OFFLINE_PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
