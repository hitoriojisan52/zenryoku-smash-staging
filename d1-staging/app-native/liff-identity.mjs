/** Official LIFF SDK identity proof, separate from browser OIDC nonce/PKCE.
 * The caller supplies raw SDK tokens, never decoded profile or client role.
 * Both LINE responses must identify the same subject/channel. No token logging.
 */
const deny=()=>{throw Object.assign(Error('unauthorized'),{status:401,code:'unauthorized'});};
const subOk=x=>typeof x==='string'&&/^U[a-f0-9]{32}$/i.test(x);
export async function verifyLiffIdentity({idToken,accessToken,channelId,fetchImpl=fetch,clock=()=>new Date()}={}){
 if(typeof idToken!=='string'||idToken.length>12000||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(idToken)||
    typeof accessToken!=='string'||accessToken.length<16||accessToken.length>4096||!/^[\x21-\x7e]+$/.test(accessToken)||
    !/^\d{5,20}$/.test(channelId||''))deny();
 const at=()=>{const n=clock().getTime();if(!Number.isFinite(n))deny();return Math.floor(n/1000);};
 async function get(url,opts){
  try{const r=await fetchImpl(url,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000),...opts});
   if(r.status!==200||r.redirected)deny();return await r.json();
  }catch{deny();}
 }
 const started=at(),verify='https://api.line.me/oauth2/v2.1/verify';
 const [id,access]=await Promise.all([
  get(verify,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({id_token:idToken,client_id:channelId})}),
  get(verify+'?'+new URLSearchParams({access_token:accessToken}),{method:'GET'})
 ]);
 const now=at();
 if(id?.iss!=='https://access.line.me'||id.aud!==channelId||!subOk(id.sub)||
    !Number.isSafeInteger(id.iat)||!Number.isSafeInteger(id.exp)||id.iat>now+60||
    id.exp<=now||id.exp<=id.iat||access?.client_id!==channelId||
    !Number.isSafeInteger(access.expires_in)||access.expires_in<=0||
    typeof access.scope!=='string'||!access.scope.split(/\s+/).includes('profile'))deny();
 const profile=await get('https://api.line.me/v2/profile',{method:'GET',headers:{authorization:'Bearer '+accessToken}});
 if(!subOk(profile?.userId)||profile.userId!==id.sub)deny();
 const expiry=Math.min(id.exp,started+access.expires_in);
 if(expiry<=at())deny();
 return {subject:id.sub,expiry};
}
