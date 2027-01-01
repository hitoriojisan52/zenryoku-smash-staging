'use strict';
// Entirely fictional provider metadata and no network.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {spec}=require('../scripts/app-native-production-target.cjs'),pkg=require('../scripts/app-native-production-normal-package.cjs'),gate=require('../scripts/app-native-production-normal-deployment.cjs');
const menu=require('../scripts/app-native-production-menu-v4-release-policy.cjs'),ledger=require('../scripts/q29-production-ledger-catalog.cjs').catalogPlan(),locks=require('../scripts/app-native-production-participation-lock-schema.cjs').participationLockPlan(),parking=require('../scripts/app-native-production-parking-schema.cjs').parkingSchemaPlan();
const {targetCommitment}=require('../scripts/app-native-production-initialization-execution.cjs');
const hash=v=>crypto.createHash('sha256').update(v).digest('hex'),canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x,vId=n=>n.toString(16).padStart(8,'0')+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const vi=ns=>({success:true,result:ns.map(number=>({id:vId(number),number,urls:[]})),result_info:{page:1,count:ns.length,total_count:ns.length,total_pages:1}}),di=(n,at)=>({id:vId(1000+n),strategy:'percentage',versions:[{version_id:vId(n),percentage:100}],created_on:new Date(at).toISOString()}),deps=d=>({success:true,result:{deployments:d}});
const sourceRevision='a'.repeat(40),revision='b'.repeat(40),workerId='1'.repeat(32),now=Date.parse('2027-01-01T00:00:00.000Z'),activationAt='2026-12-17T15:00:00.000Z',practiceRewardsFrom='2026-12-27T11:00:00.000Z';
const input={revision,accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
const priorInput={...input,revision:sourceRevision},bot='U'+'1'.repeat(32),bots={messagingBotId:bot,linkedBotId:bot},sort=rows=>rows.sort((a,b)=>a.name.localeCompare(b.name)),plain=o=>Object.entries(o).map(([name,text])=>({name,type:'plain_text',text}));
const baseFlags={...Object.fromEntries(pkg.publicBindingPlan(priorInput,{lastAccessSchemaVerified:true}).bindings.filter(b=>b.type==='plain_text').map(b=>[b.name,b.text])),
 ...pkg.initialReleaseConnectionPlan(priorInput,bots).desiredPlain,...pkg.offlineEntryReleaseConnectionPlan(priorInput,bots).entryFlags,...require('../scripts/app-native-production-1121.cjs').proposedBindings(activationAt),
 ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED:'true',ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:'true',APP_NATIVE_PRACTICE_REWARDS_FROM:practiceRewardsFrom};
const bindings=sort([...plain(baseFlags),...pkg.publicBindingPlan(priorInput,{lastAccessSchemaVerified:true}).bindings.filter(b=>b.type!=='plain_text'),...gate.priorSecrets.concat(['APP_NATIVE_RECEIPT_GAS_KEY','APP_NATIVE_MESSAGING_SECRET']).map(name=>({name,type:'secret_text'}))]);
const assets=Object.fromEntries(Array.from({length:100},(_,i)=>['receipt-pdf-6.5.438/web/cmaps/fixture-'+i+'.bcmap',{type:'application/octet-stream',base64:Buffer.from('fixture-'+i).toString('base64')}]));
const code='// '+menu.activeMarker+' '+menu.a48ActiveMarker+' Q29_PRODUCTION_LEDGER_BRIDGE_V1 x-zs-q29-ledger-mode x-zs-q29-source-revision\nexport default {};';
const main=pkg.entry1121ModuleName, pdf=pkg.pdfPlan(assets),oldDigest=hash(code),tag=(digest,b)=>'zs-entry-offline-'+hash(digest+'\n'+pdf.digest+'\n'+hash(JSON.stringify(canonical(b)))).slice(0,40),oldTag=tag(oldDigest,bindings);
const vers=(n,at,text,b,annotation,extra={})=>({id:vId(n),number:n,urls:[],created_on:new Date(at).toISOString(),main_module:main,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:{'workers/tag':annotation},modules:[{name:main,content_type:'application/javascript+module',content_base64:Buffer.from(text).toString('base64')}],assets:{config:pkg.pdfConfig},resources:{bindings:b},...extra});
const old=vers(32,now-1000,code,bindings,oldTag),ns=Array.from({length:31},(_,i)=>32-i),hist=ns.slice(0,-1).map((n,i)=>di(n,now-10000-i*1000));
const schema={success:true,result:[{success:true,results:ledger.after,meta:{rows_read:337,rows_written:0}}],ledgerState:{success:true,result:[{success:true,results:[{revision:2,certified_revision:2,write_open:0}],meta:{rows_read:1,rows_written:0}}]}};
const before={accountId:input.accountId,database:{uuid:input.databaseId,name:spec.database+'-apac'},worker:{id:workerId,name:spec.worker,deployed_on:new Date(now-10000).toISOString(),subdomain:{enabled:true,previews_enabled:false},observability:{enabled:false},logpush:false},subdomain:{enabled:true,previews_enabled:false},domains:[],zones:[],pages:[],scripts:[{id:spec.worker}],schedules:['0-9 3 * * *','0 15 * * *','*/5 * * * *'].map(cron=>({cron})),schema,activeVersion:old,version:old,bindings,settings:{bindings},secrets:bindings.filter(b=>b.type==='secret_text'),versions:vi(ns),deployments:deps(hist),now,doNamespaces:[]};
const pins={entryReleaseTransition:'retain',sourceRevision,priorTagPrefix:'zs-entry-offline-',activeNumber:32,targetHash:targetCommitment({accountId:input.accountId,workerId,databaseId:input.databaseId}),activeVersionHash:hash('zs-prod-version-v1\n'+old.id),activeDeploymentHash:hash('zs-prod-deployment-v1\n'+hist[0].id),packageDigest:oldDigest,assetDigest:pdf.digest,versionCount:31,deploymentCount:30,nrRefreshTransition:'retain',participationLockSchemaDigest:locks.afterDigest,parkingSchemaDigest:parking.afterDigest,miniappLinkTransition:'retain-a48',practiceRewardsTransition:'retain',practiceRewardsFrom};
const candidateCode=code+'\n// EntryTransferCompute entry-transfer-apac-ne-v1 apac-ne',candidateMain='d1-staging/app-native/production-t01.offline-candidate.mjs',pack={main:candidateMain,modules:{[candidateMain]:candidateCode},bytes:Buffer.byteLength(candidateCode),digest:hash(candidateCode),pdf,activationAt,miniappLinkTransition:'retain-a48',releaseAllowed:false,deploymentAllowed:false};
const namespace='2'.repeat(32),inventory=[{id:namespace,script:spec.worker,class:'EntryTransferCompute',use_sqlite:true}];

const r=require('../scripts/production-t01-recovery.cjs'),d=require('../scripts/production-t01-do-transition.cjs'),scope={priorRevision:sourceRevision,applicationRevision:revision,sourceExecutionRevision:'f'.repeat(40),priorVersionHash:pins.activeVersionHash,priorDeploymentHash:pins.activeDeploymentHash,priorPackageDigest:oldDigest,assetDigest:pdf.digest,activationAt,practiceRewardsTransition:'retain',practiceRewardsFrom};
(async()=>{
 const reg=await gate.prepareOfflineT01Upload({input,workerId,before,pack,pins,activationAt,mode:'register'}),regCode=await reg.form.get(main).text(),regMeta=JSON.parse(await reg.form.get('metadata').text()),regV=vers(33,now+1000,regCode,bindings,reg.tag,{migrations:regMeta.migrations}),regD=di(33,now+2000),regLive={...regV,migration_tag:d.TAG};
 const newPins={...pins,activeNumber:33,activeVersionHash:hash('zs-prod-version-v1\n'+regV.id),activeDeploymentHash:hash('zs-prod-deployment-v1\n'+regD.id),packageDigest:reg.packageDigest,versionCount:32,deploymentCount:31,t01Namespace:namespace};
 const registered={...before,version:regLive,activeVersion:regLive,versions:vi([33,...ns]),deployments:deps([regD,...hist]),now:now+3000,doNamespaces:inventory};
 const act=await gate.prepareOfflineT01Upload({input,workerId,before:registered,pack,pins:newPins,activationAt,mode:'activate'}),actMeta=JSON.parse(await act.form.get('metadata').text());
 const b34=actMeta.bindings.map(b=>b.type==='inherit'?{name:b.name,type:'secret_text'}:b.type==='durable_object_namespace'?{...b}:b),newV=vers(34,now+4000,candidateCode,b34,act.tag),newLive={...newV,migration_tag:d.TAG},newD=di(34,now+5000);
 const log=(name,x)=>'PRODUCTION_NORMAL_EXECUTION_PHASE '+name+' '+JSON.stringify(x),pkgLog=log('PUBLIC_PACKAGE_VERIFIED',{revision,packageDigest:pack.digest,assetDigest:pdf.digest,bytes:pack.bytes}),marker=log('T01_UPGRADE_SCOPE',{executionRevision:scope.sourceExecutionRevision,applicationRevision:revision,sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,assetDigest:scope.assetDigest});
 const i1={sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,packageDigest:reg.packageDigest,assetDigest:pdf.digest,intentAt:now,activationAt,practiceRewardsTransition:'retain',practiceRewardsFrom},i2={...i1,sourceVersionHash:newPins.activeVersionHash,sourceDeploymentHash:newPins.activeDeploymentHash,packageDigest:act.packageDigest,intentAt:now+3000};
 const logs=[marker,pkgLog,log('PUBLIC_UPLOAD_INTENT',i1),log('PUBLIC_UPLOAD_ACK_NOT_FINAL',{digest:newPins.activeVersionHash}),log('PUBLIC_DEPLOY_INTENT',{...i1,intentAt:now+1000}),log('PUBLIC_DEPLOY_ACK_NOT_FINAL',{digest:newPins.activeDeploymentHash}),pkgLog,log('PUBLIC_UPLOAD_INTENT',i2),log('PUBLIC_UPLOAD_ACK_NOT_FINAL',{digest:hash('zs-prod-version-v1\n'+newV.id)}),log('PUBLIC_DEPLOY_INTENT',{...i2,intentAt:now+4000}),log('PUBLIC_DEPLOY_ACK_NOT_FINAL',{digest:hash('zs-prod-deployment-v1\n'+newD.id)})];
 // Exact source-run log format, including GitHub redaction of only braces.
 const actualPackage=log('PUBLIC_PACKAGE_VERIFIED',{revision,packageDigest:pack.digest,assetDigest:pdf.digest,bytes:pack.bytes});
 const actualIntent=log('PUBLIC_UPLOAD_INTENT',{sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,packageDigest:reg.packageDigest,assetDigest:pdf.digest,intentAt:now,activationAt,practiceRewardsTransition:'retain',practiceRewardsFrom});
 const mask=l=>l.slice(0,l.indexOf('{'))+'***'+l.slice(l.indexOf('{')+1,-1)+'***';
 assert.deepEqual(r.parse([marker,actualPackage,actualIntent].map(mask).join('\n'),scope),r.parse([marker,actualPackage,actualIntent].join('\n'),scope));
 for(const bad of [
  actualIntent.replace(reg.packageDigest,'***'),actualIntent.replace('"intentAt":','"unexpected":'),actualIntent.replace('"intentAt":'+now+',',''),
  actualIntent.replace('"intentAt":'+now+',"activationAt":'+JSON.stringify(activationAt),'"activationAt":'+JSON.stringify(activationAt)+',"intentAt":'+now),
  actualIntent.replace('"intentAt":'+now,'"intentAt":'+now+',"intentAt":'+now),
  actualIntent.replace(scope.priorVersionHash,'e'.repeat(64)),actualIntent+' junk'
 ])assert.throws(()=>r.parse([mask(marker),mask(actualPackage),mask(bad)].join('\n'),scope));
 assert.throws(()=>r.parse([mask(marker),mask(actualPackage),mask(actualIntent).replace(/\*\*\*$/,'}')].join('\n'),scope),/T01_RECOVERY_LOG/);
 const fixture=(end,number,uploaded)=>{const witness=r.parse(logs.slice(0,end).join('\n'),scope),vs=uploaded===34?[34,33,...ns]:uploaded===33?[33,...ns]:ns,ds=number===34?[newD,regD,...hist]:number===33?[regD,...hist]:hist,inv=r.verifyInventory({versions:vi(vs),deployments:deps(ds),scope,witness,now:now+6000});
 const vv=uploaded===34?[old,number>=33?regLive:regV,number===34?newLive:newV]:uploaded===33?[old,number===33?regLive:regV]:[old],artifacts=vv.map(v=>({view:v,version:v}));
 const runtime=r.verifyArtifacts({inventory:inv,artifacts,namespaceInventory:number>=33?inventory:[],scope,witness,main});return {runtime,witness};};
 for(const [e,n,u,next] of [[3,32,32,'registration-result-unresolved-no-replay'],[3,32,33,'registration-deploy-only-candidate'],[5,32,33,'registration-deploy-unresolved-no-replay'],[5,33,33,'activation-only-candidate'],[8,33,33,'activation-upload-unresolved-no-replay'],[8,33,34,'activation-deploy-only-candidate'],[10,33,34,'activation-deploy-unresolved-no-replay'],[10,34,34,'first-capacity-install-candidate']]){
  const x=fixture(e,n,u);assert.equal(x.runtime.activeNumber,n);assert.equal(r.nextCandidate(x.runtime,{state:'not-installed'},x.witness).nextCandidate,next);
 }
 // Same optional pagination fields as the proven ordinary readback.
 const absentWitness=r.parse(logs.slice(0,3).join('\n'),scope),v32=vi(ns),d32=deps(hist),dInfo={page:1,count:hist.length,total_count:hist.length,total_pages:1};
 const checked=(v=v32,d=d32)=>r.verifyInventory({versions:v,deployments:d,scope,witness:absentWitness,now:now+6000});
 for(const info of [{page:1,count:ns.length,total_count:ns.length},{total_count:ns.length},{page:1,count:ns.length,total_pages:1},{total_count:ns.length,per_page:100}]){
  assert.equal(checked({...v32,result_info:info}).activeNumber,32);
 }
 for(const info of [{total_count:hist.length},{page:1,count:hist.length,total_pages:1},dInfo])assert.equal(checked(v32,{...d32,result_info:info}).activeNumber,32);
 for(const info of [undefined,null,{}, {page:1,count:ns.length},{total_count:ns.length-1},{total_count:ns.length,page:2},{total_count:ns.length,count:ns.length-1},{total_count:ns.length,total_pages:2},{total_count:ns.length,cursor:'next'},{total_count:ns.length,per_page:ns.length-1}])assert.throws(()=>checked({...v32,result_info:info}),/T01_RECOVERY_INVENTORY_VERSION_PAGE/);
 for(const info of [null,{}, {total_count:hist.length+1},{total_count:hist.length,total_pages:2},{total_count:hist.length,cursor:'next'},{total_count:hist.length,count:hist.length-1}])assert.throws(()=>checked(v32,{...d32,result_info:info}),/T01_RECOVERY_INVENTORY_DEPLOYMENT_PAGE/);
 assert.throws(()=>checked(vi(ns.slice(1))),/VERSION_COUNT/);assert.throws(()=>checked(v32,deps(hist.slice(1))),/DEPLOYMENT_COUNT/);
 assert.throws(()=>checked({...v32,result:[v32.result[0],...v32.result.slice(0,-1)]}),/VERSION_IDENTITY/);
 assert.throws(()=>checked(v32,deps([hist[0],...hist.slice(0,-1)])),/DEPLOYMENT_IDENTITY/);
 assert.throws(()=>checked(v32,deps([{...hist[0],strategy:'gradual'},...hist.slice(1)])),/DEPLOYMENT_TRAFFIC/);
 assert.throws(()=>checked(v32,deps([{...hist[0],versions:[{...hist[0].versions[0],percentage:50}]},...hist.slice(1)])),/DEPLOYMENT_TRAFFIC/);
 assert.throws(()=>checked({...v32,errors:[{}]}),/INVENTORY_ENVELOPE/);
 const v33=vi([33,...ns]);assert.equal(checked({...v33,result_info:{total_count:32}},d32).extra.length,1);
 // An actual extra V33 artifact is not an absence proof and requires the
 // original code/migration/binding verification before a new candidate.
 assert.equal(fixture(3,32,33).runtime.artifacts.length,2);
 assert.throws(()=>checked(v33,deps([regD,...hist])),/PHASE_MISMATCH/);
 const x=fixture(11,34,34),active={revision,activeVersion:34,versionHash:x.runtime.versionHash,deploymentHash:x.runtime.deploymentHash,packageDigest:pack.digest,assetDigest:pdf.digest,namespaceHash:x.runtime.namespaceHash},baseline={digest:'e'.repeat(64),count:5,raw:3200000};
 const l=[...logs,log('T01_PRODUCTION_ACTIVE_CODE_VERIFIED',active),log('T01_PRODUCTION_PRE_FENCE_BASELINE',baseline),log('T01_PRODUCTION_FENCE_INTENT',{digest:'a'.repeat(64),statements:100})];
 const f=r.parse(l.join('\n'),scope);assert.deepEqual(f.preFence,baseline);assert.equal(r.nextCandidate(x.runtime,{state:'fenced-not-installed'},f).nextCandidate,'fenced-archive-recovery-candidate');
 const installed=r.parse([...l,log('T01_PRODUCTION_FENCE_ACK_NOT_FINAL',{rowsRead:100,rowsWritten:10}),log('T01_PRODUCTION_ARCHIVE_BASELINE',baseline),log('T01_PRODUCTION_INSTALL_INTENT',{digest:'b'.repeat(64),statements:100})].join('\n'),scope);assert.equal(r.nextCandidate(x.runtime,{state:'installed'},installed).nextCandidate,'installed-readback');
 const fenceAck=log('T01_PRODUCTION_FENCE_ACK_NOT_FINAL',{rowsRead:100,rowsWritten:10}),archive=log('T01_PRODUCTION_ARCHIVE_BASELINE',baseline),installIntent=log('T01_PRODUCTION_INSTALL_INTENT',{digest:'b'.repeat(64),statements:100}),installAck=log('T01_PRODUCTION_INSTALL_ACK_NOT_FINAL',{rowsRead:120,rowsWritten:20}),cleanupIntent=log('T01_PRODUCTION_CLEANUP_INTENT',{digest:'c'.repeat(64),statements:10}),cleanupAck=log('T01_PRODUCTION_CLEANUP_ACK_NOT_FINAL',{rowsRead:120,rowsWritten:20});
 for(const complete of [[...l,fenceAck,archive,installIntent,installAck],[...l,fenceAck,cleanupIntent,cleanupAck]]){
  assert.deepEqual(r.parse(complete.join('\n'),scope),r.parse(complete.map(mask).join('\n'),scope));
  for(const event of complete){const at=complete.indexOf(event),bad=event.replace(/}$/,',"unexpected":1}');for(const useMask of [false,true]){
   const altered=complete.map((e,i)=>i===at?bad:e);assert.throws(()=>r.parse((useMask?altered.map(mask):altered).join('\n'),scope));
  }}
 }
 for(const invalid of [[...l,fenceAck,cleanupAck],[...l,fenceAck,cleanupIntent,cleanupAck,cleanupAck],[...l,fenceAck,archive,installIntent,installAck,installAck]])assert.throws(()=>r.parse(invalid.join('\n'),scope));
 assert.throws(()=>r.nextCandidate(x.runtime,{state:'installed'},x.witness));assert.throws(()=>fixture(3,33,33));assert.throws(()=>fixture(4,32,32));
 console.log('T01 exact intermediate V32/V33/V34, unknown upload/deploy ACK, no mutation successor authorization, pre-fence/fenced/install readback PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
