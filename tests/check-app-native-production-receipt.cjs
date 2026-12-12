'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {target,prepareProductionReceipt,prepareProductionReceiptProtocolV2Candidate,receiptKey,commitment,assertProductionGoogleAccount}=require('../scripts/app-native-production-receipt.cjs');
const root=path.join(__dirname,'..'),src=fs.readFileSync(path.join(root,'gas-native-receipt-stage/Code.gs'),'utf8'),manifest=fs.readFileSync(path.join(root,'gas-native-receipt-stage/appsscript.json'),'utf8');
const seed='s'.repeat(64),key=receiptKey(seed),nonce='b'.repeat(64),commit=commitment(seed);
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},ok=a=>{assert.ok(a);n++},reject=f=>{assert.throws(f);n++};
ok(key!==require('../scripts/native-receipt-deployment-capsule.cjs').receiptKey(seed));
eq(commit,crypto.createHash('sha256').update('zs-receipt-bootstrap-v1\n'+key).digest('hex'));
reject(()=>receiptKey('short'));reject(()=>prepareProductionReceipt(src.replace('native-stage-receipt-v1','drift'),manifest));reject(()=>prepareProductionReceipt(src,manifest.replace('ANYONE_ANONYMOUS','ANYONE')));
reject(()=>assertProductionGoogleAccount({loggedIn:false}));reject(()=>assertProductionGoogleAccount({loggedIn:true,email:'other@example.test'}));reject(()=>assertProductionGoogleAccount({loggedIn:true}));ok(/^[a-f0-9]{64}$/.test(target.accountHash));
const oldKey=crypto.createHmac('sha256',seed).update('zs-app-production-receipt-gas-v1').digest('hex');ok(key!==oldKey);
const wf=fs.readFileSync(path.join(root,'.github/workflows/app-native-production-receipt.yml'),'utf8'),sh=fs.readFileSync(path.join(root,'scripts/app-native-production-receipt-provision.sh'),'utf8'),generator=fs.readFileSync(path.join(root,'scripts/app-native-production-receipt.cjs'),'utf8');
ok(!/staging-gas|GAS_STAGE_|20261202-prd-receipt-locked-only/.test(wf));ok(!/GAS_STAGE_|20261202-prd-receipt-locked-only/.test(sh));ok(wf.includes('secrets.ZS_APP_PROD_GAS_CLASPRC_JSON'));ok(sh.indexOf('verify-account')<sh.indexOf('clasp --json create-script'));ok(!generator.includes("OWNER_TRANSFER_PENDING"));
const g=prepareProductionReceipt(src,manifest);eq(g.manifest,manifest);ok(!g.code.includes('1iYG1uPyYp5MbZ5Ju4kuszFH-gDDBJy-s'));ok(!g.code.includes('authorizeNativeReceiptStage'));ok(g.code.includes(target.folderHash));
const fixture='fictional-production-folder',hash=crypto.createHash('sha256').update(fixture).digest('hex'),ownerEmail='org@example.test',ownerHash=crypto.createHash('sha256').update(ownerEmail).digest('hex');
const props=new Map(),p={getProperty:k=>props.get(k)??null,setProperty:(k,v)=>props.set(k,v)};
let locked=false,reads=0,lists=0,found=[{id:fixture}],nextPageToken,folderParent=target.parent,canAdd=true;
const acl=(parent=false)=>[{id:'anyone',type:'anyone',role:'reader',allowFileDiscovery:false},{id:'a',type:'user',role:parent?'writer':'owner',emailAddress:ownerEmail},{id:'b',type:'user',role:parent?'owner':'writer',emailAddress:'parent@example.test'},{id:'c',type:'user',role:'writer',emailAddress:'editor@example.test'}];
let parentAcl=acl(true),folderAcl=acl();
const context=vm.createContext({PropertiesService:{getScriptProperties:()=>p},LockService:{getScriptLock:()=>({tryLock(){if(locked)return false;locked=true;return true;},releaseLock(){locked=false;}})},ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({s,setMimeType(){return this;}})},Utilities:{DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF-8'},newBlob:s=>({getBytes:()=>Array.from(Buffer.from(s))}),computeDigest:(_,b)=>Array.from(crypto.createHash('sha256').update(Buffer.from(b)).digest()),computeHmacSha256Signature:(s,k)=>Array.from(crypto.createHmac('sha256',k).update(s).digest())}});
vm.runInContext(g.code.replace('__RECEIPT_BOOTSTRAP_COMMITMENT__',commit).replace(target.folderHash,hash).split(target.accountHash).join(ownerHash),context);
const meta=q=>{reads++;if(q.startsWith('drive/v3/files?')){lists++;assert.equal(new URL('https://fixture/'+q).searchParams.get('q'),"'"+target.parent+"' in parents and trashed=false and mimeType='application/vnd.google-apps.folder' and name='"+target.name+"'");return {files:found,nextPageToken};}
const id=q.split('/')[3].split('?')[0];assert.ok([target.parent,fixture].includes(id));if(q.includes('/permissions?'))return {permissions:id===target.parent?parentAcl:folderAcl};return {id,mimeType:'application/vnd.google-apps.folder',trashed:false,parents:[folderParent],capabilities:{canAddChildren:canAdd}}};
context.receiptJson_=meta;context.receiptParallel_=paths=>paths.map(meta);
const post=x=>JSON.parse(context.doPost({postData:{contents:JSON.stringify(x)}}).s);
eq(JSON.parse(context.doGet().s),{ok:false});eq(post({bootstrapKey:key,nonce}),{ok:false});eq(reads,0);eq(props.size,0);
for(const bad of [[],[{id:'fictional-wrong-folder'}],[{id:fixture},{id:'duplicate'}]]){found=bad;reject(()=>context.authorizeNativeReceiptProduction());eq(props.size,0);}
found=[{id:fixture}];nextPageToken='more';reject(()=>context.authorizeNativeReceiptProduction());nextPageToken=undefined;
folderParent='wrong';reject(()=>context.authorizeNativeReceiptProduction());folderParent=target.parent;
canAdd=false;reject(()=>context.authorizeNativeReceiptProduction());canAdd=true;
folderAcl=acl().filter(x=>x.id!=='c');reject(()=>context.authorizeNativeReceiptProduction());eq(props.size,0);
folderAcl=acl(true);reject(()=>context.authorizeNativeReceiptProduction());eq(props.size,0);
folderAcl=acl().map(x=>x.id==='a'?{...x,emailAddress:undefined}:x);reject(()=>context.authorizeNativeReceiptProduction());eq(props.size,0);
folderAcl=[...acl(),{id:'extra',type:'user',role:'reader'}];reject(()=>context.authorizeNativeReceiptProduction());eq(props.size,0);folderAcl=acl();
eq(context.authorizeNativeReceiptProduction(),'Receipt storage permission and folder verified');eq(props.get('ZS_RECEIPT_STAGE'),target.marker);eq(props.get('ZS_PROD_RECEIPT_FOLDER_ID'),fixture);eq(props.has('ZS_RECEIPT_KEY'),false);
const before=reads,listed=lists;eq(post({bootstrapKey:'f'.repeat(64),nonce}),{ok:false});eq(reads,before);
const r=post({bootstrapKey:key,nonce});eq(JSON.parse(r.body),{v:1,nonce,action:'bootstrap',ok:true,data:{ready:true}});eq(r.mac,crypto.createHmac('sha256',key).update('zs-receipt-response-v1\n'+r.body).digest('hex'));eq(post({bootstrapKey:key,nonce}),r);eq(locked,false);
function signed(action,payload={},k=key){const body=JSON.stringify({v:1,action,at:Math.floor(Date.now()/1000),nonce,payload});return {body,mac:crypto.createHmac('sha256',k).update('zs-receipt-request-v1\n'+body).digest('hex')}}
const probe=post(signed('probe'));eq(JSON.parse(probe.body).data,{ready:true,storage:'approved-receipt-folder',revision:'receipt-management-v3',trashSupported:true});eq(lists,listed);
const blockedReads=reads;eq(post(signed('probe',{},'f'.repeat(64))),{ok:false});eq(reads,blockedReads);
folderAcl=acl().map(x=>x.id==='b'?{...x,id:'unknown'}:x);eq(JSON.parse(post(signed('probe')).body).ok,false);folderAcl=acl();eq(JSON.parse(post(signed('probe')).body).ok,true);
folderAcl=acl(true);eq(JSON.parse(post(signed('probe')).body).ok,false);folderAcl=acl();
parentAcl=acl();eq(JSON.parse(post(signed('probe')).body).ok,false);parentAcl=acl(true);
eq(JSON.parse(post(signed('probe')).body).ok,true);
props.set('ZS_PROD_RECEIPT_FOLDER_ID','wrong-folder-identifier');const b=reads;eq(JSON.parse(post(signed('probe')).body).ok,false);eq(reads,b);eq(lists,listed);

// #1094: reproduce the actual old generated helper rejecting the V2 action,
// then exercise the candidate with the same pinned properties, signer and ACL.
props.set('ZS_PROD_RECEIPT_FOLDER_ID',fixture);
eq(post(signed('probe-v2')),{ok:false});
const snapshot=new Map(props),candidate=prepareProductionReceiptProtocolV2Candidate(src,manifest);
eq(candidate.activationAllowed,false);eq(candidate.manifest,manifest);
eq(prepareProductionReceipt(src,manifest).code,g.code);
vm.runInContext(candidate.code.replace('__RECEIPT_BOOTSTRAP_COMMITMENT__',commit).replace(target.folderHash,hash).split(target.accountHash).join(ownerHash),context);
eq(props,snapshot);
p.getProperties=()=>Object.fromEntries(props);p.deleteProperty=k=>props.delete(k);
context.Utilities.base64Decode=s=>Array.from(Buffer.from(s,'base64'));
context.Utilities.base64Encode=b=>Buffer.from(b).toString('base64');
context.Utilities.getUuid=()=> 'fictional-uuid';
const marker='RV2-'+'c'.repeat(64),requestHash='d'.repeat(64),bytes=Buffer.from('%PDF-1.4\nfictional'),fileId='fictional-receipt-file-id';
const payload={marker,requestHash,fileName:'fixture.pdf',mimeType:'application/pdf',size:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),base64:bytes.toString('base64')};
let created=0;
const fakeMeta=q=>{
 if(q.startsWith('drive/v3/files?')&&q.includes('appProperties')){
  const filter=new URL('https://fixture/'+q).searchParams.get('q');
  assert.ok(filter.includes("'"+fixture+"' in parents"));
  const matches=created&&filter.includes("'"+marker+"'");
  return {files:matches?[{id:fileId,trashed:false,parents:[fixture],appProperties:{zs_receipt_marker:marker}}]:[]};
 }
 if(q.startsWith('drive/v3/files/'+fileId+'?'))return {id:fileId,name:payload.fileName,mimeType:payload.mimeType,size:String(bytes.length),trashed:false,parents:[fixture],appProperties:{zs_receipt_marker:marker}};
 if(q.startsWith('drive/v3/files/'+fileId+'/permissions?'))return {permissions:folderAcl};
 return meta(q);
};
context.receiptJson_=fakeMeta;context.receiptParallel_=paths=>paths.map(fakeMeta);
context.receiptDrive_=(url,method,data)=>{
 if(method==='post'){
  assert.equal(url,'upload/drive/v3/files?uploadType=multipart&fields=id');
  assert.ok(Buffer.from(data).toString().includes(JSON.stringify({name:payload.fileName,mimeType:payload.mimeType,parents:[fixture],appProperties:{zs_receipt_marker:marker}})));
  created++;return {getContentText:()=>JSON.stringify({id:fileId})};
 }
 assert.equal(url,'drive/v3/files/'+fileId+'?alt=media');
 return {getContent:()=>Array.from(bytes)};
};
const signedData=(action,data={})=>{const x=post(signed(action,data));eq(x.mac,crypto.createHmac('sha256',key).update('zs-receipt-response-v1\n'+x.body).digest('hex'));return JSON.parse(x.body);};
eq(signedData('probe').data,{ready:true,storage:'approved-receipt-folder',revision:'receipt-management-v3',trashSupported:true});
eq(signedData('probe-v2').data,{ready:true,protocol:2});
eq(signedData('probe-close').data,{ready:true,protocol:1,permanentFence:true});
eq(created,0);eq(post(signed('probe-v2',{},'f'.repeat(64))),{ok:false});
const stored=signedData('create-v2',payload);eq(stored.ok,true);eq(stored.data.fileId,fileId);eq(stored.data.verifiedFile.base64,payload.base64);eq(created,1);
eq(signedData('create-v2',payload).ok,false);eq(created,1);
const proof=signedData('recovery-proof-v2',{marker,requestHash});eq(proof.ok,true);eq(proof.data.status,'stored');eq(proof.data.verifiedFile.fileId,fileId);
eq(signedData('read',{marker,fileId}).data.base64,payload.base64);
eq(signedData('find',{marker,diagnose:true}).data.diagnostic,{fence:'done',observation:'active'});
const legacyMarker='e'.repeat(64),legacyHash='f'.repeat(64);
eq(signedData('close-legacy',{marker:legacyMarker,requestHash:legacyHash}).data.status,'closed_unknown');
eq(props.get('receipt-claim-v1:'+legacyMarker),'closed:'+legacyHash);
const {requestHash:_requestHash,...legacyPayload}=payload;
eq(signedData('create',{...legacyPayload,marker:legacyMarker}).ok,false);eq(created,1);
folderAcl=acl().filter(x=>x.id!=='c');
eq(signedData('probe-v2').data,{reason:'RECEIPT_SHARING'});
const noSave=signedData('create-v2',{...payload,marker:'RV2-'+'1'.repeat(64),requestHash:'2'.repeat(64)});
eq(noSave.ok,true);eq(noSave.data.status,'not_saved');eq(noSave.data.reason,'RECEIPT_SHARING');eq(created,1);folderAcl=acl();
eq(props.get('ZS_RECEIPT_ACL_SHA256'),snapshot.get('ZS_RECEIPT_ACL_SHA256'));
eq(props.get('ZS_RECEIPT_KEY'),snapshot.get('ZS_RECEIPT_KEY'));

// Actual normal binding profile + actual generated legacy/repaired GAS +
 // real HMAC Worker client. No network or real data.
(async()=>{
 const {requiredReceiptProbeMode,verifyReceiptCompatibility,verifyNormalReceiptCompatibility}=require('../scripts/app-native-production-receipt-connect.cjs');
 const {publicBindingPlan}=require('../scripts/app-native-production-normal-package.cjs');
 const {spec}=require('../scripts/app-native-production-target.cjs');
 const {createReceiptGasStore}=await import('../d1-staging/app-native/receipt-gas-store.mjs');
 const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
 const {bindings}=publicBindingPlan(input,{lastAccessSchemaVerified:true});
 eq(requiredReceiptProbeMode(bindings),'inspect-v2');
 for(const name of ['ZS_APP_STAGE_RECEIPT_ENABLED','APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED','APP_NATIVE_RECEIPT_RECOVERY_V2','APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED','APP_NATIVE_RECEIPT_OPTIONAL_ENABLED']){
  reject(()=>requiredReceiptProbeMode(bindings.filter(b=>b.name!==name)));
  reject(()=>requiredReceiptProbeMode(bindings.map(b=>b.name===name?{...b,text:'false'}:b)));
 }
 reject(()=>requiredReceiptProbeMode([...bindings,bindings.find(b=>b.name==='APP_NATIVE_RECEIPT_RECOVERY_V2')]));
 await assert.rejects(()=>verifyNormalReceiptCompatibility({input,seed}),/COMPATIBILITY_TARGET/);n++;
 const actions=[],events=[],initialProps=new Map(props),initialCreated=created;
 const store=createReceiptGasStore({url:'https://script.google.com/macros/s/'+input.receiptDeploymentId+'/exec',key,fetcher:async(url,o)=>{
  assert.equal(url,'https://script.google.com/macros/s/'+input.receiptDeploymentId+'/exec');
  assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');
  const envelope=JSON.parse(o.body),request=JSON.parse(envelope.body);
  assert.ok(['probe','probe-v2','probe-close'].includes(request.action));
  actions.push(request.action);
  return new Response(JSON.stringify(post(envelope)),{status:200});
 }});
 const load=x=>vm.runInContext(x.code.replace('__RECEIPT_BOOTSTRAP_COMMITMENT__',commit).replace(target.folderHash,hash).split(target.accountHash).join(ownerHash),context);
 load(g);context.receiptJson_=fakeMeta;context.receiptParallel_=paths=>paths.map(fakeMeta);
 await assert.rejects(()=>verifyReceiptCompatibility({bindings,store,report:x=>events.push(x)}),/PROBE_V2_FAILED/);n++;
 eq(actions,['probe','probe-v2']);eq(events,['PRODUCTION_RECEIPT_SIGNED_PROBE_VERIFIED']);
 actions.length=0;events.length=0;
 load(candidate);context.receiptJson_=fakeMeta;context.receiptParallel_=paths=>paths.map(fakeMeta);
 eq(await verifyReceiptCompatibility({bindings,store,report:x=>events.push(x)}),true);
 eq(actions,['probe','probe-v2','probe-close']);
 eq(events,['PRODUCTION_RECEIPT_SIGNED_PROBE_VERIFIED','PRODUCTION_RECEIPT_SIGNED_V2_VERIFIED','PRODUCTION_RECEIPT_SIGNED_CLOSE_VERIFIED']);
 eq(created,initialCreated);eq(props,initialProps);
 console.log('Production receipt: shared ACL, exact folder pin, no repeated discovery, isolated key and locked bootstrap: '+n+' checks PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
