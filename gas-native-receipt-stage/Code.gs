/**
 * Standalone native-stage receipt helper. Not part of the existing GAS project.
 * Configure only this new project; no SpreadsheetApp, no LINE, no ACL writes.
 */
var ZS_STAGE_RECEIPT_PARENT_='1Tmbwpyh94jTdq2xnVe2Qd8hDZk94fkI0';
var ZS_STAGE_RECEIPT_FOLDER_='1iYG1uPyYp5MbZ5Ju4kuszFH-gDDBJy-s';
var ZS_RECEIPT_PREFIX_='receipt-claim-v1:';
// The provisioning job substitutes a public SHA-256 commitment, never the key.
var ZS_RECEIPT_BOOTSTRAP_COMMITMENT_='__RECEIPT_BOOTSTRAP_COMMITMENT__';
function receiptFail_(reason){throw Error('receipt_store_unavailable'+(reason?': '+reason:''));}
function receiptHex_(bytes){return bytes.map(function(x){return ('0'+(x&255).toString(16)).slice(-2);}).join('');}
function receiptSha_(bytes){return receiptHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes));}
function receiptMac_(key,domain,body){return receiptHex_(Utilities.computeHmacSha256Signature(domain+'\n'+body,key,Utilities.Charset.UTF_8));}
function receiptHexOk_(x){return typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);}
function receiptSame_(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;var n=0;for(var i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;}
function receiptId_(x){return typeof x==='string'&&/^[A-Za-z0-9_-]{15,150}$/.test(x);}
function receiptExact_(x,keys){if(!x||Array.isArray(x)||typeof x!=='object'||Object.keys(x).length!==keys.length||keys.some(function(k){return !Object.prototype.hasOwnProperty.call(x,k);}))receiptFail_();}
function receiptProps_(){var p=PropertiesService.getScriptProperties(),k=p.getProperty('ZS_RECEIPT_KEY');if(p.getProperty('ZS_RECEIPT_STAGE')!=='native-stage-receipt-v1'||!receiptHexOk_(k))receiptFail_();return {p:p,key:k};}
function receiptDrive_(path,method,payload,contentType){
 var opt={method:method||'get',headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},muteHttpExceptions:true,followRedirects:false};
 if(payload!==undefined){opt.payload=payload;opt.contentType=contentType;}
 var r=UrlFetchApp.fetch('https://www.googleapis.com/'+path,opt);
 if(r.getResponseCode()!==200&&r.getResponseCode()!==201)receiptFail_();return r;
}
function receiptJson_(path){return JSON.parse(receiptDrive_(path).getContentText());}
// Only fixed Drive GET paths produced by the existing folder/file guards.
function receiptParallel_(paths){
 var token=ScriptApp.getOAuthToken();
 var responses=UrlFetchApp.fetchAll(paths.map(function(path){return {url:'https://www.googleapis.com/'+path,method:'get',headers:{Authorization:'Bearer '+token},muteHttpExceptions:true,followRedirects:false};}));
 if(!Array.isArray(responses)||responses.length!==paths.length||responses.some(function(r){return r.getResponseCode()!==200;}))receiptFail_('PARALLEL_READ');
 return responses.map(function(r){return JSON.parse(r.getContentText());});
}
function receiptAclPath_(id){return 'drive/v3/files/'+id+'/permissions?fields=nextPageToken,permissions(id,type,role,allowFileDiscovery,deleted)&pageSize=100';}
function receiptAcl_(id){
 return receiptAclValue_(receiptJson_(receiptAclPath_(id)));
}
function receiptAclValue_(a){
 if(a.nextPageToken||!Array.isArray(a.permissions)||a.permissions.length!==3)receiptFail_('ACL_COUNT');
 var p=a.permissions;if(p.some(function(x){return typeof x.id!=='string'||!x.id||x.deleted===true;})||new Set(p.map(function(x){return x.id;})).size!==3)receiptFail_('ACL_ID');
 if(p.filter(function(x){return x.type==='anyone'&&x.role==='reader'&&x.allowFileDiscovery===false;}).length!==1||
 p.filter(function(x){return x.type==='user'&&x.role==='owner';}).length!==1||
 p.filter(function(x){return x.type==='user'&&x.role==='writer';}).length!==1)receiptFail_('ACL_ROLE');
 return JSON.stringify(p.map(function(x){return [x.id,x.type,x.role,x.allowFileDiscovery===true];}).sort(function(a,b){return a[0].localeCompare(b[0]);}));
}
// Compare principals separately from ownership. My Drive allows a child
// folder or new file to be owned by the other already-authorized account.
// Every resource still requires exactly one owner, one writer and one
// non-discoverable anyone-reader, with no extra principal.
function receiptAclPrincipals_(acl){return JSON.stringify(JSON.parse(acl).map(function(x){return [x[0],x[1]];}));}
function receiptFolder_(p,initialize){
 var v=receiptParallel_(['drive/v3/files/'+ZS_STAGE_RECEIPT_FOLDER_+'?fields=id,mimeType,parents,trashed,capabilities(canAddChildren)','drive/v3/files/'+ZS_STAGE_RECEIPT_PARENT_+'?fields=id,mimeType,trashed',receiptAclPath_(ZS_STAGE_RECEIPT_FOLDER_),receiptAclPath_(ZS_STAGE_RECEIPT_PARENT_)]),f=v[0];
 if(f.id!==ZS_STAGE_RECEIPT_FOLDER_||f.mimeType!=='application/vnd.google-apps.folder'||f.trashed!==false||JSON.stringify(f.parents)!==JSON.stringify([ZS_STAGE_RECEIPT_PARENT_])||f.capabilities?.canAddChildren!==true)receiptFail_();
 var parent=v[1];
 if(parent.id!==ZS_STAGE_RECEIPT_PARENT_||parent.mimeType!=='application/vnd.google-apps.folder'||parent.trashed!==false)receiptFail_();
 var a=receiptAclValue_(v[2]),b=receiptAclValue_(v[3]);
 if(receiptAclPrincipals_(a)!==receiptAclPrincipals_(b))receiptFail_('ACL_PRINCIPALS');
 // Pin both full role assignments independently; no silent re-baselining.
 var fingerprint=receiptSha_(Utilities.newBlob(JSON.stringify([b,a])).getBytes()),old=p.getProperty('ZS_RECEIPT_ACL_SHA256');
 if(initialize&&old===null)p.setProperty('ZS_RECEIPT_ACL_SHA256',fingerprint);
 else if(!receiptSame_(old,fingerprint))receiptFail_('ACL_CHANGED');
 return {acl:a,principals:receiptAclPrincipals_(a),fingerprint:fingerprint};
}
// Run once as owner after the isolated project is created. This is not an HTTP
// route and cannot change any Drive file or sharing setting.
function authorizeNativeReceiptStage(){
 if(!receiptHexOk_(ZS_RECEIPT_BOOTSTRAP_COMMITMENT_))receiptFail_();
 var p=PropertiesService.getScriptProperties(),lock=LockService.getScriptLock();if(!lock.tryLock(5000))receiptFail_();
 try{
  var old=p.getProperty('ZS_RECEIPT_STAGE');
  if(old!==null&&old!=='native-stage-receipt-v1')receiptFail_();
  receiptFolder_(p,true);p.setProperty('ZS_RECEIPT_STAGE','native-stage-receipt-v1');
  console.log('Receipt storage permission and folder verified');
  return 'Receipt storage permission and folder verified';
 }finally{lock.releaseLock();}
}
function receiptBootstrap_(env){
 receiptExact_(env,['bootstrapKey','nonce']);
 if(!receiptHexOk_(env.bootstrapKey)||!receiptHexOk_(env.nonce)||!receiptHexOk_(ZS_RECEIPT_BOOTSTRAP_COMMITMENT_)||
 !receiptSame_(receiptSha_(Utilities.newBlob('zs-receipt-bootstrap-v1\n'+env.bootstrapKey).getBytes()),ZS_RECEIPT_BOOTSTRAP_COMMITMENT_))return receiptDenied_();
 var p=PropertiesService.getScriptProperties(),lock=LockService.getScriptLock();
 if(!lock.tryLock(5000))return receiptDenied_();
 try{
  if(p.getProperty('ZS_RECEIPT_STAGE')!=='native-stage-receipt-v1')return receiptDenied_();
  receiptFolder_(p,false);
  var old=p.getProperty('ZS_RECEIPT_KEY');
  if(old!==null&&!receiptSame_(old,env.bootstrapKey))return receiptDenied_();
  if(old===null)p.setProperty('ZS_RECEIPT_KEY',env.bootstrapKey);
  return receiptResponse_(env.bootstrapKey,env.nonce,'bootstrap',true,{ready:true});
 }finally{lock.releaseLock();}
}
function receiptMeta_(v){
 var ext={'application/pdf':/\.pdf$/i,'image/png':/\.png$/i,'image/jpeg':/\.jpe?g$/i,'image/webp':/\.webp$/i};
 if(typeof v.fileName!=='string'||v.fileName.length>90||!/^[\w.\-\u3040-\u30ff\u3400-\u9fff]+$/.test(v.fileName)||!Object.prototype.hasOwnProperty.call(ext,v.mimeType)||!ext[v.mimeType].test(v.fileName)||typeof v.base64!=='string'||v.base64.length<8||v.base64.length>2000000||!/^[A-Za-z0-9+/]+={0,2}$/.test(v.base64))receiptFail_();
 var bytes=Utilities.base64Decode(v.base64),h=bytes.slice(0,12).map(function(x){return x&255;});
 if(bytes.length<5||bytes.length>1500000||Utilities.base64Encode(bytes)!==v.base64||!((v.mimeType==='application/pdf'&&h.slice(0,5).join(',')==='37,80,68,70,45')||(v.mimeType==='image/png'&&h.slice(0,4).join(',')==='137,80,78,71')||(v.mimeType==='image/jpeg'&&h.slice(0,3).join(',')==='255,216,255')||(v.mimeType==='image/webp'&&h.slice(0,4).join(',')==='82,73,70,70'&&h.slice(8,12).join(',')==='87,69,66,80')))receiptFail_();
 return {bytes:bytes,size:bytes.length,sha256:receiptSha_(bytes)};
}
function receiptFind_(marker){
 if(!receiptHexOk_(marker))receiptFail_();
 var filter="'"+ZS_STAGE_RECEIPT_FOLDER_+"' in parents and trashed=false and appProperties has { key='zs_receipt_marker' and value='"+marker+"' }";
 var a=receiptJson_('drive/v3/files?fields=nextPageToken,files(id)&pageSize=2&q='+encodeURIComponent(filter));
 if(!Array.isArray(a.files)||a.nextPageToken||a.files.length>1||a.files.some(function(x){return !receiptId_(x.id);}))receiptFail_();
 return a.files.length?a.files[0].id:null;
}
function receiptRead_(p,marker,id,trashed){
 trashed=trashed===true;
 if(!receiptHexOk_(marker)||!receiptId_(id))receiptFail_();
 var a=receiptFolder_(p,false),v1=receiptParallel_(['drive/v3/files/'+id+'?fields=id,name,mimeType,size,parents,trashed,appProperties',receiptAclPath_(id)]),m=v1[0];
 if(m.id!==id||m.trashed!==trashed||JSON.stringify(m.parents)!==JSON.stringify([ZS_STAGE_RECEIPT_FOLDER_])||m.appProperties?.zs_receipt_marker!==marker||!/^\d{1,7}$/.test(m.size||'')||Number(m.size)>1500000 )receiptFail_('FILE_METADATA');
 var fileAcl=receiptAclValue_(v1[1]);
 if(receiptAclPrincipals_(fileAcl)!==a.principals)receiptFail_('FILE_ACL_PRINCIPALS');
 var bytes=receiptDrive_('drive/v3/files/'+id+'?alt=media').getContent(),base64=Utilities.base64Encode(bytes);
 var result={fileId:id,marker:marker,folderVerified:true,fileName:m.name,mimeType:m.mimeType,base64:base64};
 var v=receiptMeta_(result);if(v.size!==Number(m.size)||receiptAcl_(id)!==fileAcl||receiptFolder_(p,false).fingerprint!==a.fingerprint)receiptFail_('FILE_OR_FOLDER_CHANGED');
 return result;
}
function receiptCreate_(p,v,at){
 receiptExact_(v,['marker','fileName','mimeType','size','sha256','base64']);
 if(!receiptHexOk_(v.marker)||!receiptHexOk_(v.sha256))receiptFail_();
 var m=receiptMeta_(v);if(m.size!==v.size||m.sha256!==v.sha256)receiptFail_();
 var lock=LockService.getScriptLock();if(!lock.tryLock(5000))receiptFail_();
 try{
  receiptFolder_(p,false);
  // Keep uncertain claims forever; completed short-window replay fences can
  // expire only after any signed request is outside its acceptance window.
  var props=p.getProperties(),now=Math.floor(Date.now()/1000);
  Object.keys(props).forEach(function(k){if(k.indexOf(ZS_RECEIPT_PREFIX_)===0&&/^done:\d+$/.test(props[k])&&Number(props[k].slice(5))+300<now)p.deleteProperty(k);});
  var claim=ZS_RECEIPT_PREFIX_+v.marker;
  if(p.getProperty(claim)!==null||receiptFind_(v.marker)!==null)receiptFail_();
  p.setProperty(claim,'unknown');
  var boundary='zs_receipt_'+Utilities.getUuid().replace(/-/g,'');
  var metadata={name:v.fileName,mimeType:v.mimeType,parents:[ZS_STAGE_RECEIPT_FOLDER_],appProperties:{zs_receipt_marker:v.marker}};
  var start='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: '+v.mimeType+'\r\n\r\n';
  var bytes=Utilities.newBlob(start).getBytes().concat(m.bytes,Utilities.newBlob('\r\n--'+boundary+'--\r\n').getBytes());
  // One create only. No retry, ACL update, deletion or replacement in this route.
  var out=JSON.parse(receiptDrive_('upload/drive/v3/files?uploadType=multipart&fields=id','post',bytes,'multipart/related; boundary='+boundary).getContentText());
  if(!receiptId_(out.id))receiptFail_();
  var check=receiptRead_(p,v.marker,out.id),actual=receiptMeta_(check);
  if(actual.sha256!==v.sha256||actual.size!==v.size||check.fileName!==v.fileName||check.mimeType!==v.mimeType)receiptFail_();
  p.setProperty(claim,'done:'+Math.floor(Date.now()/1000));
  // Return the actual re-read bytes in the signed response. The Worker
  // independently hashes them before its D1 CAS. Older Workers ignore
  // this extra field; no security check is removed.
  return {fileId:out.id,verifiedFile:check};
 }finally{lock.releaseLock();}
}
// The new actions are intentionally separate from normal receipt uploads.
// Do not deploy until the Worker/D1 disposal evidence has been installed.
function receiptTrashPayload_(v){
 receiptExact_(v,['marker','fileId','fileName','mimeType','size','sha256']);
 if(!receiptHexOk_(v.marker)||!receiptId_(v.fileId)||!receiptHexOk_(v.sha256)||!Number.isSafeInteger(v.size)||v.size<5||v.size>1500000)receiptFail_();
}
function receiptTrashObservation_(p,v,trashed){
 var f=receiptRead_(p,v.marker,v.fileId,trashed),m=receiptMeta_(f);
 if(m.sha256!==v.sha256||m.size!==v.size||f.fileName!==v.fileName||f.mimeType!==v.mimeType)receiptFail_('TRASH_FILE_MISMATCH');
 return {status:trashed?'trashed':'active',fileId:f.fileId,marker:f.marker,folderVerified:true,fileName:f.fileName,mimeType:f.mimeType,size:m.size,sha256:m.sha256};
}
function receiptTrashCheck_(p,v){
 receiptTrashPayload_(v);
 var verified=receiptTrashObservation_(p,v,false),cap=receiptJson_('drive/v3/files/'+v.fileId+'?fields=id,trashed,parents,appProperties,capabilities(canTrash)');
 if(cap.id!==v.fileId||cap.trashed!==false||cap.appProperties?.zs_receipt_marker!==v.marker||JSON.stringify(cap.parents)!==JSON.stringify([ZS_STAGE_RECEIPT_FOLDER_])||cap.capabilities?.canTrash!==true)receiptFail_('TRASH_PERMISSION');
 return verified;
}
function receiptTrash_(p,v){
 receiptTrashPayload_(v);
 var lock=LockService.getScriptLock();if(!lock.tryLock(5000))receiptFail_();
 try{
  receiptTrashCheck_(p,v);
  var id=v.fileId,path='drive/v3/files/'+id;
  // Durable replay fence before exactly one PATCH. No ACL writes, permanent
  // deletion, or retry after an ambiguous result. Expire successful fences
  // only after the signed HTTP request can no longer be accepted.
  var prefix='receipt-trash-v1:',props=p.getProperties(),now=Math.floor(Date.now()/1000),claim=prefix+v.marker;
  Object.keys(props).forEach(function(k){if(k.indexOf(prefix)===0&&/^done:\d+$/.test(props[k])&&Number(props[k].slice(5))+300<now)p.deleteProperty(k);});
  if(p.getProperty(claim)!==null)receiptFail_();p.setProperty(claim,'unknown');
  var changed=JSON.parse(receiptDrive_(path+'?fields=id,trashed','patch',JSON.stringify({trashed:true}),'application/json').getContentText());
  if(changed.id!==id||changed.trashed!==true)receiptFail_('TRASH_RESULT');
  var result=receiptTrashObservation_(p,v,true);
  p.setProperty(claim,'done:'+Math.floor(Date.now()/1000));return result;
 }finally{lock.releaseLock();}
}
function receiptResponse_(key,nonce,action,ok,data){
 var body=JSON.stringify({v:1,nonce:nonce,action:action,ok:ok,data:data});
 return ContentService.createTextOutput(JSON.stringify({body:body,mac:receiptMac_(key,'zs-receipt-response-v1',body)})).setMimeType(ContentService.MimeType.JSON);
}
function receiptDenied_(){return ContentService.createTextOutput('{"ok":false}').setMimeType(ContentService.MimeType.JSON);}
function doGet(){return receiptDenied_();}
function doPost(e){
 var c,b;
 try{
  if(!e?.postData||typeof e.postData.contents!=='string'||e.postData.contents.length>4200000)receiptFail_();
  var env=JSON.parse(e.postData.contents);
  if(env&&Object.prototype.hasOwnProperty.call(env,'bootstrapKey'))return receiptBootstrap_(env);
  c=receiptProps_();receiptExact_(env,['body','mac']);
  if(typeof env.body!=='string'||!receiptHexOk_(env.mac)||!receiptSame_(env.mac,receiptMac_(c.key,'zs-receipt-request-v1',env.body)))receiptFail_();
  b=JSON.parse(env.body);receiptExact_(b,['v','action','at','nonce','payload']);
  if(b.v!==1||!Number.isSafeInteger(b.at)||Math.abs(Math.floor(Date.now()/1000)-b.at)>60||!receiptHexOk_(b.nonce)||['probe','create','read','find','trash-check','trash','trash-state'].indexOf(b.action)<0)receiptFail_();
 }catch(_){return receiptDenied_();}
 try{
  var out;
  if(b.action==='probe'){receiptExact_(b.payload,[]);receiptFolder_(c.p,false);out={ready:true,storage:'approved-receipt-folder',revision:'receipt-management-v3',trashSupported:true};}
  else if(b.action==='create')out=receiptCreate_(c.p,b.payload,b.at);
  else if(b.action==='trash-check')out=receiptTrashCheck_(c.p,b.payload);
  else if(b.action==='trash')out=receiptTrash_(c.p,b.payload);
  else if(b.action==='trash-state'){receiptTrashPayload_(b.payload);out=receiptTrashObservation_(c.p,b.payload,true);}
  else if(b.action==='read'){receiptExact_(b.payload,['marker','fileId']);out=receiptRead_(c.p,b.payload.marker,b.payload.fileId);}
  else{receiptExact_(b.payload,['marker']);receiptFolder_(c.p,false);var id=receiptFind_(b.payload.marker);out=id?{status:'found',fileId:id}:{status:'unknown'};}
  return receiptResponse_(c.key,b.nonce,b.action,true,out);
 }catch(_){return receiptResponse_(c.key,b.nonce,b.action,false,{});}
}
