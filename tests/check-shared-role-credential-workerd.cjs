'use strict';
// Run only the credential component inside the pinned local Workerd.
// The worker is reachable exclusively through a temporary Unix socket,
// has no credentials, no data source and no outbound network.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{spawn}=require('node:child_process'),{once}=require('node:events'),{setTimeout:delay}=require('node:timers/promises');
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-shared-credential-')),socket=path.join(tmp,'runtime.sock'),conf=path.join(tmp,'runtime.capnp');
function request(){return new Promise((resolve,reject)=>{const req=http.request({socketPath:socket,path:'/fictional-credential-test',method:'GET',timeout:10000},res=>{let body='';res.setEncoding('utf8');res.on('data',s=>{body+=s;if(body.length>4096)req.destroy(Error('response too large'))});res.on('end',()=>resolve({status:res.statusCode,body}));res.on('error',reject)});req.on('timeout',()=>req.destroy(Error('local timeout')));req.on('error',reject);req.end()})}
(async()=>{
 let child,exited,stderr='';
 try{
  fs.copyFileSync(path.join(root,'d1-staging/app-native/shared-role-credential-candidate.mjs'),path.join(tmp,'credential.mjs'));
  fs.writeFileSync(path.join(tmp,'entry.mjs'),"import {createCredential,verifyCredential} from './credential.mjs'; export default { async fetch(req){if(new URL(req.url).pathname!=='/fictional-credential-test')return new Response(null,{status:404}); const input={kind:'pin',secret:'01020304',scope:'fictional-stage',version:1,pepper:'ab'.repeat(32)};try{const r=await createCredential(input); const ok=await verifyCredential({...input,record:r});const wrong=await verifyCredential({...input,record:r,secret:'01020305'});return Response.json({supported:ok&&!wrong,verified:ok,rejected:!wrong});}catch(e){if(e.message==='SHARED_CREDENTIAL_KDF_UNAVAILABLE')return Response.json({supported:false,reason:'KDF_UNAVAILABLE'});return new Response(null,{status:500})}}};");
  fs.writeFileSync(conf,'using Workerd = import "/workerd/workerd.capnp";\nconst config :Workerd.Config = (services = [(name = "main", worker = (modules = [(name = "entry.mjs", esModule = embed "entry.mjs"), (name = "credential.mjs", esModule = embed "credential.mjs")], compatibilityDate = "2026-11-24", globalOutbound = "internet")), (name = "internet", network = (allow = []))], sockets = [(name = "http", address = '+JSON.stringify('unix:'+socket)+', http = (), service = "main")]);\n');
  const deps=process.env.ZS_OFFLINE_RUNTIME_DIR;assert.ok(deps&&path.isAbsolute(deps));
  child=spawn(path.join(deps,'node_modules','.bin','workerd'),['serve',conf,'config'],{cwd:tmp,env:{PATH:process.env.PATH,HOME:tmp,LANG:'C.UTF-8'},stdio:['ignore','ignore','pipe']});
  child.stderr.setEncoding('utf8');child.stderr.on('data',s=>{stderr=(stderr+s).slice(-6000)});exited=once(child,'exit');exited.catch(()=>{});
  const started=Date.now();while(!fs.existsSync(socket)){if(child.exitCode!==null||child.signalCode!==null||Date.now()-started>15000)throw Error('workerd startup failed');await delay(50)}
  const t=Date.now(),r=await request();assert.equal(r.status,200);const outcome=JSON.parse(r.body);
  if(outcome.supported===true)assert.deepEqual(outcome,{supported:true,verified:true,rejected:true});else assert.deepEqual(outcome,{supported:false,reason:'KDF_UNAVAILABLE'});
  // A successful diagnostic is NOT a successful deployment gate.
  console.log('GEN142 LOCAL_WORKERD_CREDENTIAL_DIAGNOSTIC '+JSON.stringify({...outcome,wallMs:Date.now()-t,cloudflareFreeBudgetVerified:false,activationAllowed:false}));
 }catch(e){if(stderr)console.error(stderr);throw e;}
 finally{if(child&&child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await Promise.race([exited.catch(()=>{}),delay(1000)]);if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await exited.catch(()=>{})}}fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
