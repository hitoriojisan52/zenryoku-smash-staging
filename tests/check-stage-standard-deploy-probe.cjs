'use strict';
const assert=require('node:assert/strict');
const {probe,pack,NAME,complete}=require('../scripts/stage-standard-deploy-probe.cjs');
const id='a'.repeat(32),v1='11111111-1111-4111-8111-111111111111',v2='22222222-2222-4222-8222-222222222222';
const wp='/workers/workers',sp='/workers/scripts/'+NAME,vp=wp+'/'+id+'/versions';
const page='?page=1&per_page=100',other={id:'b'.repeat(32),name:'unrelated-test'};
const list=a=>({success:true,result:a,result_info:{page:1,count:a.length,total_count:a.length,total_pages:a.length?1:0}});
const res=result=>({success:true,result});
async function fixture(fault=''){
 let created=false,seeded=false,deployed=false;const writes=[],reports=[];
 const worker=()=>({id,name:NAME,subdomain:{enabled:false,previews_enabled:false},observability:{enabled:false},logpush:false,deployed_on:deployed?'2026-01-01T00:00:00Z':null});
 const version=(k)=>{const p=pack(k);return {id:k==='seed'?v1:v2,urls:[],bindings:[],main_module:p.main,compatibility_date:p.metadata.compatibility_date,modules:[{name:p.main,content_type:'application/javascript+module',content_base64:Buffer.from(p.modules[p.main]).toString('base64')}]};};
 const json=async(method,path,body,form)=>{
  if(method!=='GET')writes.push([method,path]);
  if(method==='POST'&&path===wp){assert.equal(body.name,NAME);assert.deepEqual(body.subdomain,{enabled:false,previews_enabled:false});created=true;return res(worker())}
  if(method==='POST'&&path===vp+'?deploy=false'){assert.deepEqual(body.bindings,[]);seeded=true;if(fault==='seed-unknown')throw Error('unknown');return res({id:v1})}
  if(method==='PUT'&&path===sp){assert(form);const m=JSON.parse(await body.get('metadata').text());assert.deepEqual(m.bindings,[]);assert.equal(await body.get(m.main_module).text(),pack('standard').modules[m.main_module]);deployed=true;if(fault==='put-unknown')throw Error('unknown');return res({id:NAME})}
  assert.equal(method,'GET');
  if(path===wp+page)return list([other,...(created||fault==='exists'?[worker()]:[])]);
  if(path===wp+'/'+id){const w=worker();if(fault==='public')w.subdomain.enabled=true;return res(w)}
  if(path==='/workers/domains?service='+NAME)return res([]);
  if(path===sp+'/schedules')return res({schedules:[]});
  if(path==='/workers/scripts')return res([other,...(seeded?[{id:NAME,routes:fault==='routes-unknown'?null:[]}]:[])]);
  if(path===vp+page)return list([...(seeded?[{id:v1}]:[]),...(deployed?[{id:v2}]:[])]);
  if(path===vp+'/'+v1+'?include=modules'){const v=version('seed');if(fault==='seed-mismatch')v.bindings=[{}];return res(v)}
  if(path===vp+'/'+v2+'?include=modules')return res(version('standard'));
  if(path===sp+'/deployments'+page)return res({deployments:deployed?[{versions:[{version_id:fault==='wrong-version'?v1:v2,percentage:100}]}]:[]});
  if(path===sp+'/settings')return res({bindings:[],compatibility_date:pack('standard').metadata.compatibility_date});
  if(path===sp+'/secrets')return res([]);
  if(path===sp+'/subdomain')return res({enabled:false,previews_enabled:false});
  throw Error('Unexpected '+path);
 };
 let value,error;
 try{value=await probe({json,content:async p=>{assert.equal(p,sp+'/content/v2');const k=pack('standard');return new Response(k.modules[k.main],{headers:{'content-type':'application/javascript'}})},beforeWrite:()=>fault!=='prewrite',report:s=>reports.push(s)})}catch(e){error=e}
 return {value,error,writes,reports};
}
(async()=>{
 const ok=await fixture();if(ok.error)throw ok.error;
 assert.deepEqual(ok.writes,[['POST',wp],['POST',vp+'?deploy=false'],['PUT',sp]]);
 assert(ok.value.closed&&ok.value.seedRetained);assert.equal(ok.value.workerRequestsSent,0);assert.equal(ok.value.d1SqlSent,0);
 for(const [fault,expected] of [['exists',0],['prewrite',0],['public',1],['seed-unknown',2],['routes-unknown',2],['seed-mismatch',2],['put-unknown',3],['wrong-version',3]]){
  const v=await fixture(fault);assert(v.error,fault);assert.equal(v.writes.length,expected,fault);assert(!v.reports.includes('STANDARD_DEPLOYMENT_VERIFIED'),fault);
 }
 for(const label of ['seed','standard']){const p=pack(label);assert.deepEqual(p.metadata.bindings,[]);const m=await import('data:text/javascript;base64,'+Buffer.from(p.modules[p.main]).toString('base64'));assert.equal(m.default.fetch().status,503);assert.throws(()=>m.default.scheduled())}
 // Complete inventory may be established by total_count alone or explicit first/only page.
 assert.deepEqual(complete({result:[],result_info:{total_count:0}}),[]);
 assert.deepEqual(complete({result:[other],result_info:{page:1,count:1,total_pages:1}}),[other]);
 for(const info of [{},{total_count:1},{page:2,total_count:0},{total_count:0,count:1}])assert.throws(()=>complete({result:[],result_info:info}));
 assert.throws(()=>complete({result:[other],result_info:{total_count:1,total_pages:0}}));
 // Prevent drift from the existing environment variable/secret contract.
 const fs=require('node:fs'),path=require('node:path');
 const workflow=name=>fs.readFileSync(path.join(__dirname,'../.github/workflows',name),'utf8');
 const main=workflow('app-native-business-stage.yml'),probeWf=workflow('stage-standard-deploy-probe.yml');
 const entry='ZS_APP_STAGE_ACCOUNT_ID: '+ ' 11 scenario/runtime cases + 7 pagination assertions + environment wiring');
})().catch(e=>{console.error(e);process.exitCode=1});
+'{{ vars.ZS_APP_STAGE_ACCOUNT_ID }}';
 assert(main.includes(entry));assert(probeWf.includes(entry));
 assert(!probeWf.includes('secrets.ZS_APP_STAGE_ACCOUNT_ID'));
 console.log('STANDARD_DEPLOY_PROBE_OFFLINE_PASS: 11 scenario/runtime cases + 7 pagination assertions');
})().catch(e=>{console.error(e);process.exitCode=1});
