'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {packageSources,prepareInitializationPackage,closedPackage,verifyQuota,nextDeploymentAction,assertInitializationWindow,buildVersionWitness,verifyVersionWitness}=require('../scripts/app-native-production-initialization-package.cjs');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
const line={loginChannelId:input.loginChannelId,messagingChannelId:input.messagingChannelId,loginProviderId:'9000000003',messagingProviderId:'9000000003',loginAppType:'web',callback:spec.origin+'/d1-app/v1/auth/callback',ownerIdSource:'production-login-channel-basic-settings',protectedProviderIds:['2005805063']};
const now=Date.parse('2026-12-03T00:00:00Z'),from=now/1000,seed='s'.repeat(64),lineSecret='l'.repeat(32),ownerLineUserId='U'+'1'.repeat(32),args={input,line,ownerLineUserId,seed,lineSecret,mode:'active',from,until:from+1800,now,read};
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},ok=a=>{assert.ok(a);n++},reject=f=>{assert.throws(f);n++};
 const pack=prepareInitializationPackage(args),p=packageSources(input,read);
 eq(pack.digest,p.digest);ok(Object.keys(pack.modules).length>10);
 ok(!JSON.stringify(pack.modules).includes(seed)&&!JSON.stringify(pack.modules).includes(ownerLineUserId)&&!JSON.stringify(pack.modules).includes(lineSecret));
 const bindings=Object.fromEntries(pack.metadata.bindings.map(v=>[v.name,v]));
 eq(bindings.APP_NATIVE_BFF_DB.id,input.databaseId);
 eq(bindings.APP_NATIVE_BUSINESS_ENABLED.text,'false');
 eq(bindings.ZS_APP_PROD_INIT_RATE,{name:'ZS_APP_PROD_INIT_RATE',type:'ratelimit',namespace_id:'51701',simple:{limit:20,period:60}});
 ok(!Object.keys(bindings).some(k=>/ZS_APP_STAGE|MESSAGING|RECEIPT|LIFF|NOTIFICATION|TOURNAMENT/.test(k)));
 ok(bindings.APP_NATIVE_AUTH_KEY_HEX.text!==bindings.APP_NATIVE_AUDIT_HMAC_KEY.text&&bindings.PHASE39_BOOTSTRAP_KEY.text!==bindings.APP_NATIVE_AUTH_KEY_HEX.text);
 eq(bindings.PHASE39_BOOTSTRAP_SUB_SHA256.type,'secret_text');eq(pack.closed.metadata.bindings,[]);
 for(const change of [{mode:'normal'},{until:from+1801},{from:from-1},{seed:'short'},{ownerLineUserId:'invalid'}])reject(()=>prepareInitializationPackage({...args,...change}));
 reject(()=>packageSources(input,p=>p.endsWith('/auth-bff.mjs')?read(p)+"\nimport './unavailable.generated.mjs';":read(p)));
 reject(()=>packageSources(input,p=>p.endsWith('/auth-bff.mjs')?read(p)+"\nimport 'external-package';":read(p)));
 const q={withinReserve:true,day:'2026-12-03',observedAt:new Date(now).toISOString(),rowsRead:0,rowsWritten:0};
 ok(verifyQuota(q,now));for(const change of [{withinReserve:false},{rowsRead:3450000},{rowsWritten:68000},{observedAt:new Date(now-300001).toISOString()},{day:'2026-12-02'},{rowsRead:undefined}])reject(()=>verifyQuota({...q,...change},now));
 const observed={revision:input.revision,targetVerified:true,exclusive:true,previewEnabled:false,routesEmpty:true,cronEmpty:true,freePlan:true,publicEnabled:false,codeState:'empty',schemaVerified:true,ownerVerified:true,lineTargetVerified:true,receiptVerified:true};
 const a={mode:'deploy',revision:input.revision,observed,approval:'production-initialization-deploy',quota:q,now};
 eq(nextDeploymentAction(a),'upload-initialization-closed-route');
 for(const change of [{publicEnabled:true},{previewEnabled:true},{codeState:'initialization'},{schemaVerified:false},{exclusive:false},{freePlan:false},{receiptVerified:false},{cronEmpty:false}])reject(()=>nextDeploymentAction({...a,observed:{...observed,...change}}));
 reject(()=>nextDeploymentAction({...a,approval:'other'}));
 eq(nextDeploymentAction({...a,mode:'inspect',approval:null,quota:null}),'inspect-only');
 const close={...a,mode:'close',approval:'production-initialization-close',quota:null};
 eq(nextDeploymentAction({...close,observed:{...observed,codeState:'initialization',publicEnabled:true}}),'disable-public-route');
 eq(nextDeploymentAction({...close,observed:{...observed,codeState:'initialization'}}),'upload-closed-only');
 eq(nextDeploymentAction({...close,observed:{...observed,codeState:'closed'}}),'verify-closed');
 reject(()=>nextDeploymentAction({...close,observed:{...observed,codeState:'unknown'}}));
 // Time-budget checks do not change the runtime's approved 30 minute limit.
 const vwArgs={pack,revision:input.revision,targetHash:'f'.repeat(64),versionId:'cccccccc-cccc-cccc-cccc-cccccccccccc',seed,runId:123};
 const witness=buildVersionWitness(vwArgs);
 eq(witness.window,{from,until:from+1800});eq(witness.commitment.length,64);
 ok(!JSON.stringify(witness).includes(seed)&&!JSON.stringify(witness).includes(lineSecret)&&!JSON.stringify(witness).includes(ownerLineUserId)&&!JSON.stringify(witness).includes(vwArgs.versionId));
 eq(verifyVersionWitness(witness,vwArgs),true);
 for(const change of [{runId:124},{revision:'b'.repeat(40)},{versionId:'dddddddd-dddd-dddd-dddd-dddddddddddd'},{targetHash:'e'.repeat(64)},{seed:'t'.repeat(64)},{pack:{...pack,metadata:{...pack.metadata,bindings:pack.metadata.bindings.map(b=>b.name==='APP_NATIVE_LINE_CHANNEL_SECRET'?{...b,text:'z'.repeat(32)}:b)}}}])reject(()=>verifyVersionWitness(witness,{...vwArgs,...change}));
 reject(()=>verifyVersionWitness({...witness,window:{...witness.window,extra:true}},vwArgs));
 for(const [stage,elapsed] of [['create',300],['activate',600],['publish',900]]){
  eq(assertInitializationWindow(pack,now+elapsed*1000,stage),true);
  reject(()=>assertInitializationWindow(pack,now+(elapsed+1)*1000,stage));
 }
 for(const time of [now-1000,now+1800000,NaN])reject(()=>assertInitializationWindow(pack,time,'activate'));
 reject(()=>assertInitializationWindow({...pack,window:{from,until:from+1801}},now,'create'));
 reject(()=>assertInitializationWindow({...pack,metadata:{...pack.metadata,bindings:pack.metadata.bindings.filter(b=>b.name!=='ZS_APP_PROD_INIT_UNTIL')}},now,'activate'));
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'prod-init-package-'));
 try{
  for(const [p,s] of Object.entries(pack.modules)){const f=path.join(tmp,p);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,s)}
  const mod=await import(pathToFileURL(path.join(tmp,pack.main)).href);
  eq((await mod.default.fetch(new Request(spec.origin+'/d1-app/'),{})).status,503);
  await assert.rejects(async()=>mod.default.scheduled());n++;
  const closed=closedPackage(),f=path.join(tmp,closed.main);fs.writeFileSync(f,closed.modules[closed.main]);const m=await import(pathToFileURL(f).href);
  for(const url of ['/d1-app/','/d1-app/v1/setup/admin','/d1-app/v1/line/webhook'])eq((await m.default.fetch(new Request(spec.origin+url),{})).status,503);
  await assert.rejects(async()=>m.default.scheduled());n++;
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
 console.log('Production initialization package and closed rollback: '+n+' checks PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
