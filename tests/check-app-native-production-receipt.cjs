'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {target,prepareProductionReceipt,receiptKey,commitment}=require('../scripts/app-native-production-receipt.cjs');
const root=path.join(__dirname,'..'),src=fs.readFileSync(path.join(root,'gas-native-receipt-stage/Code.gs'),'utf8'),manifest=fs.readFileSync(path.join(root,'gas-native-receipt-stage/appsscript.json'),'utf8');
const seed='s'.repeat(64),key=receiptKey(seed),nonce='b'.repeat(64),commit=commitment(seed);
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},ok=a=>{assert.ok(a);n++},reject=f=>{assert.throws(f);n++};
ok(key!==require('../scripts/native-receipt-deployment-capsule.cjs').receiptKey(seed));
eq(commit,crypto.createHash('sha256').update('zs-receipt-bootstrap-v1\n'+key).digest('hex'));
reject(()=>receiptKey('short'));reject(()=>prepareProductionReceipt(src.replace('native-stage-receipt-v1','drift'),manifest));reject(()=>prepareProductionReceipt(src,manifest.replace('ANYONE_ANONYMOUS','ANYONE')));
const g=prepareProductionReceipt(src,manifest);eq(g.manifest,manifest);ok(!g.code.includes('1iYG1uPyYp5MbZ5Ju4kuszFH-gDDBJy-s'));ok(!g.code.includes('authorizeNativeReceiptStage'));ok(g.code.includes(target.folderHash));
const fixture='fictional-production-folder',hash=crypto.createHash('sha256').update(fixture).digest('hex');
const props=new Map(),p={getProperty:k=>props.get(k)??null,setProperty:(k,v)=>props.set(k,v)};
let locked=false,reads=0,lists=0,found=[{id:fixture}],nextPageToken,folderParent=target.parent,canAdd=true;
const acl=()=>[{id:'anyone',type:'anyone',role:'reader',allowFileDiscovery:false},{id:'a',type:'user',role:'owner'},{id:'b',type:'user',role:'writer'}];
let parentAcl=acl(),folderAcl=acl();
const context=vm.createContext({PropertiesService:{getScriptProperties:()=>p},LockService:{getScriptLock:()=>({tryLock(){if(locked)return false;locked=true;return true;},releaseLock(){locked=false;}})},ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({s,setMimeType(){return this;}})},Utilities:{DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF-8'},newBlob:s=>({getBytes:()=>Array.from(Buffer.from(s))}),computeDigest:(_,b)=>Array.from(crypto.createHash('sha256').update(Buffer.from(b)).digest()),computeHmacSha256Signature:(s,k)=>Array.from(crypto.createHmac('sha256',k).update(s).digest())}});
vm.runInContext(g.code.replace('__RECEIPT_BOOTSTRAP_COMMITMENT__',commit).replace(target.folderHash,hash),context);
const meta=q=>{reads++;if(q.startsWith('drive/v3/files?')){lists++;assert.equal(new URL('https://fixture/'+q).searchParams.get('q'),"'"+target.parent+"' in parents and trashed=false and mimeType='application/vnd.google-apps.folder' and name='"+target.name+"'");return {files:found,nextPageToken};}
const id=q.split('/')[3].split('?')[0];assert.ok([target.parent,fixture].includes(id));if(q.includes('/permissions?'))return {permissions:id===target.parent?parentAcl:folderAcl};return {id,mimeType:'application/vnd.google-apps.folder',trashed:false,parents:[folderParent],capabilities:{canAddChildren:canAdd}}};
context.receiptJson_=meta;context.receiptParallel_=paths=>paths.map(meta);
const post=x=>JSON.parse(context.doPost({postData:{contents:JSON.stringify(x)}}).s);
eq(JSON.parse(context.doGet().s),{ok:false});eq(post({bootstrapKey:key,nonce}),{ok:false});eq(reads,0);eq(props.size,0);
for(const bad of [[],[{id:'fictional-wrong-folder'}],[{id:fixture},{id:'duplicate'}]]){found=bad;reject(()=>context.authorizeNativeReceiptProduction());eq(props.size,0);}
found=[{id:fixture}];nextPageToken='more';reject(()=>context.authorizeNativeReceiptProduction());nextPageToken=undefined;
folderParent='wrong';reject(()=>context.authorizeNativeReceiptProduction());folderParent=target.parent;
canAdd=false;reject(()=>context.authorizeNativeReceiptProduction());canAdd=true;
folderAcl=[...acl(),{id:'extra',type:'user',role:'reader'}];reject(()=>context.authorizeNativeReceiptProduction());eq(props.size,0);folderAcl=acl();
eq(context.authorizeNativeReceiptProduction(),'Receipt storage permission and folder verified');eq(props.get('ZS_RECEIPT_STAGE'),target.marker);eq(props.get('ZS_PROD_RECEIPT_FOLDER_ID'),fixture);eq(props.has('ZS_RECEIPT_KEY'),false);
const before=reads,listed=lists;eq(post({bootstrapKey:'f'.repeat(64),nonce}),{ok:false});eq(reads,before);
const r=post({bootstrapKey:key,nonce});eq(JSON.parse(r.body),{v:1,nonce,action:'bootstrap',ok:true,data:{ready:true}});eq(r.mac,crypto.createHmac('sha256',key).update('zs-receipt-response-v1\n'+r.body).digest('hex'));eq(post({bootstrapKey:key,nonce}),r);eq(locked,false);
function signed(action,payload={},k=key){const body=JSON.stringify({v:1,action,at:Math.floor(Date.now()/1000),nonce,payload});return {body,mac:crypto.createHmac('sha256',k).update('zs-receipt-request-v1\n'+body).digest('hex')}}
const probe=post(signed('probe'));eq(JSON.parse(probe.body).data,{ready:true,storage:'approved-receipt-folder',revision:'receipt-management-v3',trashSupported:true});eq(lists,listed);
const blockedReads=reads;eq(post(signed('probe',{},'f'.repeat(64))),{ok:false});eq(reads,blockedReads);
folderAcl=acl().map(x=>x.id==='b'?{...x,id:'unknown'}:x);eq(JSON.parse(post(signed('probe')).body).ok,false);folderAcl=acl();eq(JSON.parse(post(signed('probe')).body).ok,true);
props.set('ZS_PROD_RECEIPT_FOLDER_ID','wrong-folder-identifier');const b=reads;eq(JSON.parse(post(signed('probe')).body).ok,false);eq(reads,b);eq(lists,listed);
console.log('Production receipt: shared ACL, exact folder pin, no repeated discovery, isolated key and locked bootstrap: '+n+' checks PASS');
