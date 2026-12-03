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
// BEGIN STAGE ACL
// Current ACL policy: no historical membership/count pin; only custody owners are pinned.
// The one-time migration proves the old owner pair from the existing immutable ACL digest.
function receiptAclPath_(id,token){return 'drive/v3/files/'+id+'/permissions?fields=nextPageToken,permissions(id,type,role,allowFileDiscovery,deleted,pendingOwner)&pageSize=100'+(token?'&pageToken='+encodeURIComponent(token):'');}
function receiptAcl_(id){return receiptAclPages_(id,receiptJson_(receiptAclPath_(id)));}
function receiptAclPages_(id,a){
 var all=[],seen=new Set();
 for(var n=0;n<10;n++){
  if(!a||!Array.isArray(a.permissions)||a.permissions.length>100)receiptFail_('ACL_UNVERIFIED');
  all=all.concat(a.permissions);
  if(a.nextPageToken===undefined||a.nextPageToken===null||a.nextPageToken==='')return receiptAclValue_({permissions:all});
  var t=a.nextPageToken;if(typeof t!=='string'||t.length>2048||seen.has(t)||n===9)receiptFail_('ACL_UNVERIFIED');
  seen.add(t);a=receiptJson_(receiptAclPath_(id,t));
 }
 receiptFail_('ACL_UNVERIFIED');
}
function receiptAclValue_(a){
 if(!a||a.nextPageToken||!Array.isArray(a.permissions))receiptFail_('ACL_UNVERIFIED');
 var p=a.permissions,ids=new Set(),owners=0,links=0;
 p.forEach(function(x){
  if(!x||typeof x.id!=='string'||!x.id||ids.has(x.id)||x.deleted===true||x.pendingOwner===true)receiptFail_('ACL_POLICY');
  ids.add(x.id);
  if(x.type==='user'&&['owner','writer','reader'].indexOf(x.role)>=0&&x.allowFileDiscovery!==true){if(x.role==='owner')owners++;}
  else if(x.type==='anyone'&&x.role==='reader'&&x.allowFileDiscovery===false)links++;
  else receiptFail_('ACL_POLICY');
 });
 if(owners!==1||links>1)receiptFail_('ACL_POLICY');
 return JSON.stringify(p.map(function(x){return [x.id,x.type,x.role,x.allowFileDiscovery===true];}).sort(function(a,b){return a[0].localeCompare(b[0]);}));
}
function receiptOwner_(acl){return JSON.parse(acl).find(function(x){return x[1]==='user'&&x[2]==='owner';})[0];}
function receiptAclFingerprint_(parent,child){return receiptSha_(Utilities.newBlob(JSON.stringify([parent,child])).getBytes());}
function receiptLegacyAcl_(owner,writer,link){return JSON.stringify([[owner,'user','owner',false],[writer,'user','writer',false],[link,'anyone','reader',false]].sort(function(a,b){return a[0].localeCompare(b[0]);}));}
function receiptOwnerPin_(p,parent,child,initialize){
 var parentOwner=receiptOwner_(parent),folderOwner=receiptOwner_(child),raw=p.getProperty('ZS_RECEIPT_OWNER_PIN_V2'),pin;
 if(raw===null){
  var old=p.getProperty('ZS_RECEIPT_ACL_SHA256'),members=JSON.parse(parent).concat(JSON.parse(child)),users=[...new Set(members.filter(function(x){return x[1]==='user';}).map(function(x){return x[0];}))],links=[...new Set(members.filter(function(x){return x[1]==='anyone';}).map(function(x){return x[0];}))],matches=[];
  if(receiptHexOk_(old)){
   // Reconstruct only the historic two-user/one-link shape; never accept an arbitrary new baseline.
   var peers=parentOwner===folderOwner?users.filter(function(x){return x!==parentOwner;}):[folderOwner];
   if(peers.length>200)receiptFail_('ACL_UNVERIFIED');
   peers.forEach(function(peer){links.forEach(function(link){
    var other=parentOwner===folderOwner?peer:parentOwner;
    if(receiptSame_(old,receiptAclFingerprint_(receiptLegacyAcl_(parentOwner,peer,link),receiptLegacyAcl_(folderOwner,other,link))))matches.push([...new Set([parentOwner,peer])].sort());
   });});
   if(matches.length!==1)receiptFail_('OWNER_ACCOUNT');
   pin={parent:parentOwner,folder:folderOwner,fileOwners:matches[0]};
  }else if(initialize&&old===null&&p.getProperty('ZS_RECEIPT_STAGE')===null&&p.getProperty('ZS_RECEIPT_KEY')===null){
   pin={parent:parentOwner,folder:folderOwner,fileOwners:[...new Set([parentOwner,folderOwner])].sort()};
  }else receiptFail_('OWNER_ACCOUNT');
  // Deterministic migration from the old digest, not from the newly added writers.
  p.setProperty('ZS_RECEIPT_OWNER_PIN_V2',JSON.stringify(pin));
 }else{try{pin=JSON.parse(raw);}catch(_){receiptFail_('OWNER_ACCOUNT');}}
 if(!pin||pin.parent!==parentOwner||pin.folder!==folderOwner||!Array.isArray(pin.fileOwners)||pin.fileOwners.length<1||pin.fileOwners.length>2||new Set(pin.fileOwners).size!==pin.fileOwners.length||pin.fileOwners.some(function(x){return typeof x!=='string'||!x;})||pin.fileOwners.indexOf(parentOwner)<0||pin.fileOwners.indexOf(folderOwner)<0)receiptFail_('OWNER_ACCOUNT');
 return pin.fileOwners;
}
function receiptFolderPaths_(){
 return ['drive/v3/files/'+ZS_STAGE_RECEIPT_FOLDER_+'?fields=id,mimeType,parents,trashed,capabilities(canAddChildren)','drive/v3/files/'+ZS_STAGE_RECEIPT_PARENT_+'?fields=id,mimeType,trashed',receiptAclPath_(ZS_STAGE_RECEIPT_FOLDER_),receiptAclPath_(ZS_STAGE_RECEIPT_PARENT_)];
}
function receiptFolder_(p,initialize,writeRequired){
 return receiptFolderSnapshot_(p,initialize,writeRequired,receiptParallel_(receiptFolderPaths_()));
}
function receiptFolderSnapshot_(p,initialize,writeRequired,v){
 var f=v[0],parent=v[1];
 if(!f||f.id!==ZS_STAGE_RECEIPT_FOLDER_||f.mimeType!=='application/vnd.google-apps.folder'||f.trashed!==false||JSON.stringify(f.parents)!==JSON.stringify([ZS_STAGE_RECEIPT_PARENT_])||!parent||parent.id!==ZS_STAGE_RECEIPT_PARENT_||parent.mimeType!=='application/vnd.google-apps.folder'||parent.trashed!==false)receiptFail_('FOLDER_TARGET');
 if(writeRequired!==false&&f.capabilities?.canAddChildren!==true)receiptFail_('FOLDER_PERMISSION');
 var a=receiptAclPages_(ZS_STAGE_RECEIPT_FOLDER_,v[2]),b=receiptAclPages_(ZS_STAGE_RECEIPT_PARENT_,v[3]),owners=receiptOwnerPin_(p,b,a,initialize);
 return {acl:a,owners:owners,fingerprint:receiptAclFingerprint_(b,a)};
}
function receiptFilePolicy_(folder,fileAcl){
 var f=JSON.parse(fileAcl),allowed=new Map(JSON.parse(folder.acl).map(function(x){return [x[0],x];}));
 if(folder.owners.indexOf(receiptOwner_(fileAcl))<0)receiptFail_('OWNER_ACCOUNT');
 // A file may be more restricted, but must not expose a new principal or
 // elevate a reader. Owner/writer permutation for the two historic custodians is permitted.
 f.forEach(function(x){
  var a=allowed.get(x[0]);if(!a||a[1]!==x[1]||(a[2]==='reader'&&x[2]!=='reader'))receiptFail_('ACL_POLICY');
 });
}
function receiptFailureData_(e){
 var reasons={'ACL_POLICY':'RECEIPT_SHARING','OWNER_ACCOUNT':'RECEIPT_SHARING','FOLDER_TARGET':'RECEIPT_TARGET','FILE_METADATA':'RECEIPT_TARGET','FOLDER_PERMISSION':'RECEIPT_PERMISSION','TRASH_PERMISSION':'RECEIPT_PERMISSION','FILE_PERMISSION':'RECEIPT_PERMISSION','ACL_UNVERIFIED':'RECEIPT_CHECK','PARALLEL_READ':'RECEIPT_CHECK','FILE_OR_FOLDER_CHANGED':'RECEIPT_CHECK'};
 var m=/^receipt_store_unavailable: ([A-Z_]+)$/.exec(e?.message||'');
 return m&&Object.prototype.hasOwnProperty.call(reasons,m[1])?{reason:reasons[m[1]]}:{};
}
// END STAGE ACL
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
// BEGIN STAGE RECOVERY DIAGNOSTIC
// Read only, exact marker and approved folder. A missing/expired fence or an
// empty search is NOT evidence that an external write never occurred.
// Caller holds the script lock and independently checks folder/fence stability.
function receiptMarkerInventory_(marker){
 var filter="'"+ZS_STAGE_RECEIPT_FOLDER_+"' in parents and appProperties has { key='zs_receipt_marker' and value='"+marker+"' }";
 var a=receiptJson_('drive/v3/files?fields=nextPageToken,incompleteSearch,files(id,trashed,parents,appProperties)&pageSize=2&q='+encodeURIComponent(filter));
 if(!Array.isArray(a.files)||a.files.length>2||a.incompleteSearch===true||a.incompleteSearch!==undefined&&a.incompleteSearch!==false||a.files.some(function(x){return !receiptId_(x.id)||typeof x.trashed!=='boolean'||JSON.stringify(x.parents)!==JSON.stringify([ZS_STAGE_RECEIPT_FOLDER_])||x.appProperties?.zs_receipt_marker!==marker;}))receiptFail_('FILE_METADATA');
 var observation=a.nextPageToken||a.files.length>1?'ambiguous':a.files.length===0?'none':a.files[0].trashed?'trashed':'active';
 return {observation:observation,...(observation==='active'?{fileId:a.files[0].id}:{})};
}
function receiptDiagnostic_(p,marker){
 if(!receiptMarkerOk_(marker))receiptFail_();
 var lock=LockService.getScriptLock();if(!lock.tryLock(5000))receiptFail_();
 try{
  var before=receiptFolder_(p,false,false),k=receiptV2Marker_(marker)?receiptV2Key_(marker):ZS_RECEIPT_PREFIX_+marker,raw=p.getProperty(k);
  var fence=raw===null?'none':raw==='unknown'?'unknown':/^done:\d+$/.test(raw)?'done':/^closed:[a-f0-9]{64}$/.test(raw)?'closed':'unrecognized';
  if(receiptV2Marker_(marker)&&raw!==null){try{var state=JSON.parse(raw).state;fence=state==='done'?'done':['reserved','started','rejected'].indexOf(state)>=0?'unknown':'unrecognized';}catch(_){}}
  var observed=receiptMarkerInventory_(marker);
  if(p.getProperty(k)!==raw||receiptFolder_(p,false,false).fingerprint!==before.fingerprint)receiptFail_('FILE_OR_FOLDER_CHANGED');
  return {status:observed.observation==='active'?'found':'unknown',diagnostic:{fence:fence,observation:observed.observation},...(observed.observation==='active'?{fileId:observed.fileId}:{})};
 }finally{lock.releaseLock();}
}
// END STAGE RECOVERY DIAGNOSTIC
function receiptFind_(marker){
 if(!receiptMarkerOk_(marker))receiptFail_();
 var filter="'"+ZS_STAGE_RECEIPT_FOLDER_+"' in parents and trashed=false and appProperties has { key='zs_receipt_marker' and value='"+marker+"' }";
 var a=receiptJson_('drive/v3/files?fields=nextPageToken,files(id)&pageSize=2&q='+encodeURIComponent(filter));
 if(!Array.isArray(a.files)||a.nextPageToken||a.files.length>1||a.files.some(function(x){return !receiptId_(x.id);}))receiptFail_();
 return a.files.length?a.files[0].id:null;
}
// BEGIN STAGE READ
function receiptRead_(p,marker,id,trashed,expected){
 trashed=trashed===true;
 if(!receiptMarkerOk_(marker)||!receiptId_(id))receiptFail_();
 var a=receiptFolder_(p,false,false),v1=receiptParallel_(['drive/v3/files/'+id+'?fields=id,name,mimeType,size,parents,trashed,appProperties,capabilities(canDownload)',receiptAclPath_(id)]),m=v1[0];
 if(!m||m.id!==id||m.trashed!==trashed||JSON.stringify(m.parents)!==JSON.stringify([ZS_STAGE_RECEIPT_FOLDER_])||m.appProperties?.zs_receipt_marker!==marker||!/^\d{1,7}$/.test(m.size||'')||Number(m.size)>1500000)receiptFail_('FILE_METADATA');
 if(m.capabilities?.canDownload!==true)receiptFail_('FILE_PERMISSION');
 var fileAcl=receiptAclPages_(id,v1[1]);receiptFilePolicy_(a,fileAcl);
 var bytes=receiptDrive_('drive/v3/files/'+id+'?alt=media').getContent(),base64=Utilities.base64Encode(bytes);
 var result={fileId:id,marker:marker,folderVerified:true,fileName:m.name,mimeType:m.mimeType,base64:base64};
 var v=receiptMeta_(result);if(v.size!==Number(m.size))receiptFail_('FILE_OR_FOLDER_CHANGED');
 // Both final ACL snapshots are independent reads after the media download.
 // Preserve all fields, pagination, ownership and before/after comparisons.
 var final=receiptParallel_([receiptAclPath_(id)].concat(receiptFolderPaths_()));
 if(receiptAclPages_(id,final[0])!==fileAcl||receiptFolderSnapshot_(p,false,false,final.slice(1)).fingerprint!==a.fingerprint)receiptFail_('FILE_OR_FOLDER_CHANGED');
 // Internal create caller supplies the already validated request metadata.
 // Reuse this readback's SHA rather than decoding and hashing the same bytes again.
 if(expected&&(v.sha256!==expected.sha256||v.size!==expected.size||result.fileName!==expected.fileName||result.mimeType!==expected.mimeType))receiptFail_();
 return result;
}
// END STAGE READ
// BEGIN STAGE RECOVERY V2
function receiptWriteStage_(p,v,m){
  var boundary='zs_receipt_'+Utilities.getUuid().replace(/-/g,'');
  var metadata={name:v.fileName,mimeType:v.mimeType,parents:[ZS_STAGE_RECEIPT_FOLDER_],appProperties:{zs_receipt_marker:v.marker}};
  var start='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: '+v.mimeType+'\r\n\r\n';
  var bytes=Utilities.newBlob(start).getBytes().concat(m.bytes,Utilities.newBlob('\r\n--'+boundary+'--\r\n').getBytes());
  // One create only. No retry, ACL update, deletion or replacement in this route.
  var out=JSON.parse(receiptDrive_('upload/drive/v3/files?uploadType=multipart&fields=id','post',bytes,'multipart/related; boundary='+boundary).getContentText());
  if(!receiptId_(out.id))receiptFail_();
  var check=receiptRead_(p,v.marker,out.id,false,v);
  return {fileId:out.id,verifiedFile:check};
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
  var result=receiptWriteStage_(p,v,m);
  p.setProperty(claim,'done:'+Math.floor(Date.now()/1000));
  return result;
 }finally{lock.releaseLock();}
}
// V2 only; do not infer no-write from a missing/expired fence. The trusted
// Worker issues each create once after a committed claim, never replays it.
function receiptV2Marker_(x){return typeof x==='string'&&/^RV2-[a-f0-9]{64}$/.test(x);}
function receiptMarkerOk_(x){return receiptHexOk_(x)||receiptV2Marker_(x);}
function receiptV2Key_(marker){return 'receipt-claim-v2:'+marker;}
function receiptV2State_(p,v){
 var raw=p.getProperty(receiptV2Key_(v.marker));if(raw===null)return null;
 var x=JSON.parse(raw);receiptExact_(x,['protocol','requestHash','state','reason']);
 if(x.protocol!==2||x.requestHash!==v.requestHash||['reserved','started','done','rejected'].indexOf(x.state)<0||(x.state==='rejected'?['RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION','RECEIPT_CHECK'].indexOf(x.reason)<0:x.reason!==null))receiptFail_();
 return x;
}
function receiptV2Set_(p,v,state,reason){
 var raw=JSON.stringify({protocol:2,requestHash:v.requestHash,state:state,reason:reason||null}),k=receiptV2Key_(v.marker);
 p.setProperty(k,raw);if(p.getProperty(k)!==raw)receiptFail_();
}
function receiptV2Proof_(key,v,reason){
 return {protocol:2,status:'not_saved',marker:v.marker,requestHash:v.requestHash,reason:reason,proofMac:receiptMac_(key,'zs-receipt-no-save-v2',JSON.stringify([2,v.marker,v.requestHash,reason]))};
}
function receiptV2Observe_(p,key,v){
 receiptExact_(v,['marker','requestHash']);if(!receiptV2Marker_(v.marker)||!receiptHexOk_(v.requestHash))receiptFail_();
 var lock=LockService.getScriptLock();if(!lock.tryLock(5000))receiptFail_();
 try{
  var x=receiptV2State_(p,v);
  if(x?.state==='rejected')return receiptV2Proof_(key,v,x.reason);
  if(!x||['started','done'].indexOf(x.state)<0)return {status:'unknown'};
  // Positive evidence only. The fence is never released, even if the
  // original Drive POST response was lost. No external write in this route.
  var raw=p.getProperty(receiptV2Key_(v.marker)),folder=receiptFolder_(p,false,false),first=receiptMarkerInventory_(v.marker);
  if(first.observation!=='active')return {status:'unknown'};
  var verified=receiptRead_(p,v.marker,first.fileId),m=receiptMeta_(verified),meta={fileName:verified.fileName,mimeType:verified.mimeType,size:m.size,sha256:m.sha256};
  var last=receiptMarkerInventory_(v.marker);
  if(last.observation!=='active'||last.fileId!==first.fileId||p.getProperty(receiptV2Key_(v.marker))!==raw||receiptFolder_(p,false,false).fingerprint!==folder.fingerprint)receiptFail_('FILE_OR_FOLDER_CHANGED');
  return {protocol:2,status:'stored',marker:v.marker,requestHash:v.requestHash,meta:meta,verifiedFile:verified,proofMac:receiptMac_(key,'zs-receipt-stored-v2',JSON.stringify([2,v.marker,v.requestHash,verified.fileId,meta]))};
 }finally{lock.releaseLock();}
}
function receiptV2Capacity_(p){
 // Reserve headroom for existing keys and the largest next transition.
 // No automatic deletion of uncertain or rejection fences.
 var props=p.getProperties(),total=0;
 Object.keys(props).forEach(function(k){total+=Utilities.newBlob(k+props[k]).getBytes().length;});
 if(total>300000)receiptFail_('V2_CAPACITY');
}
function receiptCreateV2_(p,key,v,at){
 receiptExact_(v,['marker','requestHash','fileName','mimeType','size','sha256','base64']);
 if(!receiptV2Marker_(v.marker)||!receiptHexOk_(v.requestHash)||!receiptHexOk_(v.sha256))receiptFail_();
 var m=receiptMeta_(v);if(m.size!==v.size||m.sha256!==v.sha256)receiptFail_();
 var lock=LockService.getScriptLock();if(!lock.tryLock(5000))receiptFail_();
 try{
  if(Math.abs(Math.floor(Date.now()/1000)-at)>60)receiptFail_();
  var prior=receiptV2State_(p,v);
  if(prior){if(prior.state==='rejected')return receiptV2Proof_(key,v,prior.reason);receiptFail_();}
  receiptV2Capacity_(p);
  receiptV2Set_(p,v,'reserved');
  // Only a typed rejection from this read-only pre-POST check is eligible.
  // A prior marker, unknown transport, partial read or any later failure
  // stays unknown. Do not turn absence of a file into evidence.
  try{receiptFolder_(p,false);}catch(e){
   var reason=receiptFailureData_(e).reason;
   if(['RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION'].indexOf(reason)<0)throw e;
   receiptV2Set_(p,v,'rejected',reason);return receiptV2Proof_(key,v,reason);
  }
  if(receiptFind_(v.marker)!==null)receiptFail_();
  receiptV2Set_(p,v,'started');
  var result=receiptWriteStage_(p,v,m);
  receiptV2Set_(p,v,'done');return result;
 }finally{lock.releaseLock();}
}
// Legacy closure is explicitly NOT a proof of non-save. The permanent
// fence is written in the exact namespace checked by the old create route.
// No Drive create, move, trash or delete in this action.
function receiptCloseLegacy_(p,key,v,at){
 receiptExact_(v,['marker','requestHash']);
 if(!receiptHexOk_(v.marker)||!receiptHexOk_(v.requestHash))receiptFail_();
 var lock=LockService.getScriptLock();if(!lock.tryLock(5000))receiptFail_();
 try{
  if(Math.abs(Math.floor(Date.now()/1000)-at)>60)receiptFail_();
  var k=ZS_RECEIPT_PREFIX_+v.marker,raw=p.getProperty(k),frozen='closed:'+v.requestHash;
  // Refuse positive prior completion or unrecognized state. Only the exact
  // same already-frozen request may be observed again.
  if(raw!==null&&raw!=='unknown'&&raw!==frozen)receiptFail_();
  var folder=receiptFolder_(p,false,false),first=receiptMarkerInventory_(v.marker);
  if(first.observation!=='none'||p.getProperty(k)!==raw)receiptFail_();
  if(raw!==frozen){receiptV2Capacity_(p);p.setProperty(k,frozen);}
  if(p.getProperty(k)!==frozen||receiptMarkerInventory_(v.marker).observation!=='none'||receiptFolder_(p,false,false).fingerprint!==folder.fingerprint)receiptFail_();
  // Even a later-arriving external file is quarantined by this immutable
  // original marker. Never infer that no external write ever happened.
  var reason='ADMIN_CLOSE_NO_FILE_OBSERVED';
  return {protocol:1,status:'closed_unknown',marker:v.marker,requestHash:v.requestHash,reason:reason,proofMac:receiptMac_(key,'zs-receipt-legacy-close-v1',JSON.stringify([1,v.marker,v.requestHash,reason]))};
 }finally{lock.releaseLock();}
}
// END STAGE RECOVERY V2
// The new actions are intentionally separate from normal receipt uploads.
// Do not deploy until the Worker/D1 disposal evidence has been installed.
function receiptTrashPayload_(v){
 receiptExact_(v,['marker','fileId','fileName','mimeType','size','sha256']);
 if(!receiptMarkerOk_(v.marker)||!receiptId_(v.fileId)||!receiptHexOk_(v.sha256)||!Number.isSafeInteger(v.size)||v.size<5||v.size>1500000)receiptFail_();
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
  if(b.v!==1||!Number.isSafeInteger(b.at)||Math.abs(Math.floor(Date.now()/1000)-b.at)>60||!receiptHexOk_(b.nonce)||/* STAGE V2 ACTIONS */['probe','create','read','find','trash-check','trash','trash-state','probe-v2','create-v2','recovery-proof-v2','probe-close','close-legacy']/* END STAGE V2 ACTIONS */.indexOf(b.action)<0)receiptFail_();
 }catch(_){return receiptDenied_();}
 try{
  var out;
  if(b.action==='probe'){receiptExact_(b.payload,[]);receiptFolder_(c.p,false);out={ready:true,storage:'approved-receipt-folder',revision:'receipt-management-v3',trashSupported:true};}
  /* STAGE V2 ROUTES */else if(b.action==='probe-v2'){receiptExact_(b.payload,[]);receiptFolder_(c.p,false);receiptV2Capacity_(c.p);out={ready:true,protocol:2};}
  else if(b.action==='create-v2')out=receiptCreateV2_(c.p,c.key,b.payload,b.at);
  else if(b.action==='recovery-proof-v2')out=receiptV2Observe_(c.p,c.key,b.payload);
  else if(b.action==='probe-close'){receiptExact_(b.payload,[]);receiptFolder_(c.p,false,false);receiptV2Capacity_(c.p);out={ready:true,protocol:1,permanentFence:true};}
  else if(b.action==='close-legacy')out=receiptCloseLegacy_(c.p,c.key,b.payload,b.at);
  /* END STAGE V2 ROUTES */else if(b.action==='create')out=receiptCreate_(c.p,b.payload,b.at);
  else if(b.action==='trash-check')out=receiptTrashCheck_(c.p,b.payload);
  else if(b.action==='trash')out=receiptTrash_(c.p,b.payload);
  else if(b.action==='trash-state'){receiptTrashPayload_(b.payload);out=receiptTrashObservation_(c.p,b.payload,true);}
  else if(b.action==='read'){receiptExact_(b.payload,['marker','fileId']);out=receiptRead_(c.p,b.payload.marker,b.payload.fileId);}
  /* STAGE FIND */else if(b.payload?.diagnose===true){receiptExact_(b.payload,['marker','diagnose']);out=receiptDiagnostic_(c.p,b.payload.marker);}else{receiptExact_(b.payload,['marker']);receiptFolder_(c.p,false,false);var id=receiptFind_(b.payload.marker);out=id?{status:'found',fileId:id}:{status:'unknown'};}/* END STAGE FIND */
  return receiptResponse_(c.key,b.nonce,b.action,true,out);
 /* STAGE ERROR */}catch(e){return receiptResponse_(c.key,b.nonce,b.action,false,receiptFailureData_(e));}/* END STAGE ERROR */
}
