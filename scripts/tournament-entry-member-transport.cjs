// Serializes into the existing D1 transport closure. Same session journal as
// the standalone candidate; lost replies are never automatically resent.
function entryMemberTransportSource(){return `
 let entryMemberBusy=false;
 async function entryMemberCall(path,body){
  if(!['/d1-app/liff/live.html','/d1-app/live.html','/d1-app/liff/access.html'].includes(location.pathname))throw error('この画面では利用できません。','forbidden',403);
  if(entryMemberBusy)throw unknown();entryMemberBusy=true;
  try{
   const a=await actor();if(!a.tournamentEntryAvailable||!a.memberId)throw error('利用権限がありません。','forbidden',403);
   const kind=path.split('/').pop(),key='entry-candidate-'+a.memberId;
   if(['profiles','profile','rank'].includes(kind)||kind==='lookup'&&['profile','rank'].includes(body?.kind)){if(a.developerAvailable!==true)throw error('開発者権限が必要です。','forbidden',403);}
   if(kind==='profiles')return await request('tournament-entry/profiles',{});
   let p;try{p=JSON.parse(sessionStorage.getItem(key)??'null')}catch{throw unknown()}
   if(kind==='lookup'){
    if(!p||p.operationId!==body.operationId||p.kind!==body.kind)throw unknown();
    const v=await request('tournament-entry/lookup',p);
    if(v?.found===true){if(v.result?.operationId!==p.operationId)throw unknown();sessionStorage.removeItem(key)}return v;
   }
   if(!['profile','rank','notice'].includes(kind)||p||!/^entry-[a-z0-9-]{36}$/.test(body?.operationId??''))throw unknown();
   try{sessionStorage.setItem(key,JSON.stringify({operationId:body.operationId,kind}))}catch{throw error('保存結果管理を利用できないため送信しません。','D1_UNSUPPORTED',403)}
   try{const v=await request('tournament-entry/'+kind,body);if(v?.operationId!==body.operationId)throw unknown();sessionStorage.removeItem(key);return v;}
   catch(e){if([400,403,404,409].includes(e?.status)&&['invalid_input','forbidden','not_found','conflict','forbidden_csrf','forbidden_origin'].includes(e?.code)){sessionStorage.removeItem(key);throw e}throw unknown();}
  }finally{entryMemberBusy=false;}
 }
`;}
module.exports={entryMemberTransportSource};
