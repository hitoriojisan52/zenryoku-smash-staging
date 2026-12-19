// Fixed development channel token verification. The caller must enforce the staging boundary.
export async function inspectIdentity({idToken, channelId, fetchImpl=fetch, now=()=>Date.now(), lookup}={}){
 if(!/^\d{5,20}$/.test(channelId??''))return {state:'unavailable'};
 if(typeof idToken!=='string'||idToken.length>12000||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(idToken))return {state:'not_authenticated'};
 let claims,signal;
 try{
   signal=AbortSignal.timeout(12000);
   const response=await fetchImpl('https://api.line.me/oauth2/v2.1/verify',{
     // The staging compatibility date supports manual redirects; do not follow them.
     method:'POST',redirect:'manual',cache:'no-store',signal,
     headers:{'content-type':'application/x-www-form-urlencoded'},
     body:new URLSearchParams({id_token:idToken,client_id:channelId})
   });
   if(response.redirected||response.type==='opaqueredirect'||(response.status>=300&&response.status<400))return {state:'unavailable'};
   if(response.status!==200)return {state:response.status===400||response.status===401?'not_authenticated':'unavailable'};
   claims=await response.json();
 }catch{return {state:signal?.aborted?'verification_timeout':'unavailable'};}
 const t=Math.floor(now()/1000);
 if(!Number.isSafeInteger(t)||claims?.iss!=='https://access.line.me'||claims.aud!==channelId||
    !/^U[0-9a-f]{32}$/i.test(claims.sub??'')||
    !Number.isSafeInteger(claims.iat)||!Number.isSafeInteger(claims.exp)||
    claims.iat>t+60||claims.exp<=t||claims.exp<=claims.iat)return {state:'not_authenticated'};
 if(typeof lookup!=='function')return {state:'identity_verified'};
 try{
   const result=await lookup(claims.sub);
   if(result===undefined)return {state:'identity_verified'};
   if(!result||result.active!==true)return {state:'no_match'};
   if(typeof result.name!=='string'||!result.name.trim()||result.name.length>128||
      !['member','duty','admin','developer'].includes(result.role))return {state:'unavailable'};
   return {state:'matched',member:{name:result.name,role:result.role}};
 }catch{return {state:'unavailable'};}
}
