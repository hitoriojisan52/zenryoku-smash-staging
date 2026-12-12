'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {connectReceipt}=require('../scripts/app-native-production-receipt-connect.cjs');
const good={ready:true,storage:'approved-receipt-folder',revision:'receipt-management-v3',trashSupported:true};
(async()=>{
 let n=0,calls=[],events=[],b={ready:true},p=good,bErr=false,pErr=false;
 const store={bootstrap:async()=>{calls.push('bootstrap');if(bErr)throw Error('unknown');return b},probe:async()=>{calls.push('probe');if(pErr)throw Error('unknown');return p}};
 const run=mode=>connectReceipt({store,mode,report:s=>events.push(s)});
 const eq=(a,b)=>{assert.deepEqual(a,b);n++},reject=async(mode,pattern)=>{await assert.rejects(()=>run(mode),pattern);n++};
 eq(await run('connect'),true);eq(calls,['bootstrap','probe']);eq(events,['PRODUCTION_RECEIPT_BOOTSTRAP_INTENT','PRODUCTION_RECEIPT_BOOTSTRAP_VERIFIED','PRODUCTION_RECEIPT_SIGNED_PROBE_VERIFIED']);
 calls=[];events=[];eq(await run('inspect'),true);eq(calls,['probe']);eq(events,['PRODUCTION_RECEIPT_SIGNED_PROBE_VERIFIED']);
 calls=[];await reject('other',/MODE/);eq(calls,[]);
 calls=[];bErr=true;await reject('connect',/BOOTSTRAP_RESULT_UNKNOWN_NO_RETRY/);eq(calls,['bootstrap']);bErr=false;
 calls=[];b={ready:true,extra:1};await reject('connect',/BOOTSTRAP_RESULT_UNKNOWN_NO_RETRY/);eq(calls,['bootstrap']);b={ready:true};
 calls=[];pErr=true;await reject('connect',/PROBE_FAILED_NO_RETRY/);eq(calls,['bootstrap','probe']);pErr=false;
 for(const v of [{...good,ready:false},{...good,revision:'old'},{...good,trashSupported:false},{...good,storage:'other'},{...good,extra:true}]){calls=[];p=v;await reject('inspect',/PROBE_NOT_READY/);eq(calls,['probe'])}
 const root=path.join(__dirname,'..'),wf=fs.readFileSync(path.join(root,'.github/workflows/app-native-production-receipt.yml'),'utf8'),sh=fs.readFileSync(path.join(root,'scripts/app-native-production-receipt-discover.sh'),'utf8');
 assert.doesNotMatch(wf,/20261202-prd-receipt-org-only|create-locked|staging-gas|GAS_STAGE_/);n++;
 assert.doesNotMatch(sh,/clasp (?:--json )?(?:create-script|push|create-deployment|update-deployment)|GAS_STAGE_/);n++;
 assert.ok(sh.indexOf('verify-account')<sh.indexOf('list-scripts')&&sh.indexOf('PRODUCTION_RECEIPT_DEPLOYMENT_VERIFIED')<sh.indexOf('app-native-production-receipt-connect.cjs'));n++;

 // Recovery state machine: fixture only, no remote credentials.
 const {authorize,selectDeployment,recover}=require('../scripts/app-native-production-receipt-recover.cjs');
 const {digest}=require('../scripts/app-native-production-protected.cjs');
 const {target}=require('../scripts/app-native-production-receipt.cjs');
 const sha='a'.repeat(40),repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52';
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:'1459765623',GITHUB_ACTOR:owner,GITHUB_ACTOR_ID:'357278270',GITHUB_TRIGGERING_ACTOR:owner,GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_NUMBER:'5',GITHUB_JOB:'recover-v2',GITHUB_WORKFLOW_REF:repo+'/.github/workflows/app-native-production-receipt.yml@refs/heads/main',GITHUB_WORKFLOW_SHA:sha,GITHUB_SHA:sha,RECEIPT_EXPECTED_SHA:sha,RECEIPT_HELPER_APPROVAL:'20261212-prd-receipt-v2-1094'};
 eq(authorize(env),true);
 for(const field of Object.keys(env)){assert.throws(()=>authorize({...env,[field]:'wrong'}));n++}
 const old={deploymentId:'fictional-deployment-identifier-12345',description:target.marker,versionNumber:1},next={...old,versionNumber:2},pin=digest('receiptDeploymentIds',old.deploymentId);
 eq(selectDeployment([old],pin),old);
 for(const list of [[],[old,next],[{...old,description:'wrong'}],[{...old,deploymentId:'different-deployment-identifier-12345'}]]){assert.throws(()=>selectDeployment(list,pin));n++}
 const scenario=async(fault,alter)=>{
  let active=old,head='legacy',log=[],pushes=0,posts=0,counts={};
  const step=(name,fn)=>async(...args)=>{log.push(name);counts[name]=(counts[name]||0)+1;if(fault===name+':'+counts[name])throw Error('fixture failure');return fn(...args)};
  const ops={
   main:step('main',()=>{}),inventory:step('inventory',()=>active),
   readHead:step('head',kind=>assert.equal(kind,head)),
   readVersion:step('version',(v,kind)=>assert.equal(kind,v===1?'legacy':'candidate')),
   probe:step('probe',(mode,id)=>{assert.equal(id,old.deploymentId);assert.equal(mode,active.versionNumber===1?'inspect':'inspect-v2')}),
   push:step('push',()=>{pushes++;head='candidate'}),
   activate:step('activate',id=>{posts++;assert.equal(id,old.deploymentId);active=next;return alter?{...next,...alter}:next})
  };
  let result,error;try{result=await recover({ops})}catch(e){error=e}
  return {result,error,log,pushes,posts};
 };
 const success=await scenario();eq(success.result,{oldVersion:1,newVersion:2,sameDeployment:true});eq(success.pushes,1);eq(success.posts,1);
 eq(success.log,['main','inventory','head','version','probe','main','inventory','push','head','inventory','version','main','head','activate','inventory','version','head','probe']);
 for(const fault of ['main:1','inventory:1','head:1','version:1','probe:1','main:2','inventory:2','push:1','head:2','inventory:3','version:2','main:3','head:3','activate:1','inventory:4','version:3','head:4','probe:2']){
  const v=await scenario(fault);assert.ok(v.error);n++;assert.ok(v.pushes<=1&&v.posts<=1);n++;
  if(!['inventory:4','version:3','head:4','probe:2'].includes(fault))eq(v.posts,0);
 }
 const badAck=await scenario(null,{versionNumber:1});assert.ok(badAck.error);n++;eq(badAck.posts,1);eq(badAck.log.at(-1),'activate');
 let caps=[];const capStore={probe:async()=>{caps.push('old');return good},probeV2:async()=>{caps.push('v2');return {ready:true,protocol:2}},probeClose:async()=>{caps.push('close');return {ready:true,protocol:1,permanentFence:true}}};
 eq(await connectReceipt({store:capStore,mode:'inspect-v2'}),true);eq(caps,['old','v2','close']);
 caps=[];await assert.rejects(()=>connectReceipt({store:{...capStore,probeV2:async()=>({ready:true,protocol:1})},mode:'inspect-v2'}),/PROBE_V2_NOT_READY/);n++;eq(caps,['old']);
 assert.match(wf,/github.run_number == 5.*20261212-prd-receipt-v2-1094/);n++;
 assert.match(wf,/run: node scripts\/app-native-production-receipt-recover\.cjs/);n++;

 console.log('Production receipt signed connection: '+n+' checks PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
