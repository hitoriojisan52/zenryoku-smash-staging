'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.join(__dirname,'..'),key='a'.repeat(64),nonce='b'.repeat(64),commit=crypto.createHash('sha256').update('zs-receipt-bootstrap-v1\n'+key).digest('hex');
const src=fs.readFileSync(path.join(root,'gas-native-receipt-stage/Code.gs'),'utf8');
assert.equal(src.split('__RECEIPT_BOOTSTRAP_COMMITMENT__').length,2);
assert.doesNotMatch(src,/SpreadsheetApp\s*\.|\.setSharing\s*\(|\.setTrashed\s*\(|\.deleteFile\s*\(|\.addEditor\s*\(/);
const props=new Map(),p={getProperty:k=>props.get(k)??null,setProperty:(k,v)=>props.set(k,v)};
let lock=false,folderReads=0,deny=false;
const context=vm.createContext({
 PropertiesService:{getScriptProperties:()=>p},
 LockService:{getScriptLock:()=>({tryLock(){if(lock)return false;lock=true;return true;},releaseLock(){lock=false;}})},
 ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({s,setMimeType(){return this;}})},
 Utilities:{DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF-8'},newBlob:s=>({getBytes:()=>Array.from(Buffer.from(s))}),computeDigest:(_,b)=>Array.from(crypto.createHash('sha256').update(Buffer.from(b)).digest()),computeHmacSha256Signature:(s,k)=>Array.from(crypto.createHmac('sha256',k).update(s).digest())}
});
vm.runInContext(src.replace('__RECEIPT_BOOTSTRAP_COMMITMENT__',commit),context);
context.receiptFolder_=(props,init)=>{folderReads++;if(deny)throw Error('mismatch');if(init)props.setProperty('ZS_RECEIPT_ACL_SHA256','c'.repeat(64));else assert.equal(props.getProperty('ZS_RECEIPT_ACL_SHA256'),'c'.repeat(64));return {fingerprint:'c'.repeat(64)};};
const post=x=>JSON.parse(context.doPost({postData:{contents:JSON.stringify(x)}}).s);
assert.deepEqual(post({bootstrapKey:key,nonce}),{ok:false});assert.equal(props.size,0);assert.equal(folderReads,0);
assert.throws(()=>{deny=true;try{context.authorizeNativeReceiptStage();}finally{deny=false;}});
assert.equal(props.size,0);
assert.equal(context.authorizeNativeReceiptStage(),'Receipt storage permission and folder verified');
assert.equal(props.get('ZS_RECEIPT_STAGE'),'native-stage-receipt-v1');assert.equal(props.has('ZS_RECEIPT_KEY'),false);
const before=folderReads;assert.deepEqual(post({bootstrapKey:'f'.repeat(64),nonce}),{ok:false});assert.equal(folderReads,before);
deny=true;assert.deepEqual(post({bootstrapKey:key,nonce}),{ok:false});deny=false;assert.equal(props.has('ZS_RECEIPT_KEY'),false);
const r=post({bootstrapKey:key,nonce});assert.equal(props.get('ZS_RECEIPT_KEY'),key);
assert.deepEqual(JSON.parse(r.body),{v:1,nonce,action:'bootstrap',ok:true,data:{ready:true}});
assert.equal(r.mac,crypto.createHmac('sha256',key).update('zs-receipt-response-v1\n'+r.body).digest('hex'));
assert.deepEqual(post({bootstrapKey:'f'.repeat(64),nonce}),{ok:false});assert.equal(props.get('ZS_RECEIPT_KEY'),key);
assert.deepEqual(post({bootstrapKey:key,nonce}),r);assert.equal(lock,false);
console.log('Receipt helper locked bootstrap: PASS (mocked GAS properties only)');

// Exercise the real folder guard, not the stub used for the bootstrap contract.
const actual=vm.createContext({Utilities:{DigestAlgorithm:{SHA_256:'SHA_256'},newBlob:s=>({getBytes:()=>Array.from(Buffer.from(s))}),computeDigest:(_,b)=>Array.from(crypto.createHash('sha256').update(Buffer.from(b)).digest())}});
vm.runInContext(src,actual);
const parent=actual.ZS_STAGE_RECEIPT_PARENT_,child=actual.ZS_STAGE_RECEIPT_FOLDER_;
const acl=(reverse=false)=>[{id:'anyone',type:'anyone',role:'reader',allowFileDiscovery:false},{id:'fictional-a',type:'user',role:reverse?'writer':'owner'},{id:'fictional-b',type:'user',role:reverse?'owner':'writer'}];
let parentAcl=acl(),childAcl=acl(true);
actual.receiptJson_=path=>{
 const id=path.split('/')[3].split('?')[0];
 if(path.includes('/permissions?'))return {permissions:id===parent?parentAcl:childAcl};
 return {id,mimeType:'application/vnd.google-apps.folder',trashed:false,parents:[parent],capabilities:{canAddChildren:true}};
};
actual.receiptParallel_=paths=>paths.map(actual.receiptJson_);
const pin=new Map(),pp={getProperty:k=>pin.get(k)??null,setProperty:(k,v)=>pin.set(k,v)};
const baseline=actual.receiptFolder_(pp,true);
assert.equal(actual.receiptFolder_(pp,false).fingerprint,baseline.fingerprint);
assert.equal(actual.receiptAclPrincipals_(actual.receiptAcl_(parent)),actual.receiptAclPrincipals_(actual.receiptAcl_(child)));
childAcl=acl();assert.throws(()=>actual.receiptFolder_(pp,true),/ACL_CHANGED/);childAcl=acl(true);
parentAcl=acl(true);assert.throws(()=>actual.receiptFolder_(pp,false),/ACL_CHANGED/);parentAcl=acl();
childAcl=acl(true).map(x=>x.id==='fictional-b'?{...x,id:'unapproved'}:x);assert.throws(()=>actual.receiptFolder_(pp,true),/ACL_PRINCIPALS/);
childAcl=acl(true);childAcl[0].allowFileDiscovery=true;assert.throws(()=>actual.receiptFolder_(pp,false),/ACL_ROLE/);
childAcl=acl(true);childAcl.push({id:'extra',type:'user',role:'reader'});assert.throws(()=>actual.receiptFolder_(pp,false),/ACL_COUNT/);
childAcl=acl(true);assert.equal(actual.receiptFolder_(pp,false).fingerprint,baseline.fingerprint);
console.log('Receipt folder ACL owner permutation, independent immutable role pins and additional principal denial: PASS');
