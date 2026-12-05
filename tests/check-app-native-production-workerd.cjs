'use strict';
// GEN115: real local workerd startup, not a Node-only import or mock HTTP.
// Only fictitious inputs; no credentials, cloud deployment, SQL or external fetch.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),http=require('node:http'),{gzipSync}=require('node:zlib');
const {once}=require('node:events'),{setTimeout:delay}=require('node:timers/promises');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {prepareInitializationPackage}=require('../scripts/app-native-production-initialization-package.cjs');
const {uploadForm}=require('../scripts/app-native-production-initialization-transport.cjs');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
const line={loginChannelId:input.loginChannelId,messagingChannelId:input.messagingChannelId,loginProviderId:'9000000003',messagingProviderId:'9000000003',loginAppType:'web',callback:spec.origin+'/d1-app/v1/auth/callback',ownerIdSource:'production-login-channel-basic-settings',protectedProviderIds:['2005805063']};
const now=Date.parse('2026-12-03T00:00:00Z'),from=now/1000,seed='s'.repeat(64),lineSecret='l'.repeat(32),ownerLineUserId='U'+'1'.repeat(32),args={input,line,ownerLineUserId,seed,lineSecret,mode:'active',from,until:from+1800,now,read};

async function localRequest(socketPath,pathname,method='GET'){
 return new Promise((resolve,reject)=>{
  const req=http.request({socketPath,path:pathname,method,headers:{host:new URL(spec.origin).host},timeout:5000},res=>{
   let body='';res.setEncoding('utf8');res.on('data',s=>{body+=s;if(body.length>16384)req.destroy(Error('response too large'));});res.on('end',()=>resolve({status:res.statusCode,body}));res.on('error',reject);
  });
  req.on('timeout',()=>req.destroy(Error('local request timeout')));req.on('error',reject);req.end(method==='POST'?'{}':undefined);
 });
}
(async()=>{
 const deps=process.env.ZS_OFFLINE_RUNTIME_DIR;
 assert.ok(deps&&path.isAbsolute(deps));
 const bin=path.join(deps,'node_modules','.bin','workerd');fs.accessSync(bin,fs.constants.X_OK);
 const pack=prepareInitializationPackage(args),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-workerd-'));
 let child,exited,stderr='';
 try{
  const form=uploadForm({...pack,metadata:{...pack.metadata,cache_options:{enabled:false},logpush:false}});
  const body=await new Response(form).formData();
  const meta=JSON.parse(await body.get('metadata').text());
  assert.deepEqual(meta,{...pack.metadata,cache_options:{enabled:false},logpush:false});
  assert.equal([...body.keys()].length,Object.keys(pack.modules).length+1);
  const paths=[meta.main_module,...Object.keys(pack.modules).filter(p=>p!==meta.main_module)];
  const entries=[];
  for(const p of paths){
   const item=body.get(p);assert.equal(item.type,'application/javascript+module');assert.equal(item.name,p);
   const text=await item.text();assert.equal(text,pack.modules[p]);
   const file=path.join(tmp,p);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text);
   entries.push('(name = '+JSON.stringify(p)+', esModule = embed '+JSON.stringify(p)+')');
  }
  const raw=Buffer.concat(paths.map(p=>Buffer.from(pack.modules[p])));
  console.log('GEN115 exact multipart graph modules='+paths.length+' bytes='+raw.length+' gzip='+gzipSync(raw).length);
  const socketPath=path.join(tmp,'runtime.sock');
  // Public workerd schema: first module is entrypoint; override implicit
  // internet service with an empty allow-list. No actual bindings or creds.
  const config='using Workerd = import "/workerd/workerd.capnp";\nconst config :Workerd.Config = (services = [(name = "main", worker = (modules = ['+entries.join(',')+'], compatibilityDate = '+JSON.stringify(meta.compatibility_date)+', globalOutbound = "internet")), (name = "internet", network = (allow = []))], sockets = [(name = "http", address = '+JSON.stringify('unix:'+socketPath)+', http = (), service = "main")]);\n';
  const conf=path.join(tmp,'runtime.capnp');fs.writeFileSync(conf,config);
  child=spawn(bin,['serve',conf,'config'],{cwd:tmp,env:{PATH:process.env.PATH,HOME:tmp,LANG:'C.UTF-8'},stdio:['ignore','ignore','pipe']});
  child.stderr.setEncoding('utf8');child.stderr.on('data',s=>{stderr=(stderr+s).slice(-16000)});
  exited=once(child,'exit');exited.catch(()=>{});
  const started=Date.now();
  while(!fs.existsSync(socketPath)){
   if(child.exitCode!==null||child.signalCode!==null||Date.now()-started>15000)throw Error('workerd startup did not establish local socket');
   await delay(50);
  }
  const res=await localRequest(socketPath,'/d1-app/');
  assert.equal(res.status,503);assert.equal(JSON.parse(res.body).error,'production_not_approved');
  const write=await localRequest(socketPath,'/d1-app/v1/setup/admin','POST');
  assert.equal(write.status,503);assert.equal(JSON.parse(write.body).error,'production_not_approved');
  console.log('GEN115 exact multipart direct workerd startup + closed-route safety PASS');
 }catch(e){if(stderr)console.error('GEN115 fictional offline workerd stderr: '+stderr);throw e}
 finally{
  if(child&&child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await Promise.race([exited.catch(()=>{}),delay(1000)]);if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await exited.catch(()=>{});}}
  fs.rmSync(tmp,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1});
