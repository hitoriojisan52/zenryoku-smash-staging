'use strict';
const assert=require('node:assert/strict');
const {classify,diagnose}=require('../scripts/stage-standard-version-read-gen94.cjs');
const {pack,NAME}=require('../scripts/stage-standard-deploy-probe.cjs');
const {SEED}=require('../scripts/stage-standard-retained-gen93.cjs');
const p=pack('seed'),id='a'.repeat(32),source=p.modules[p.main];
const seed=()=>({id:SEED,urls:[],bindings:[],main_module:p.main,compatibility_date:p.metadata.compatibility_date,number:1,created_on:'2026-12-05T01:51:04Z',cache_options:{enabled:false},modules:[{name:p.main,content_type:'application/javascript+module',content_base64:Buffer.from(source).toString('base64')}]});
const v=seed();assert(classify(v).strict);assert.equal(classify(v).module_decoded_bytes,'match');
for(const k of ['id','urls','bindings','main_module','compatibility_date','modules']){
 const a=seed();delete a[k];assert.equal(classify(a)[k],'absent');assert(!classify(a).strict);
}
for(const k of ['urls','bindings','modules']){const a=seed();a[k]=null;assert.equal(classify(a)[k],'null');assert(!classify(a).strict)}
for(const k of ['name','content_type','content_base64']){const a=seed();a.modules[0][k]='private-canary';const r=classify(a);assert(!r.strict);assert(!JSON.stringify(r).includes('private-canary'));assert.equal(r['module_'+k],'mismatch')}
const alt=seed();alt.modules[0].content=source;delete alt.modules[0].content_base64;
assert.equal(classify(alt).module_content_text,'match');assert.equal(classify(alt).module_content_base64,'absent');assert(!classify(alt).strict);
const W='/workers/workers',S='/workers/scripts/'+NAME,V=W+'/'+id+'/versions',P='?page=1&per_page=100';
const res=result=>({success:true,result}),list=a=>({...res(a),result_info:{total_count:a.length}});
const worker={id,name:NAME,subdomain:{enabled:false,previews_enabled:false},observability:{enabled:false},logpush:false,deployed_on:null};
(async()=>{
 const reads=[],out=[];
 const read=async(path,label)=>{reads.push(label);
  if(path===W+P)return list([worker]);
  if(path===W+'/'+id)return res(worker);
  if(path===V+P)return list([{id:SEED}]);
  if(path===V+'/'+SEED+'?include=modules')return res(alt);
  if(path===S+'/deployments'+P)return res({deployments:[]});
  if(path===S+'/secrets')return res([]);
  throw Error('unexpected');
 };
 const r=await diagnose({read,report:(k,v)=>out.push([k,v])});
 assert(!r.strict);assert.equal(reads.length,6);
 assert.deepEqual(out.map(a=>a[0]),['TARGET_VERIFIED','VERSION_FIELDS','DEPLOYMENTS','SECRETS']);
 assert(!JSON.stringify(out).includes(source));
 await assert.rejects(diagnose({read:async()=>list([])}),/FIXTURE_MISSING/);
 const fs=require('node:fs'),path=require('node:path');
 const code=fs.readFileSync(path.join(__dirname,'../scripts/stage-standard-version-read-gen94.cjs'),'utf8');
 assert(!/method:\s*['"](?:POST|PUT|PATCH|DELETE)['"]/.test(code));
 console.log('STANDARD_VERSION_DIAG_OFFLINE_PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
