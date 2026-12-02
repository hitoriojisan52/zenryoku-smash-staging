'use strict';
// Render production-only helper from the reviewed stage source.
// The public source contains a fingerprint, not a link-sharing folder ID.
const target=Object.freeze({parent:'1Tmbwpyh94jTdq2xnVe2Qd8hDZk94fkI0',name:'全力☆スマッシュ_本番用領収書',folderHash:'3062e3ee2788a690f9acbba6673c745c4af135e81f4b0b9a7d167e6a015b9321',title:'全力☆スマッシュ 領収書専用補助GAS（本番・団体）',retiredTitle:'全力☆スマッシュ 領収書専用補助GAS（本番）',accountHash:'ae3c9bc8008a58d0cc747a327960d4408d7cbd8218067ea1cd41bf9990e49a55',marker:'native-production-receipt-v2'});
// GEN5: real metadata confirms organization owner, original parent and
// three user principals + non-discoverable link reader.
const fail=c=>{throw Error('PRODUCTION_RECEIPT_NO_GO_'+c)};
function prepareProductionReceipt(source,manifest){
 const replace=(s,a,b,n=1)=>{if(typeof s!=='string'||s.split(a).length!==n+1)fail('SOURCE_DRIFT');return s.split(a).join(b)};
 let code=replace(source,'Standalone native-stage receipt helper.','Standalone native-production receipt helper.');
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
 }else if(mode==='generate'){
  const out=process.argv[3],c=process.env.RECEIPT_BOOTSTRAP_COMMITMENT;if(!out||fs.existsSync(out)||!/^[a-f0-9]{64}$/.test(c||''))fail('DESTINATION');
  const p=prepareProductionReceipt(fs.readFileSync(path.join(root,'gas-native-receipt-stage/Code.gs'),'utf8'),fs.readFileSync(path.join(root,'gas-native-receipt-stage/appsscript.json'),'utf8'));
  fs.mkdirSync(out,{mode:0o700});fs.writeFileSync(path.join(out,'Code.js'),p.code.replace('__RECEIPT_BOOTSTRAP_COMMITMENT__',c),{flag:'wx',mode:0o600});fs.writeFileSync(path.join(out,'appsscript.json'),p.manifest,{flag:'wx',mode:0o600});
 }else fail('MODE');
}catch(e){console.error(/^PRODUCTION_RECEIPT_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_RECEIPT_NO_GO_UNKNOWN');process.exitCode=1}}
module.exports={target,prepareProductionReceipt,receiptKey,commitment,assertProductionGoogleAccount};
