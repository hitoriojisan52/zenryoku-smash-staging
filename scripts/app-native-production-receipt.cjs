'use strict';
// Render production-only helper from the reviewed stage source.
// The public source contains a fingerprint, not a link-sharing folder ID.
const target=Object.freeze({parent:'1Tmbwpyh94jTdq2xnVe2Qd8hDZk94fkI0',name:'全力☆スマッシュ_本番用領収書',folderHash:'3062e3ee2788a690f9acbba6673c745c4af135e81f4b0b9a7d167e6a015b9321',title:'全力☆スマッシュ 領収書専用補助GAS（本番・団体）',retiredTitle:'全力☆スマッシュ 領収書専用補助GAS（本番）',accountHash:'ae3c9bc8008a58d0cc747a327960d4408d7cbd8218067ea1cd41bf9990e49a55',marker:'native-production-receipt-v2'});
// GEN5: real metadata confirms organization owner, original parent and
// three user principals + non-discoverable link reader.
const fail=c=>{throw Error('PRODUCTION_RECEIPT_NO_GO_'+c)};
// Stage-only policy must not alter the already approved/deployed production artifact.
// Preserve its exact old ACL/read policy until the production coordinator approves migration.
function restoreStageReceiptPolicy(source){
 const replaceSection=(s,a,b,legacy)=>{const i=s.indexOf(a),j=s.indexOf(b);if(i<0||j<i||s.indexOf(a,i+1)>=0||s.indexOf(b,j+1)>=0)fail('SOURCE_DRIFT');return s.slice(0,i)+legacy+s.slice(j+b.length)};
 let s=replaceSection(source,'// BEGIN STAGE ACL\n','// END STAGE ACL\n',"function receiptAclPath_(id){return 'drive/v3/files/'+id+'/permissions?fields=nextPageToken,permissions(id,type,role,allowFileDiscovery,deleted)&pageSize=100';}\nfunction receiptAcl_(id){\n return receiptAclValue_(receiptJson_(receiptAclPath_(id)));\n}\nfunction receiptAclValue_(a){\n if(a.nextPageToken||!Array.isArray(a.permissions)||a.permissions.length!==3)receiptFail_('ACL_COUNT');\n var p=a.permissions;if(p.some(function(x){return typeof x.id!=='string'||!x.id||x.deleted===true;})||new Set(p.map(function(x){return x.id;})).size!==3)receiptFail_('ACL_ID');\n if(p.filter(function(x){return x.type==='anyone'&&x.role==='reader'&&x.allowFileDiscovery===false;}).length!==1||\n p.filter(function(x){return x.type==='user'&&x.role==='owner';}).length!==1||\n p.filter(function(x){return x.type==='user'&&x.role==='writer';}).length!==1)receiptFail_('ACL_ROLE');\n return JSON.stringify(p.map(function(x){return [x.id,x.type,x.role,x.allowFileDiscovery===true];}).sort(function(a,b){return a[0].localeCompare(b[0]);}));\n}\n// Compare principals separately from ownership. My Drive allows a child\n// folder or new file to be owned by the other already-authorized account.\n// Every resource still requires exactly one owner, one writer and one\n// non-discoverable anyone-reader, with no extra principal.\nfunction receiptAclPrincipals_(acl){return JSON.stringify(JSON.parse(acl).map(function(x){return [x[0],x[1]];}));}\nfunction receiptFolder_(p,initialize){\n var v=receiptParallel_(['drive/v3/files/'+ZS_STAGE_RECEIPT_FOLDER_+'?fields=id,mimeType,parents,trashed,capabilities(canAddChildren)','drive/v3/files/'+ZS_STAGE_RECEIPT_PARENT_+'?fields=id,mimeType,trashed',receiptAclPath_(ZS_STAGE_RECEIPT_FOLDER_),receiptAclPath_(ZS_STAGE_RECEIPT_PARENT_)]),f=v[0];\n if(f.id!==ZS_STAGE_RECEIPT_FOLDER_||f.mimeType!=='application/vnd.google-apps.folder'||f.trashed!==false||JSON.stringify(f.parents)!==JSON.stringify([ZS_STAGE_RECEIPT_PARENT_])||f.capabilities?.canAddChildren!==true)receiptFail_();\n var parent=v[1];\n if(parent.id!==ZS_STAGE_RECEIPT_PARENT_||parent.mimeType!=='application/vnd.google-apps.folder'||parent.trashed!==false)receiptFail_();\n var a=receiptAclValue_(v[2]),b=receiptAclValue_(v[3]);\n if(receiptAclPrincipals_(a)!==receiptAclPrincipals_(b))receiptFail_('ACL_PRINCIPALS');\n // Pin both full role assignments independently; no silent re-baselining.\n var fingerprint=receiptSha_(Utilities.newBlob(JSON.stringify([b,a])).getBytes()),old=p.getProperty('ZS_RECEIPT_ACL_SHA256');\n if(initialize&&old===null)p.setProperty('ZS_RECEIPT_ACL_SHA256',fingerprint);\n else if(!receiptSame_(old,fingerprint))receiptFail_('ACL_CHANGED');\n return {acl:a,principals:receiptAclPrincipals_(a),fingerprint:fingerprint};\n}\n");
 s=replaceSection(s,'// BEGIN STAGE READ\n','// END STAGE READ\n',"function receiptRead_(p,marker,id,trashed){\n trashed=trashed===true;\n if(!receiptHexOk_(marker)||!receiptId_(id))receiptFail_();\n var a=receiptFolder_(p,false),v1=receiptParallel_(['drive/v3/files/'+id+'?fields=id,name,mimeType,size,parents,trashed,appProperties',receiptAclPath_(id)]),m=v1[0];\n if(m.id!==id||m.trashed!==trashed||JSON.stringify(m.parents)!==JSON.stringify([ZS_STAGE_RECEIPT_FOLDER_])||m.appProperties?.zs_receipt_marker!==marker||!/^\\d{1,7}$/.test(m.size||'')||Number(m.size)>1500000 )receiptFail_('FILE_METADATA');\n var fileAcl=receiptAclValue_(v1[1]);\n if(receiptAclPrincipals_(fileAcl)!==a.principals)receiptFail_('FILE_ACL_PRINCIPALS');\n var bytes=receiptDrive_('drive/v3/files/'+id+'?alt=media').getContent(),base64=Utilities.base64Encode(bytes);\n var result={fileId:id,marker:marker,folderVerified:true,fileName:m.name,mimeType:m.mimeType,base64:base64};\n var v=receiptMeta_(result);if(v.size!==Number(m.size)||receiptAcl_(id)!==fileAcl||receiptFolder_(p,false).fingerprint!==a.fingerprint)receiptFail_('FILE_OR_FOLDER_CHANGED');\n return result;\n}\n");
 s=replaceSection(s,'// BEGIN STAGE RECOVERY V2\n','// END STAGE RECOVERY V2\n',"function receiptCreate_(p,v,at){\n receiptExact_(v,['marker','fileName','mimeType','size','sha256','base64']);\n if(!receiptHexOk_(v.marker)||!receiptHexOk_(v.sha256))receiptFail_();\n var m=receiptMeta_(v);if(m.size!==v.size||m.sha256!==v.sha256)receiptFail_();\n var lock=LockService.getScriptLock();if(!lock.tryLock(5000))receiptFail_();\n try{\n  receiptFolder_(p,false);\n  // Keep uncertain claims forever; completed short-window replay fences can\n  // expire only after any signed request is outside its acceptance window.\n  var props=p.getProperties(),now=Math.floor(Date.now()/1000);\n  Object.keys(props).forEach(function(k){if(k.indexOf(ZS_RECEIPT_PREFIX_)===0&&/^done:\\d+$/.test(props[k])&&Number(props[k].slice(5))+300<now)p.deleteProperty(k);});\n  var claim=ZS_RECEIPT_PREFIX_+v.marker;\n  if(p.getProperty(claim)!==null||receiptFind_(v.marker)!==null)receiptFail_();\n  p.setProperty(claim,'unknown');\n  var boundary='zs_receipt_'+Utilities.getUuid().replace(/-/g,'');\n  var metadata={name:v.fileName,mimeType:v.mimeType,parents:[ZS_STAGE_RECEIPT_FOLDER_],appProperties:{zs_receipt_marker:v.marker}};\n  var start='--'+boundary+'\\r\\nContent-Type: application/json; charset=UTF-8\\r\\n\\r\\n'+JSON.stringify(metadata)+'\\r\\n--'+boundary+'\\r\\nContent-Type: '+v.mimeType+'\\r\\n\\r\\n';\n  var bytes=Utilities.newBlob(start).getBytes().concat(m.bytes,Utilities.newBlob('\\r\\n--'+boundary+'--\\r\\n').getBytes());\n  // One create only. No retry, ACL update, deletion or replacement in this route.\n  var out=JSON.parse(receiptDrive_('upload/drive/v3/files?uploadType=multipart&fields=id','post',bytes,'multipart/related; boundary='+boundary).getContentText());\n  if(!receiptId_(out.id))receiptFail_();\n  var check=receiptRead_(p,v.marker,out.id),actual=receiptMeta_(check);\n  if(actual.sha256!==v.sha256||actual.size!==v.size||check.fileName!==v.fileName||check.mimeType!==v.mimeType)receiptFail_();\n  p.setProperty(claim,'done:'+Math.floor(Date.now()/1000));\n  // Return the actual re-read bytes in the signed response. The Worker\n  // independently hashes them before its D1 CAS. Older Workers ignore\n  // this extra field; no security check is removed.\n  return {fileId:out.id,verifiedFile:check};\n }finally{lock.releaseLock();}\n}\n");
 s=replaceSection(s,'/* STAGE V2 ACTIONS */','/* END STAGE V2 ACTIONS */',"['probe','create','read','find','trash-check','trash','trash-state']");
 s=replaceSection(s,'/* STAGE V2 ROUTES */','/* END STAGE V2 ROUTES */','');
 s=s.replace('function receiptFind_(marker){\n if(!receiptMarkerOk_(marker))','function receiptFind_(marker){\n if(!receiptHexOk_(marker))').replace('if(!receiptMarkerOk_(v.marker)||!receiptId_(v.fileId)','if(!receiptHexOk_(v.marker)||!receiptId_(v.fileId)');
 s=replaceSection(s,'// BEGIN STAGE RECOVERY DIAGNOSTIC\n','// END STAGE RECOVERY DIAGNOSTIC\n','');
 s=replaceSection(s,'/* STAGE FIND */','/* END STAGE FIND */',"else{receiptExact_(b.payload,['marker']);receiptFolder_(c.p,false);var id=receiptFind_(b.payload.marker);out=id?{status:'found',fileId:id}:{status:'unknown'};}");
 return replaceSection(s,'/* STAGE ERROR */','/* END STAGE ERROR */',"}catch(_){return receiptResponse_(c.key,b.nonce,b.action,false,{});}");
}
function prepareProductionReceipt(source,manifest){
 const replace=(s,a,b,n=1)=>{if(typeof s!=='string'||s.split(a).length!==n+1)fail('SOURCE_DRIFT');return s.split(a).join(b)};
 let code=replace(restoreStageReceiptPolicy(source),'Standalone native-stage receipt helper.','Standalone native-production receipt helper.');
 code=replace(code,"var ZS_STAGE_RECEIPT_FOLDER_='1iYG1uPyYp5MbZ5Ju4kuszFH-gDDBJy-s';",[
  'var ZS_STAGE_RECEIPT_FOLDER_=null;',
  'var ZS_PROD_RECEIPT_NAME_='+JSON.stringify(target.name)+';',
  'var ZS_PROD_RECEIPT_SHA256_='+JSON.stringify(target.folderHash)+';'
 ].join('\n'));
 code=replace(code,'ZS_STAGE_RECEIPT_PARENT_','ZS_PROD_RECEIPT_PARENT_',5);
 code=replace(code,'ZS_STAGE_RECEIPT_FOLDER_','ZS_PROD_RECEIPT_FOLDER_',8);
 code=replace(code,'native-stage-receipt-v1',target.marker,4);
 code=replace(code,'authorizeNativeReceiptStage','authorizeNativeReceiptProduction');
 // Preserve principal comparison and immutable ACL pins, adapting the actual
 // shared parent/child to three named users rather than two.
 code=replace(code,'a.permissions.length!==3','a.permissions.length!==4');
 code=replace(code,'})).size!==3','})).size!==4');
 code=replace(code,"x.type==='user'&&x.role==='writer';}).length!==1","x.type==='user'&&x.role==='writer';}).length!==2");
 code=replace(code,'permissions(id,type,role,allowFileDiscovery,deleted)','permissions(id,type,role,allowFileDiscovery,deleted,emailAddress)');
 code=replace(code,"// Every resource still requires exactly one owner, one writer and one","// Every resource requires exactly one owner, two writers and one");
 // Reuse the existing ACL response to check actual folder/file owner.
 code=replace(code,'function receiptAcl_(id){',[
  'function receiptOrganizationOwner_(a){',
  " var owner=a.permissions.filter(function(x){return x.type==='user'&&x.role==='owner';})[0];",
  " if(typeof owner?.emailAddress!=='string'||!receiptSame_(receiptSha_(Utilities.newBlob(owner.emailAddress.trim().toLowerCase()).getBytes()),"+JSON.stringify(target.accountHash)+"))receiptFail_('OWNER_ACCOUNT');",
  '}',
  'function receiptAcl_(id){'
 ].join('\n'));
 code=replace(code," if(receiptAclPrincipals_(a)!==receiptAclPrincipals_(b))"," receiptOrganizationOwner_(v[2]);\n if(receiptAclPrincipals_(a)!==receiptAclPrincipals_(b))");
 code=replace(code," var fileAcl=receiptAclValue_(v1[1]);"," var fileAcl=receiptAclValue_(v1[1]);\n receiptOrganizationOwner_(v1[1]);");
 code=replace(code,'function receiptFolder_(p,initialize){',[
  '// Discover the unique approved folder once during owner authorization.',
  'function receiptTargetFolder_(p,initialize){',
  " var id=p.getProperty('ZS_PROD_RECEIPT_FOLDER_ID');",
  ' if(id===null&&initialize){',
  "  var filter=\"'\"+ZS_PROD_RECEIPT_PARENT_+\"' in parents and trashed=false and mimeType='application/vnd.google-apps.folder' and name='\"+ZS_PROD_RECEIPT_NAME_+\"'\";",
  "  var a=receiptJson_('drive/v3/files?fields=nextPageToken,files(id)&pageSize=2&q='+encodeURIComponent(filter));",
  "  if(!Array.isArray(a.files)||a.nextPageToken||a.files.length!==1)receiptFail_('FOLDER_DISCOVERY');",
  '  id=a.files[0].id;',
  ' }',
  " if(!receiptId_(id)||!receiptSame_(receiptSha_(Utilities.newBlob(id).getBytes()),ZS_PROD_RECEIPT_SHA256_))receiptFail_('FOLDER_TARGET');",
  ' return id;',
  '}',
  'function receiptFolder_(p,initialize){',
  ' ZS_PROD_RECEIPT_FOLDER_=receiptTargetFolder_(p,initialize);'
 ].join('\n'));
 code=replace(code,' return {acl:a,principals:receiptAclPrincipals_(a),fingerprint:fingerprint};'," if(initialize&&p.getProperty('ZS_PROD_RECEIPT_FOLDER_ID')===null)p.setProperty('ZS_PROD_RECEIPT_FOLDER_ID',ZS_PROD_RECEIPT_FOLDER_);\n return {acl:a,principals:receiptAclPrincipals_(a),fingerprint:fingerprint};");
 if(/1iYG1uPyYp5MbZ5Ju4kuszFH-gDDBJy-s|native-stage-receipt-v1|ZS_STAGE_RECEIPT_|SpreadsheetApp\s*\.|\.setSharing\s*\(|\.addEditor\s*\(/.test(code)||code.split('__RECEIPT_BOOTSTRAP_COMMITMENT__').length!==2)fail('PROTECTED_RESIDUE');
 let m;try{m=JSON.parse(manifest)}catch{fail('MANIFEST')}
 if(m.runtimeVersion!=='V8'||m.exceptionLogging!=='NONE'||m.webapp?.executeAs!=='USER_DEPLOYING'||m.webapp?.access!=='ANYONE_ANONYMOUS'||JSON.stringify(m.oauthScopes)!==JSON.stringify(['https://www.googleapis.com/auth/drive','https://www.googleapis.com/auth/script.external_request'])||JSON.stringify(m.dependencies?.enabledAdvancedServices)!==JSON.stringify([{userSymbol:'Drive',version:'v3',serviceId:'drive'}]))fail('MANIFEST');
 return Object.freeze({code,manifest,target});
}
// #1094: Offline candidate only. Preserve the exact deployed helper generator
// and its inspect path until a separately approved, verified GAS release.
// Reuse the stage V2 protocol, keeping production folder/owner/ACL pins,
// existing key/commitment and legacy claims. No live deployment entrypoint.
function prepareProductionReceiptProtocolV2Candidate(source,manifest){
 const legacy=prepareProductionReceipt(source,manifest);
 const replace=(s,a,b)=>{if(typeof s!=='string'||s.split(a).length!==2)fail('PROTOCOL_V2_SOURCE_DRIFT');return s.replace(a,()=>b)};
 const section=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b);if(i<0||j<i||s.indexOf(a,i+1)>=0||s.indexOf(b,j+1)>=0)fail('PROTOCOL_V2_SOURCE_DRIFT');return s.slice(i+a.length,j)};
 const production=s=>s.replaceAll('ZS_STAGE_RECEIPT_FOLDER_','ZS_PROD_RECEIPT_FOLDER_').replaceAll('ZS_STAGE_RECEIPT_PARENT_','ZS_PROD_RECEIPT_PARENT_');
 let code=legacy.code;
 // Retain the old production ACL implementation; classify only its explicit,
 // authenticated rejection reasons. Ambiguous failures remain unknown.
 let reasons=section(source,'function receiptFailureData_(e){','// END STAGE ACL');
 reasons=replace(reasons,"var reasons={","var reasons={'ACL_COUNT':'RECEIPT_SHARING','ACL_ID':'RECEIPT_SHARING','ACL_ROLE':'RECEIPT_SHARING','ACL_PRINCIPALS':'RECEIPT_SHARING','ACL_CHANGED':'RECEIPT_SHARING','FILE_ACL_PRINCIPALS':'RECEIPT_SHARING',");
 const inventory=section(source,'// BEGIN STAGE RECOVERY DIAGNOSTIC\n','// END STAGE RECOVERY DIAGNOSTIC\n');
 const recovery=section(source,'// BEGIN STAGE RECOVERY V2\n','// END STAGE RECOVERY V2\n');
 const write='function receiptWriteStage_(p,v,m){'+section(recovery,'function receiptWriteStage_(p,v,m){','function receiptCreate_(p,v,at){');
 // Keep the complete stage V2 implementation, not the stage legacy create.
 const v2Start=recovery.indexOf('// V2 only;');
 if(v2Start<0||recovery.indexOf('// V2 only;',v2Start+1)>=0)fail('PROTOCOL_V2_SOURCE_DRIFT');
 code=replace(code,'function receiptFind_(marker){\n if(!receiptHexOk_(marker))',production('function receiptFailureData_(e){'+reasons+inventory)+'function receiptFind_(marker){\n if(!receiptMarkerOk_(marker))');
 code=replace(code,'function receiptRead_(p,marker,id,trashed){\n trashed=trashed===true;\n if(!receiptHexOk_(marker)', 'function receiptRead_(p,marker,id,trashed,expected){\n trashed=trashed===true;\n if(!receiptMarkerOk_(marker)');
 const tail="var v=receiptMeta_(result);if(v.size!==Number(m.size)||receiptAcl_(id)!==fileAcl||receiptFolder_(p,false).fingerprint!==a.fingerprint)receiptFail_('FILE_OR_FOLDER_CHANGED');";
 code=replace(code,tail,tail+"\n if(expected&&(v.sha256!==expected.sha256||v.size!==expected.size||result.fileName!==expected.fileName||result.mimeType!==expected.mimeType))receiptFail_();");
 code=replace(code,'// The new actions are intentionally separate',production(write+recovery.slice(v2Start))+'// The new actions are intentionally separate');
 code=replace(code,'if(!receiptHexOk_(v.marker)||!receiptId_(v.fileId)', 'if(!receiptMarkerOk_(v.marker)||!receiptId_(v.fileId)');
 const oldPost=code.indexOf('function doPost(e){'),newPost=source.indexOf('function doPost(e){');
 if(oldPost<0||newPost<0||code.indexOf('function doPost(e){',oldPost+1)>=0||source.indexOf('function doPost(e){',newPost+1)>=0)fail('PROTOCOL_V2_SOURCE_DRIFT');
 code=code.slice(0,oldPost)+production(source.slice(newPost));
 if(/ZS_STAGE_RECEIPT_|native-stage-receipt-v1|SpreadsheetApp\s*\.|\.setSharing\s*\(|\.addEditor\s*\(/.test(code)||code.split('__RECEIPT_BOOTSTRAP_COMMITMENT__').length!==2)fail('PROTOCOL_V2_RESIDUE');
 return Object.freeze({...legacy,code,activationAllowed:false});
}
// The account check uses the authenticated provider response, never a claimed input.
function assertProductionGoogleAccount(info){
 if(info?.loggedIn!==true||typeof info.email!=='string'||require('node:crypto').createHash('sha256').update(info.email.trim().toLowerCase()).digest('hex')!==target.accountHash)fail('GOOGLE_ACCOUNT');
 return true;
}
function receiptKey(seed){
 if(!/^[A-Za-z0-9_-]{43,128}$/.test(seed||''))fail('SEED');
 return require('node:crypto').createHmac('sha256',seed).update('zs-app-production-receipt-gas-v2').digest('hex');
}
function commitment(seed){return require('node:crypto').createHash('sha256').update('zs-receipt-bootstrap-v1\n'+receiptKey(seed)).digest('hex')}
if(require.main===module){try{
 const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..'),mode=process.argv[2];
 if(mode==='verify-account'){
  assertProductionGoogleAccount(JSON.parse(fs.readFileSync(process.argv[3],'utf8')));
  console.log('PRODUCTION_GOOGLE_ACCOUNT_VERIFIED');
 }else if(mode==='commitment'){
  fs.appendFileSync(process.env.GITHUB_OUTPUT,'public_commitment='+commitment(process.env.ZS_APP_PROD_KEY_SEED)+'\n');
 }else if(mode==='generate'||mode==='generate-v2-candidate'){
  const out=process.argv[3],c=process.env.RECEIPT_BOOTSTRAP_COMMITMENT;if(!out||fs.existsSync(out)||!/^[a-f0-9]{64}$/.test(c||''))fail('DESTINATION');
  const p=(mode==='generate'?prepareProductionReceipt:prepareProductionReceiptProtocolV2Candidate)(fs.readFileSync(path.join(root,'gas-native-receipt-stage/Code.gs'),'utf8'),fs.readFileSync(path.join(root,'gas-native-receipt-stage/appsscript.json'),'utf8'));
  fs.mkdirSync(out,{mode:0o700});fs.writeFileSync(path.join(out,'Code.js'),p.code.replace('__RECEIPT_BOOTSTRAP_COMMITMENT__',c),{flag:'wx',mode:0o600});fs.writeFileSync(path.join(out,'appsscript.json'),p.manifest,{flag:'wx',mode:0o600});
 }else fail('MODE');
}catch(e){console.error(/^PRODUCTION_RECEIPT_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_RECEIPT_NO_GO_UNKNOWN');process.exitCode=1}}
module.exports={target,prepareProductionReceipt,prepareProductionReceiptProtocolV2Candidate,receiptKey,commitment,assertProductionGoogleAccount};
