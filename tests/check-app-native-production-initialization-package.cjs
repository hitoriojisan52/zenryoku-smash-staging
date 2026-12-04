'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {packageSources,prepareInitializationPackage,closedPackage,verifyQuota,nextDeploymentAction,assertInitializationWindow,buildVersionWitness,verifyVersionWitness,buildActivationWitness,verifyActivationWitness,deploymentCommitment,classifyInitializationRecovery}=require('../scripts/app-native-production-initialization-package.cjs');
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

 const recoveredId='dddddddd-dddd-dddd-dddd-dddddddddddd';
 const recoveredPack=prepareInitializationPackage({...args,from:from+1801,until:from+3601,now:now+1801000});
 const v2args={...vwArgs,pack:recoveredPack,versionId:recoveredId,runId:124,predecessorVersionHash:witness.versionHash};
 const v2=buildVersionWitness(v2args);
 eq(v2.kind,'zs-prod-recovered-version-witness-v2');eq(v2.predecessorVersionHash,witness.versionHash);eq(verifyVersionWitness(v2,v2args),true);
 reject(()=>verifyVersionWitness({...v2,predecessorVersionHash:'e'.repeat(64)},v2args));
 reject(()=>buildVersionWitness({...v2args,predecessorVersionHash:v2.versionHash}));
 const transport=require('../scripts/app-native-production-initialization-transport.cjs');
 const first={id:vwArgs.versionId,number:1,urls:[]},second={id:recoveredId,number:2,urls:[]},inventory={success:true,result:[first,second],result_info:{page:1,count:2,total_count:2,total_pages:1,per_page:100}};
 eq(transport.resolveInitialVersion(inventory,v2),recoveredId);
 eq(transport.resolveInitialVersion({...inventory,result:[second,first]},v2),recoveredId);
 reject(()=>transport.resolveInitialVersion(inventory,witness));
 for(const bad of [{...inventory,result:[first]},{...inventory,result:[first,second,{...second,id:'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'}]},{...inventory,result:[{...first,number:2},second]},{...inventory,result:[{...first,urls:['https://unexpected.invalid']},second]},{...inventory,result_info:{page:1,count:2}},{...inventory,result_info:{...inventory.result_info,total_pages:2}}])reject(()=>transport.resolveInitialVersion(bad,v2));
 reject(()=>transport.resolveInitialVersion(inventory,{...v2,predecessorVersionHash:'a'.repeat(64)}));
 const awArgs={versionWitness:witness,deploymentHash:deploymentCommitment('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'),seed,runId:124};
 const aw=buildActivationWitness(awArgs);
 eq(verifyActivationWitness(aw,awArgs),true);
 reject(()=>buildActivationWitness({...awArgs,runId:123}));
 reject(()=>verifyActivationWitness(aw,{...awArgs,deploymentHash:'f'.repeat(64)}));
 reject(()=>verifyActivationWitness({...aw,commitment:'a'.repeat(64)},awArgs));

 // GEN57: pure, offline package and commitment checks using existing fictional
 // fixtures only. No execution guard, external service or production evidence.
 const thirdId='ffffffff-ffff-ffff-ffff-ffffffffffff';
 const thirdPack=prepareInitializationPackage({...args,from:from+3602,until:from+5402,now:now+3602000});
 const thirdArgs={...vwArgs,pack:thirdPack,versionId:thirdId,runId:125,predecessorVersionHash:v2.versionHash,deletedVersionHash:witness.versionHash};
 const third=buildVersionWitness(thirdArgs);
 eq(third.kind,'zs-prod-retained-recovery-version-witness-v1');
 eq(third.deletedVersionHash,witness.versionHash);
 eq(third.predecessorVersionHash,v2.versionHash);
 eq(third.window,thirdPack.window);
 eq(verifyVersionWitness(third,thirdArgs),true);
 ok(!JSON.stringify(third).includes(seed)&&!JSON.stringify(third).includes(thirdId));
 for(const altered of [{deletedVersionHash:'e'.repeat(64)},{predecessorVersionHash:'e'.repeat(64)},{commitment:'a'.repeat(64)},{runId:126},{window:{...third.window,until:third.window.until+1}}])reject(()=>verifyVersionWitness({...third,...altered},thirdArgs));
 for(const altered of [{deletedVersionHash:third.versionHash},{deletedVersionHash:v2.versionHash},{predecessorVersionHash:undefined},{deletedVersionHash:'invalid'}])reject(()=>buildVersionWitness({...thirdArgs,...altered}));
 const thirdActivationArgs={versionWitness:third,deploymentHash:awArgs.deploymentHash,seed,runId:third.runId};
 const thirdActivation=buildActivationWitness(thirdActivationArgs);
 eq(thirdActivation.kind,'zs-prod-closed-activation-witness-v2');
 eq(thirdActivation.runId,third.runId);
 eq(verifyActivationWitness(thirdActivation,thirdActivationArgs),true);
 reject(()=>buildActivationWitness({...thirdActivationArgs,runId:126}));
 reject(()=>buildActivationWitness({...thirdActivationArgs,runId:124}));
 reject(()=>verifyActivationWitness({...thirdActivation,kind:'zs-prod-closed-activation-witness-v1'},thirdActivationArgs));
 reject(()=>verifyActivationWitness({...thirdActivation,deploymentHash:'a'.repeat(64)},thirdActivationArgs));
 for(const [stage,elapsed] of [['activate',600],['publish',900]]){
  eq(assertInitializationWindow(thirdPack,(third.window.from+elapsed)*1000,stage),true);
  reject(()=>assertInitializationWindow(thirdPack,(third.window.from+elapsed+1)*1000,stage));
 }
 const recovery={targetVerified:true,publicEnabled:false,previewEnabled:false,otherRoutesEmpty:true,cronEmpty:true,versionState:'exact',deploymentState:'none',resultUnknown:false,window:pack.window,now};
 const recoveryState=(changes,state)=>{const r=classifyInitializationRecovery({...recovery,...changes});eq(r.state,state);eq(r.mutationAllowed,false);eq(r.publicationAllowed,false)};
 recoveryState({},'closed-version-awaits-deployment-permit');
 recoveryState({deploymentState:'exact'},'closed-deployment-awaits-publication-permit');
 recoveryState({publicEnabled:true,resultUnknown:true},'close-route-before-any-other-operation');
 recoveryState({previewEnabled:true},'close-route-before-any-other-operation');
 recoveryState({targetVerified:false},'target-unverified');
 recoveryState({resultUnknown:true},'read-only-reconciliation-required');
 recoveryState({versionState:'unknown'},'read-only-reconciliation-required');
 recoveryState({otherRoutesEmpty:false},'route-inventory-unverified');
 recoveryState({versionState:'empty'},'never-created');
 recoveryState({now:now+601000},'expired-or-insufficient-window-recovery-approval-required');
 recoveryState({deploymentState:'exact',now:now+901000},'expired-or-insufficient-window-recovery-approval-required');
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
