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
