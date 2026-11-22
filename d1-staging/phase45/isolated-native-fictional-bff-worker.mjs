/**
 * Phase45 post-check ONLY: run-ID disposable Cloudflare Worker + run-ID D1.
 * No real LINE/OIDC, membership, ledger, GAS, existing Worker or production.
 * Protected fixture API and fictional same-origin HTTP flow are NOT login.
 * Every write binds only the fresh P45_FRESH_DB.
 */
import Q from './atomic-queries.json' with { type: 'json' };
const MARKER='ZS_PHASE45_RUN_ID_NATIVE_FIXTURE_20261122';
const TE=new TextEncoder();
const tok=/^[A-Za-z0-9_-]{43}$/;
const sha=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',TE.encode(v)))).map(x=>x.toString(16).padStart(2,'0')).join('');
const random=()=>{const b=crypto.getRandomValues(new Uint8Array(32));return btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const secure={'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'};
const json=(value,status=200,extra={})=>new Response(JSON.stringify(value),{status,headers:{...secure,'content-type':'application/json; charset=utf-8',...extra}});
const fail=(code=403)=>json({error:'fictional_fixture_rejected'},code);
const stamp=()=>Math.floor(Date.now()/1000);
const bh=async x=>sha(x);
const changes=r=>Number(r?.meta?.changes??-1);
function cookie(request,name){
  const s=request.headers.get('cookie')||'';
  if(s.length>4096)return null;
  const all=s.split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
  const value=all.length===1?all[0].slice(name.length+1):'';
  return tok.test(value)?value:null;
}
const setCookie=(name,value,age)=>name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const clearCookie=name=>name+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0';
async function nativeBatch(db,kind,params){
  const q=Q[kind];
  if(!['claim','complete'].includes(kind)||!Array.isArray(q)||params.length!==q.length)throw Error('fixture_batch_contract');
  return (await db.batch(q.map((s,i)=>db.prepare(s).bind(...params[i])))).map(changes);
}
async function guardedBody(request){
  const s=await request.text();
  if(s.length>3072)throw Error('oversized');
  return JSON.parse(s);
}
const validHash=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{10,80}$/.test(v);
const reply=(c)=>new Response(null,{status:303,headers:{...secure,location:c}});
export default {async fetch(request,env){
  try{
    const u=new URL(request.url),db=env.P45_FRESH_DB;
    // Never dispatch production/LINE routes and never trust supplied host/origin.
    if(!db||env.P45_DISPOSABLE!=='true'||!u.hostname.endsWith('.workers.dev')||u.protocol!=='https:')return fail(503);
    const fixture=request.headers.get('x-p45-fixture-key');
    if(!fixture||!env.P45_PROBE_KEY||fixture!==env.P45_PROBE_KEY)return fail(404);
    const now=stamp(),origin=u.origin;
    if(request.method==='GET'&&u.pathname==='/probe/owner')return json({marker:MARKER,fictional:true});
    if(u.pathname.startsWith('/probe/')){
      if(request.method==='GET'&&u.pathname==='/probe/state'){
        const rows=await db.prepare("SELECT state_hash,phase,claim_id,completion_id FROM p45_auth_attempts ORDER BY state_hash").all();
        const sessions=await db.prepare("SELECT state_hash,revoked_at FROM p45_auth_sessions ORDER BY state_hash").all();
        const audit=await db.prepare("SELECT state_hash,event FROM p45_auth_audit ORDER BY state_hash,event").all();
        return json({attempts:rows.results,sessions:sessions.results,audit:audit.results});
      }
      if(request.method!=='POST')return fail(405);
      const a=await guardedBody(request);
      if(u.pathname==='/probe/seed'){
        if(!validHash(a.state)||!validHash(a.browser)||!validHash(a.nonce))return fail(400);
        await db.prepare("INSERT INTO p45_auth_browsers(browser_hash,expires_at) VALUES(?,?) ON CONFLICT(browser_hash) DO NOTHING").bind(a.browser,now+1800).run();
        const r=await db.prepare("INSERT INTO p45_auth_attempts(state_hash,browser_hash,nonce_hash,verifier_ciphertext,verifier_iv,expires_at) VALUES(?,?,?,?,?,?)")
          .bind(a.state,a.browser,a.nonce,'fictional-ciphertext','fictional-iv',now+300).run();
        return json({changes:changes(r)},201);
      }
      if(u.pathname==='/probe/claim'){
        if(!validHash(a.state)||!validHash(a.browser)||!validId(a.id))return fail(400);
        const r=await nativeBatch(db,'claim',[
          [a.id,now,a.state,a.browser,now,a.browser,now],
          ['claim-'+a.id,now,a.state,a.id]
        ]);
        return json({changes:r},r.join(',')==='1,1'?200:409);
      }
      if(u.pathname==='/probe/complete'){
        if(!validHash(a.state)||!validHash(a.session)||!validHash(a.csrf)||!validId(a.claim)||!validId(a.id))return fail(400);
        const r=await nativeBatch(db,'complete',[
          [a.id,now,a.state,a.claim,now],
          [a.session,'fictional-only-subject',a.csrf,now+900,a.state,a.id],
          ['complete-'+a.id,now,a.state,a.id]
        ]);
        return json({changes:r},r.join(',')==='1,1,1'?200:409);
      }
      if(u.pathname==='/probe/revoke'){
        if(!validHash(a.session)||!validHash(a.browser))return fail(400);
        const r=await db.prepare(Q.logout).bind(now,a.session,a.browser,now).run();
        return json({changes:changes(r)},changes(r)===1?200:409);
      }
      return fail(404);
    }
    // Fictional HTTP BFF: one host for UI + API; no LINE exchange or real identity.
    if(request.method==='GET'&&u.pathname==='/auth/start'&&!u.search){
      if(request.headers.get('sec-fetch-site')==='cross-site'&&request.headers.get('sec-fetch-mode')!=='navigate')return fail(403);
      const browser=random(),state=random(),nonce=random(),st=await sha(state),b=await bh(browser);
      await db.prepare("INSERT INTO p45_auth_browsers(browser_hash,expires_at) VALUES(?,?)").bind(b,now+1800).run();
      await db.prepare("INSERT INTO p45_auth_attempts(state_hash,browser_hash,nonce_hash,verifier_ciphertext,verifier_iv,expires_at) VALUES(?,?,?,?,?,?)")
        .bind(st,b,await sha(nonce),'fictional-pkce-only','fictional-iv',now+300).run();
      return new Response(null,{status:302,headers:{...secure,location:'/mock/provider?state='+state,'set-cookie':setCookie('__Host-zs_p45_browser',browser,1800)}});
    }
    if(request.method==='GET'&&u.pathname==='/mock/provider'){
      if(u.searchParams.size!==1||!tok.test(u.searchParams.get('state')||''))return fail(400);
      // This is NOT a real authorization server: it issues only a synthetic code.
      return reply('/oidc/callback?state='+u.searchParams.get('state')+'&code=fictional-code-ONLY-123456');
    }
    if(request.method==='GET'&&u.pathname==='/oidc/callback'){
      if(u.searchParams.size!==2||u.searchParams.getAll('state').length!==1||u.searchParams.getAll('code').length!==1||
        !tok.test(u.searchParams.get('state')||'')||u.searchParams.get('code')!=='fictional-code-ONLY-123456')return fail(400);
      const browser=cookie(request,'__Host-zs_p45_browser');
      if(!browser)return fail(401);
      const st=await sha(u.searchParams.get('state')),b=await bh(browser),claim=random(),session=random();
      const r=await nativeBatch(db,'claim',[[claim,now,st,b,now,b,now],['claim-'+claim,now,st,claim]]);
      if(r.join(',')!=='1,1')return fail(409);
      // Simulated verification only. No real OIDC credentials are processed.
      const csrf=await hmac(env.P45_PROBE_KEY,'csrf:'+session);
      const completion=random();
      const cr=await nativeBatch(db,'complete',[
        [completion,now,st,claim,now],
        [await sha(session),'fictional-only-subject',await sha(csrf),now+900,st,completion],
        ['complete-'+completion,now,st,completion]
      ]);
      if(cr.join(',')!=='1,1,1')return fail(503);
      return new Response(null,{status:303,headers:{...secure,location:'/mock/session','set-cookie':setCookie('__Host-zs_p45_session',session,900)}});
    }
    if(request.method==='GET'&&u.pathname==='/mock/session'){
      const sess=cookie(request,'__Host-zs_p45_session'),browser=cookie(request,'__Host-zs_p45_browser');
      if(!sess||!browser)return fail(401);
      const rows=await db.prepare(Q.authorizeSession).bind(await sha(sess),await bh(browser),now).all();
      if(rows.results.length!==1)return fail(401);
      return json({fictional:true,csrf:await hmac(env.P45_PROBE_KEY,'csrf:'+sess)});
    }
    if(request.method==='POST'&&u.pathname==='/mock/write'){
      if(request.headers.get('origin')!==origin||['same-site','cross-site'].includes(request.headers.get('sec-fetch-site')))return fail(403);
      const sess=cookie(request,'__Host-zs_p45_session'),browser=cookie(request,'__Host-zs_p45_browser');
      if(!sess||!browser)return fail(401);
      const rows=await db.prepare(Q.authorizeSession).bind(await sha(sess),await bh(browser),now).all();
      if(rows.results.length!==1)return fail(401);
      const csrf=request.headers.get('x-csrf-token')||'';
      if(!tok.test(csrf)||await sha(csrf)!==rows.results[0].csrf_hash)return fail(403);
      return json({fictionalWriteGate:true});
    }
    if(request.method==='POST'&&u.pathname==='/auth/logout'){
      if(request.headers.get('origin')!==origin)return fail(403);
      const sess=cookie(request,'__Host-zs_p45_session'),browser=cookie(request,'__Host-zs_p45_browser');
      if(!sess||!browser)return fail(401);
      const csrf=request.headers.get('x-csrf-token')||'';
      if(!tok.test(csrf)||csrf!==await hmac(env.P45_PROBE_KEY,'csrf:'+sess))return fail(403);
      const r=await db.prepare(Q.logout).bind(now,await sha(sess),await bh(browser),now).run();
      if(changes(r)!==1)return fail(409);
      return json({fictionalLogout:true},200,{'set-cookie':clearCookie('__Host-zs_p45_session')});
    }
    return fail(404);
  }catch{return fail(409)}
}};
async function hmac(key,data){
  const k=await crypto.subtle.importKey('raw',TE.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const x=new Uint8Array(await crypto.subtle.sign('HMAC',k,TE.encode(data)));
  return btoa(String.fromCharCode(...x)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
