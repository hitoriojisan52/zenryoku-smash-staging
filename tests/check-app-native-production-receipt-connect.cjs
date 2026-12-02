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
 console.log('Production receipt signed connection: '+n+' checks PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
