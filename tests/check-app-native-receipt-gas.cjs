'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
(async()=>{
 const {createReceiptGasStore}=await import('../d1-staging/app-native/receipt-gas-store.mjs');
 const {normalizeReceipt}=await import('../d1-staging/app-native/receipt.mjs');
 const code=fs.readFileSync(path.join(__dirname,'../gas-native-receipt-stage/Code.gs'),'utf8').replace('__RECEIPT_BOOTSTRAP_COMMITMENT__',crypto.createHash('sha256').update('zs-receipt-bootstrap-v1\n'+'a'.repeat(64)).digest('hex'));
 const key='a'.repeat(64),parent='1Tmbwpyh94jTdq2xnVe2Qd8hDZk94fkI0',folder='1iYG1uPyYp5MbZ5Ju4kuszFH-gDDBJy-s';
 const values=new Map(),files=new Map();
 const props={getProperty:k=>values.get(k)??null,setProperty:(k,v)=>values.set(k,v),deleteProperty:k=>values.delete(k),getProperties:()=>Object.fromEntries(values)};
 let acl=[{id:'link',type:'anyone',role:'reader',allowFileDiscovery:false},{id:'owner',type:'user',role:'owner'},{id:'writer',type:'user',role:'writer'}];
 let childAcl=acl.map(x=>x.type==='user'?{...x,role:x.role==='owner'?'writer':'owner'}:x);
 const out=(obj,bytes)=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify(obj),getContent:()=>Array.from(bytes||[])});
 let driveBatches=[],afterMediaMode='',mediaSeen=false,corruptReadback=false,digestTarget='',matchingDigests=0;
 let driveCalls=0,creates=0,trashCalls=0,loseTrash=false,canTrash=true,failAfterCreate=false,badAcl=false,redirectBad=false,responseTamper=false,locked=false;
 const contentService={MimeType:{JSON:'json'},createTextOutput:s=>({s,setMimeType(){return this;}})};
 const sandbox={
  PropertiesService:{getScriptProperties:()=>props},ScriptApp:{getOAuthToken:()=> 'fictional-google-token'},ContentService:contentService,
  LockService:{getScriptLock:()=>({tryLock:()=>{if(locked)return false;locked=true;return true;},releaseLock:()=>{locked=false;}})},
  Utilities:{Charset:{UTF_8:'UTF-8'},DigestAlgorithm:{SHA_256:'SHA_256'},newBlob:s=>({getBytes:()=>Array.from(Buffer.from(s))}),computeDigest:(_,b)=>{const bytes=Buffer.from(b);if(digestTarget&&bytes.toString('base64')===digestTarget)matchingDigests++;return Array.from(crypto.createHash('sha256').update(bytes).digest());},computeHmacSha256Signature:(s,k)=>Array.from(crypto.createHmac('sha256',k).update(s).digest()),base64Decode:s=>Array.from(Buffer.from(s,'base64')),base64Encode:b=>Buffer.from(b).toString('base64'),getUuid:()=>crypto.randomUUID()},
  UrlFetchApp:{fetchAll:requests=>{driveBatches.push(requests.length);return requests.map(({url,...options})=>sandbox.UrlFetchApp.fetch(url,options));},fetch:(url,options)=>{
   driveCalls++;const u=new URL(url);assert.equal(u.origin,'https://www.googleapis.com');assert.equal(options.headers.Authorization,'Bearer fictional-google-token');assert.equal(options.followRedirects,false);
   if(u.pathname==='/upload/drive/v3/files'){
    assert.equal(options.method,'post');assert.equal(u.searchParams.get('uploadType'),'multipart');creates++;
    const body=Buffer.from(options.payload),boundary=options.contentType.split('boundary=')[1],start=body.indexOf(Buffer.from('\r\n\r\n'))+4,end=body.indexOf(Buffer.from('\r\n--'+boundary),start);
    const m=JSON.parse(body.subarray(start,end).toString());assert.deepEqual(m.parents,[folder]);assert.ok(!m.permissions);const dataStart=body.indexOf(Buffer.from('\r\n\r\n'),end)+4,dataEnd=body.indexOf(Buffer.from('\r\n--'+boundary+'--'),dataStart);
    const bytes=body.subarray(dataStart,dataEnd),id='FICTIONAL_FILE_'+String(creates).padStart(5,'0');files.set(id,{...m,id,size:String(bytes.length),trashed:false,bytes});
    if(failAfterCreate)throw Error('response lost');return out({id});
   }
   if(options.method==='patch'){const id=u.pathname.split('/').at(-1),f=files.get(id);assert.ok(f);assert.equal(f.trashed,false);assert.deepEqual(JSON.parse(options.payload),{trashed:true});trashCalls++;f.trashed=true;if(loseTrash)throw Error('trash response lost');return out({id,trashed:true});}
   assert.equal(options.method,'get');const m=/^\/drive\/v3\/files\/([^/]+)(\/permissions)?$/.exec(u.pathname);
   if(m){const id=m[1];if(m[2]){
     if(mediaSeen&&afterMediaMode==='partial'&&id!==folder&&id!==parent)return {...out({}),getResponseCode:()=>503};
     let permissions=badAcl&&id===folder?[...childAcl,{id:'unexpected',type:'anyone',role:'writer'}]:id===folder?childAcl:acl;
     if(mediaSeen&&(afterMediaMode==='folder'&&id===folder||afterMediaMode==='file'&&id!==folder&&id!==parent))permissions=permissions.filter(x=>x.id!=='new-editor');
     return out({permissions});
    }
    if(id===folder||id===parent)return out({id,mimeType:'application/vnd.google-apps.folder',trashed:false,parents:id===folder?[parent]:[],capabilities:{canAddChildren:true}});
    const f=files.get(id);assert.ok(f);if(u.searchParams.get('alt')==='media'){mediaSeen=true;const bytes=Buffer.from(f.bytes);if(corruptReadback)bytes[bytes.length-1]^=1;return out({},bytes);}const {bytes,...meta}=f;return out({...meta,capabilities:{canTrash,canDownload:true}});
   }
   if(u.pathname==='/drive/v3/files'){const marker=/value='((?:RV2-)?[a-f0-9]{64})'/.exec(u.searchParams.get('q'))[1];const q=u.searchParams.get('q'),diagnostic=u.searchParams.get('fields').includes('incompleteSearch');assert.ok(q.includes("'"+folder+"' in parents"));return out({files:[...files.values()].filter(x=>(!q.includes('trashed=false')||!x.trashed)&&x.appProperties.zs_receipt_marker===marker).slice(0,2).map(x=>diagnostic?{id:x.id,trashed:x.trashed,parents:x.parents,appProperties:x.appProperties}:{id:x.id})});}
   throw Error('unexpected path');
  }}
 };
 vm.createContext(sandbox);vm.runInContext(code,sandbox);
 const url='https://script.google.com/macros/s/'+('a'.repeat(40))+'/exec';
 let last=null,http=[];
 const fetcher=async (href,opts)=>{
  http.push({href,method:opts.method});
  if(opts.method==='POST'){assert.equal(href,url);last=sandbox.doPost({postData:{contents:opts.body}}).s;return new Response(null,{status:302,headers:{location:redirectBad?'https://attacker.invalid/macros/echo?key=x':'https://script.googleusercontent.com/macros/echo?fictional=1'}});}
  assert.equal(href,'https://script.googleusercontent.com/macros/echo?fictional=1');assert.equal(opts.method,'GET');assert.equal(opts.body,undefined);assert.equal(opts.headers,undefined);
  return new Response(responseTamper?last.replace(/"mac":"([0-9a-f])/,(whole,ch)=>'"mac":"'+(ch==='f'?'0':'f')):last);
 };
 const store=createReceiptGasStore({url,key,fetcher});
 assert.throws(()=>createReceiptGasStore({url:'https://attacker.invalid/macros/s/'+('a'.repeat(40))+'/exec',key}));
 assert.throws(()=>createReceiptGasStore({url:url+'?x=1',key}));
 assert.equal(sandbox.doGet().s,'{"ok":false}');assert.equal(sandbox.doPost({postData:{contents:'{}'}}).s,'{"ok":false}');assert.equal(driveCalls,0);
 assert.equal(sandbox.authorizeNativeReceiptStage(),'Receipt storage permission and folder verified');
 values.delete('ZS_RECEIPT_KEY');assert.equal((await store.bootstrap()).ready,true);
 assert.equal(values.get('ZS_RECEIPT_KEY'),key);assert.deepEqual(await store.probe(),{ready:true,storage:'approved-receipt-folder',revision:'receipt-management-v3',trashSupported:true});
 acl=[...acl,{id:'new-editor',type:'user',role:'writer'}];childAcl=[...childAcl,{id:'new-editor',type:'user',role:'writer'}];assert.equal((await store.probe()).ready,true);
 const initial={fileName:'test.pdf',mimeType:'application/pdf',base64:Buffer.from('%PDF-1.4\nfictional').toString('base64')};
 const payload={marker:'b'.repeat(64),...await normalizeReceipt(initial),base64:initial.base64};
 const a=await store.create(payload);assert.equal(creates,1);assert.equal(a.verifiedFile.base64,initial.base64);assert.equal(a.verifiedFile.folderVerified,true);assert.equal(a.verifiedFile.fileId,a.fileId);
 const f=await store.read({marker:payload.marker,fileId:a.fileId});assert.equal(f.base64,initial.base64);assert.equal(f.folderVerified,true);
 assert.equal((await store.find({marker:payload.marker})).fileId,a.fileId);
 const propsBefore=JSON.stringify([...values]);const d=await store.find({marker:payload.marker,diagnose:true});assert.deepEqual(d,{status:'found',fileId:a.fileId,diagnostic:{fence:'done',observation:'active'}});
 assert.deepEqual(await store.find({marker:'e'.repeat(64),diagnose:true}),{status:'unknown',diagnostic:{fence:'none',observation:'none'}});assert.equal(JSON.stringify([...values]),propsBefore);
 await assert.rejects(()=>store.create(payload));assert.equal(creates,1);
 await assert.rejects(()=>store.read({marker:'c'.repeat(64),fileId:a.fileId}));
 badAcl=true;await assert.rejects(()=>store.probe(),e=>e.receiptReason==='RECEIPT_SHARING');await assert.rejects(()=>store.create({...payload,marker:'c'.repeat(64)}));assert.equal(creates,1);badAcl=false;
 failAfterCreate=true;const unknown={...payload,marker:'d'.repeat(64)};await assert.rejects(()=>store.create(unknown));assert.equal(creates,2);failAfterCreate=false;
 assert.equal((await store.find({marker:unknown.marker})).status,'found');assert.equal((await store.find({marker:unknown.marker,diagnose:true})).diagnostic.fence,'unknown');await assert.rejects(()=>store.create(unknown));assert.equal(creates,2);
 redirectBad=true;const before=http.length;await assert.rejects(()=>store.probe());assert.equal(http.length,before+1);redirectBad=false;
 responseTamper=true;await assert.rejects(()=>store.probe());responseTamper=false;
 const target={marker:payload.marker,fileId:a.fileId,fileName:payload.fileName,mimeType:payload.mimeType,size:payload.size,sha256:payload.sha256};
 await assert.rejects(()=>store.trash({...target,marker:'e'.repeat(64)}));assert.equal(trashCalls,0);
 await assert.rejects(()=>store.trash({...target,sha256:'f'.repeat(64)}));assert.equal(trashCalls,0);
 canTrash=false;await assert.rejects(()=>store.trash(target));assert.equal(trashCalls,0);canTrash=true;
 badAcl=true;await assert.rejects(()=>store.trash(target));assert.equal(trashCalls,0);badAcl=false;
 assert.equal((await store.trash(target)).status,'trashed');assert.equal(trashCalls,1);
 await assert.rejects(()=>store.read({marker:target.marker,fileId:target.fileId}));
 assert.equal((await store.trashState(target)).status,'trashed');
 const diagTrash=await store.find({marker:target.marker,diagnose:true});assert.equal(diagTrash.status,'unknown');assert.equal(diagTrash.diagnostic.observation,'trashed');assert.equal(diagTrash.fileId,undefined);
 await assert.rejects(()=>store.trash(target));assert.equal(trashCalls,1);
 const unknownId=(await store.find({marker:unknown.marker})).fileId,other={...target,marker:unknown.marker,fileId:unknownId};
 loseTrash=true;await assert.rejects(()=>store.trash(other));loseTrash=false;
 assert.equal(trashCalls,2);assert.equal((await store.trashState(other)).status,'trashed');
 await assert.rejects(()=>store.trash(other));assert.equal(trashCalls,2);
 // Even a manual restore during the request's replay window cannot allow a second PATCH.
 files.get(target.fileId).trashed=false;await assert.rejects(()=>store.trash(target));assert.equal(trashCalls,2);
 const duplicate={...files.get(target.fileId),id:'FICTIONAL_DUPLICATE_00001'};files.set(duplicate.id,duplicate);assert.equal((await store.find({marker:target.marker,diagnose:true})).diagnostic.observation,'ambiguous');files.delete(duplicate.id);
 badAcl=true;await assert.rejects(()=>store.find({marker:target.marker,diagnose:true}));badAcl=false;
 // Real signed V2 route, using the same mocked Drive and actual GAS source.
 const legacyCount=creates,requestHash='9'.repeat(64),v2={...payload,marker:'RV2-'+'1'.repeat(64),requestHash},proofReq={marker:v2.marker,requestHash};
 assert.deepEqual(await store.probeV2(),{ready:true,protocol:2});
 assert.deepEqual(await store.observeV2(proofReq),{status:'unknown'});
 badAcl=true;const proof=await store.createV2(v2);badAcl=false;
 assert.equal(creates,legacyCount);assert.equal(proof.status,'not_saved');assert.equal(proof.reason,'RECEIPT_SHARING');
 assert.ok(await store.verifyNoSaveProof(proofReq,proof));assert.deepEqual(await store.observeV2(proofReq),proof);
 assert.equal(await store.verifyNoSaveProof(proofReq,{...proof,reason:'RECEIPT_TARGET'}),false);
 assert.equal(await store.verifyNoSaveProof({...proofReq,requestHash:'0'.repeat(64)},proof),false);
 assert.deepEqual(await store.createV2(v2),proof);assert.equal(creates,legacyCount);
 await assert.rejects(()=>store.create({...payload,marker:v2.marker}));
 await assert.rejects(()=>store.createV2({...v2,marker:payload.marker}));
 digestTarget=initial.base64;matchingDigests=0;
 const successful={...v2,marker:'RV2-'+'2'.repeat(64)},success=await store.createV2(successful);
 assert.equal(matchingDigests,2);digestTarget=''; // Request + readback; old code hashed the readback twice.
 assert.equal(creates,legacyCount+1);assert.equal(success.verifiedFile.marker,successful.marker);
 // Count actual Drive request waves, not mock wall time. Old read: 4+2+1+1+4, five waves.
 driveBatches=[];mediaSeen=false;const beforeRead=driveCalls;
 assert.equal((await store.read({marker:successful.marker,fileId:success.fileId})).base64,initial.base64);
 assert.equal(driveCalls-beforeRead,12);assert.deepEqual(driveBatches,[4,2,5]);
 for(const mode of ['file','folder','partial']){
  mediaSeen=false;afterMediaMode=mode;driveBatches=[];
  await assert.rejects(()=>store.read({marker:successful.marker,fileId:success.fileId}),e=>e.receiptReason==='RECEIPT_CHECK');
  assert.deepEqual(driveBatches,[4,2,5]);assert.equal(creates,legacyCount+1);
 }
 afterMediaMode='';mediaSeen=false;
 console.log('Receipt readback: same 12 Drive requests, 5 to 4 waves; after-media file/folder ACL drift and partial batch fail closed PASS');
 assert.equal((await store.find({marker:successful.marker,diagnose:true})).diagnostic.fence,'done');
 const storedReq={marker:successful.marker,requestHash},stored=await store.observeV2(storedReq);
 assert.equal(stored.status,'stored');assert.equal(stored.verifiedFile.fileId,success.fileId);assert.ok(await store.verifyStoredProof(storedReq,stored));assert.equal(await store.verifyStoredProof(storedReq,{...stored,meta:{...stored.meta,sha256:'e'.repeat(64)}}),false);
 assert.equal(await store.verifyStoredProof({...storedReq,requestHash:'f'.repeat(64)},stored),false);
 const dupe={...files.get(success.fileId),id:'FICTIONAL_DUPLICATE_V2_001',trashed:true};files.set(dupe.id,dupe);assert.deepEqual(await store.observeV2(storedReq),{status:'unknown'});files.delete(dupe.id);
 badAcl=true;await assert.rejects(()=>store.observeV2(storedReq));badAcl=false;
 await assert.rejects(()=>store.createV2(successful));
 const lost={...v2,marker:'RV2-'+'3'.repeat(64)};failAfterCreate=true;await assert.rejects(()=>store.createV2(lost));failAfterCreate=false;
 assert.equal(creates,legacyCount+2);const lostReq={marker:lost.marker,requestHash},lostStored=await store.observeV2(lostReq);assert.equal(lostStored.status,'stored');assert.ok(await store.verifyStoredProof(lostReq,lostStored));assert.equal(lostStored.verifiedFile.base64,initial.base64);
 assert.deepEqual(await store.observeV2({marker:'RV2-'+'8'.repeat(64),requestHash}),{status:'unknown'});
 const rawFence=values.get('receipt-claim-v2:'+lost.marker);values.set('receipt-claim-v2:'+lost.marker,JSON.stringify({...JSON.parse(rawFence),state:'reserved'}));assert.deepEqual(await store.observeV2(lostReq),{status:'unknown'});values.set('receipt-claim-v2:'+lost.marker,rawFence);
 assert.equal(creates,legacyCount+2);
 badAcl=true;await assert.rejects(()=>store.createV2(lost));badAcl=false;assert.equal(creates,legacyCount+2);
 const v2Trash={marker:successful.marker,fileId:success.fileId,fileName:successful.fileName,mimeType:successful.mimeType,size:successful.size,sha256:successful.sha256};
 assert.equal((await store.trash(v2Trash)).status,'trashed');assert.equal((await store.trashState(v2Trash)).status,'trashed');assert.deepEqual(await store.observeV2(storedReq),{status:'unknown'});
 responseTamper=true;await assert.rejects(()=>store.observeV2(proofReq));responseTamper=false;
 values.set('fictional-capacity','x'.repeat(300001));await assert.rejects(()=>store.createV2({...v2,marker:'RV2-'+'4'.repeat(64)}));values.delete('fictional-capacity');assert.equal(creates,legacyCount+2);
 const legacyClose={marker:'5'.repeat(64),requestHash:'6'.repeat(64)},beforeClose=creates;
 assert.deepEqual(await store.probeClose(),{ready:true,protocol:1,permanentFence:true});
 const closure=await store.closeLegacy(legacyClose);assert.equal(closure.status,'closed_unknown');assert.ok(await store.verifyLegacyCloseProof(legacyClose,closure));assert.equal(await store.verifyLegacyCloseProof({...legacyClose,requestHash:'7'.repeat(64)},closure),false);
 assert.deepEqual(await store.closeLegacy(legacyClose),closure);assert.equal((await store.find({marker:legacyClose.marker,diagnose:true})).diagnostic.fence,'closed');
 await assert.rejects(()=>store.create({...payload,marker:legacyClose.marker}));await assert.rejects(()=>store.closeLegacy({...legacyClose,requestHash:'7'.repeat(64)}));
 await assert.rejects(()=>store.closeLegacy({marker:successful.marker,requestHash}));await assert.rejects(()=>store.closeLegacy({marker:target.marker,requestHash}));
 const late={...files.get(success.fileId),id:'FICTIONAL_LATE_LEGACY_001',marker:legacyClose.marker,appProperties:{zs_receipt_marker:legacyClose.marker},trashed:false};files.set(late.id,late);
 await assert.rejects(()=>store.closeLegacy(legacyClose));await assert.rejects(()=>store.create({...payload,marker:legacyClose.marker}));files.delete(late.id);
 assert.equal(creates,beforeClose);
 const corrupt={...v2,marker:'RV2-'+'6'.repeat(64)};corruptReadback=true;
 await assert.rejects(()=>store.createV2(corrupt));corruptReadback=false;
 assert.equal(creates,beforeClose+1);
 assert.equal(JSON.parse(values.get('receipt-claim-v2:'+corrupt.marker)).state,'started');
 await assert.rejects(()=>store.createV2(corrupt));assert.equal(creates,beforeClose+1);
 console.log('Receipt create readback: 3 to 2 full-file SHA computations, equal-size corruption rejects, no replay PASS');
 console.log('Receipt legacy explicit close: permanent replay fence, signed distinct terminal, late file remains protected PASS');
 assert.equal(locked,false);
 console.log('Receipt V2 positive stored proof: completed/lost create, signature, duplicate including trash, ACL, reserved/missing/trashed, zero replay PASS');
 console.log('Receipt V2 signed GAS: pre-POST rejection, proof re-observe, legacy exclusion, success/read/trash, unknown no replay, capacity guard PASS');
 console.log('Receipt Worker -> signed isolated GAS -> Drive API request/response mock: PASS; no real external I/O');
})().catch(e=>{console.error(e);process.exitCode=1;});
