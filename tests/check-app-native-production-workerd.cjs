'use strict';
// GEN114: real local workerd startup, not a Node-only import or mock HTTP.
// Only fictitious inputs; no credentials, cloud deployment, SQL or external fetch.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createRequire}=require('node:module'),{gzipSync}=require('node:zlib');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {prepareInitializationPackage}=require('../scripts/app-native-production-initialization-package.cjs');
const {uploadForm}=require('../scripts/app-native-production-initialization-transport.cjs');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
const line={loginChannelId:input.loginChannelId,messagingChannelId:input.messagingChannelId,loginProviderId:'9000000003',messagingProviderId:'9000000003',loginAppType:'web',callback:spec.origin+'/d1-app/v1/auth/callback',ownerIdSource:'production-login-channel-basic-settings',protectedProviderIds:['2005805063']};
const now=Date.parse('2026-12-03T00:00:00Z'),from=now/1000,seed='s'.repeat(64),lineSecret='l'.repeat(32),ownerLineUserId='U'+'1'.repeat(32),args={input,line,ownerLineUserId,seed,lineSecret,mode:'active',from,until:from+1800,now,read};

(async()=>{
 const deps=process.env.ZS_OFFLINE_RUNTIME_DIR;
 assert.ok(deps&&path.isAbsolute(deps));
 const req=createRequire(path.join(deps,'package.json'));
 const {Miniflare}=req('miniflare');
 const pack=prepareInitializationPackage(args),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-workerd-'));
 let mf;
 try{
  const form=uploadForm({...pack,metadata:{...pack.metadata,cache_options:{enabled:false},logpush:false}});
  // Serialize the actual multipart and reconstruct from its part names.
  // No simplifying or rewriting source before executing the exact graph.
  const wire=new Response(form),body=await wire.formData();
  const meta=JSON.parse(await body.get('metadata').text());
  assert.deepEqual(meta,{...pack.metadata,cache_options:{enabled:false},logpush:false});
  assert.equal([...body.keys()].length,Object.keys(pack.modules).length+1);
  const paths=[meta.main_module,...Object.keys(pack.modules).filter(p=>p!==meta.main_module)];
  const modules=[];
  for(const p of paths){
   const item=body.get(p);assert.equal(item.type,'application/javascript+module');
   const text=await item.text();assert.equal(text,pack.modules[p]);
   const file=path.join(tmp,p);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text);
   modules.push({type:'ESModule',path:file,contents:text});
  }
  const raw=Buffer.concat(paths.map(p=>Buffer.from(pack.modules[p])));
  console.log('GEN114 exact multipart graph modules='+modules.length+' bytes='+raw.length+' gzip='+gzipSync(raw).length);
  let outboundCalls=0;
  // Use exact module names and compatibility date. No actual remote bindings;
  // fictitious data / disabled runtime gate deliberately return 503.
  mf=new Miniflare({workers:[{name:'zs-offline-init',modules,modulesRoot:tmp,compatibilityDate:meta.compatibility_date,outboundService:()=>{outboundCalls++;return new Response('offline outbound denied',{status:503});}}],cf:false,host:'127.0.0.1',port:0});
  await mf.ready;
  const res=await mf.dispatchFetch(spec.origin+'/d1-app/');
  assert.equal(res.status,503);
  assert.equal((await res.json()).error,'production_not_approved');
  const write=await mf.dispatchFetch(spec.origin+'/d1-app/v1/setup/admin',{method:'POST',body:'{}'});
  assert.equal(write.status,503);
  assert.equal(outboundCalls,0);
  console.log('GEN114 exact multipart local workerd startup + closed-route safety PASS');
 }finally{if(mf)await mf.dispose();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
