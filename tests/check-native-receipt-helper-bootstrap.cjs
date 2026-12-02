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

// Real ACL and folder guards, with fake Drive responses and real SHA-256.
const actual=vm.createContext({Utilities:{DigestAlgorithm:{SHA_256:'SHA_256'},newBlob:s=>({getBytes:()=>Array.from(Buffer.from(s))}),computeDigest:(_,b)=>Array.from(crypto.createHash('sha256').update(Buffer.from(b)).digest())}});
vm.runInContext(src,actual);
const parent=actual.ZS_STAGE_RECEIPT_PARENT_,child=actual.ZS_STAGE_RECEIPT_FOLDER_;
const link={id:'anyone',type:'anyone',role:'reader',allowFileDiscovery:false};
const user=(id,role)=>({id,type:'user',role});
const acl=(reverse=false)=>[link,user('fictional-a',reverse?'writer':'owner'),user('fictional-b',reverse?'owner':'writer')];
let parentAcl=acl(),childAcl=acl(true),canAdd=true,wrongParent=false,extraPage=null,reads=0;
actual.receiptJson_=p=>{
 reads++;const id=p.split('/')[3].split('?')[0];
 if(p.includes('/permissions?')){
  if(p.includes('pageToken='))return extraPage;
  return {permissions:id===parent?parentAcl:childAcl,...(id===child&&extraPage?{nextPageToken:'page2'}:{})};
 }
 return {id,mimeType:'application/vnd.google-apps.folder',trashed:false,parents:[wrongParent?'wrong':parent],capabilities:{canAddChildren:canAdd}};
};
actual.receiptParallel_=paths=>paths.map(actual.receiptJson_);
const pin=new Map(),pp={getProperty:k=>pin.get(k)??null,setProperty:(k,v)=>pin.set(k,v)};
const legacy=actual.receiptAclFingerprint_(actual.receiptAclValue_({permissions:parentAcl}),actual.receiptAclValue_({permissions:childAcl}));
pin.set('ZS_RECEIPT_ACL_SHA256',legacy);pin.set('ZS_RECEIPT_STAGE','native-stage-receipt-v1');
parentAcl=[...acl(),user('new-writer','writer')];childAcl=[...acl(true),user('new-writer','writer')];
const baseline=actual.receiptFolder_(pp,false);
assert.equal(reads,4);assert.equal(pin.get('ZS_RECEIPT_ACL_SHA256'),legacy);
assert.deepEqual(JSON.parse(pin.get('ZS_RECEIPT_OWNER_PIN_V2')),{parent:'fictional-a',folder:'fictional-b',fileOwners:['fictional-a','fictional-b']});
const ownerPin=pin.get('ZS_RECEIPT_OWNER_PIN_V2');
childAcl=[...acl(true),user('direct-reader','reader')];parentAcl=acl();assert.notEqual(actual.receiptFolder_(pp,false).fingerprint,baseline.fingerprint);
parentAcl=[...acl(),user('new-writer','reader')];childAcl=[...acl(true),user('new-writer','reader')];actual.receiptFolder_(pp,false);
parentAcl=acl().filter(x=>x.type!=='anyone');childAcl=acl(true).filter(x=>x.type!=='anyone');actual.receiptFolder_(pp,false);
assert.equal(pin.get('ZS_RECEIPT_OWNER_PIN_V2'),ownerPin);
parentAcl=acl();childAcl=acl(true);
canAdd=false;assert.throws(()=>actual.receiptFolder_(pp,false),/FOLDER_PERMISSION/);actual.receiptFolder_(pp,false,false);canAdd=true;
wrongParent=true;assert.throws(()=>actual.receiptFolder_(pp,false),/FOLDER_TARGET/);wrongParent=false;
childAcl=acl();assert.throws(()=>actual.receiptFolder_(pp,false),/OWNER_ACCOUNT/);childAcl=acl(true);
for(const x of [{...link,allowFileDiscovery:true},{...link,role:'writer'},{id:'g',type:'group',role:'reader'},{id:'d',type:'domain',role:'reader'},{...user('c','writer'),pendingOwner:true},user('fictional-a','reader')]){
 childAcl=x.id==='anyone'?[x,...acl(true).slice(1)]:[...acl(true),x];assert.throws(()=>actual.receiptFolder_(pp,false),/ACL_POLICY/);
}
childAcl=acl(true);extraPage={permissions:[user('page-reader','reader')]};const beforePage=reads;actual.receiptFolder_(pp,false);assert.equal(reads-beforePage,5);
extraPage={permissions:[],nextPageToken:'page2'};assert.throws(()=>actual.receiptFolder_(pp,false),/ACL_UNVERIFIED/);extraPage=null;
const f=actual.receiptFolder_(pp,false);
actual.receiptFilePolicy_(f,actual.receiptAclValue_({permissions:acl()}));
actual.receiptFilePolicy_(f,actual.receiptAclValue_({permissions:acl().filter(x=>x.type!=='anyone')}));
assert.throws(()=>actual.receiptFilePolicy_(f,actual.receiptAclValue_({permissions:[...acl(),user('outside','reader')]})),/ACL_POLICY/);
childAcl=[...acl(true),user('limited','reader')];const limited=actual.receiptFolder_(pp,false);
assert.throws(()=>actual.receiptFilePolicy_(limited,actual.receiptAclValue_({permissions:[...acl(),user('limited','writer')]})),/ACL_POLICY/);
const noProof=new Map([['ZS_RECEIPT_ACL_SHA256','f'.repeat(64)],['ZS_RECEIPT_STAGE','native-stage-receipt-v1']]);
assert.throws(()=>actual.receiptFolder_({getProperty:k=>noProof.get(k)??null,setProperty:(k,v)=>noProof.set(k,v)},false),/OWNER_ACCOUNT/);
assert.equal(noProof.has('ZS_RECEIPT_OWNER_PIN_V2'),false);
console.log('Receipt ACL migration, additions/removals/roles/inheritance, owner pin, pagination, capabilities and file scope: PASS');
