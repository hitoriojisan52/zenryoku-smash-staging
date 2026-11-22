// Phase53 Cloudflare native D1 FICTIONAL-only disposable fixture.
// Not a real login/BFF or business API. No LINE, GAS, money, members from real app.
// Binding P53_FRESH_DB may point ONLY at the run-created D1, scoped in runner.
import QUERIES from '../phase51/single-d1-review-queries.json' with {type:'json'};
const MARKER='ZS_PHASE53_TEMP_NATIVE_AUDIT_20261122';
const secure={'cache-control':'no-store','x-content-type-options':'nosniff',
  'content-type':'application/json; charset=utf-8'};
const out=(status,body)=>new Response(JSON.stringify(body),{status,headers:secure});
const bad=(status=409)=>out(status,{error:'synthetic_fixture_rejected'});
const H=/^[a-f0-9]{64}$/;
const CASE=/^CASE_P53_[0-9]{8,15}_[A-Z0-9]{3,18}$/;
const RECEIPT=/^INSPECT_P53_[0-9]{8,15}_[A-Z0-9]{3,18}$/;
const MEMBER=/^P53_MEMBER_[AB]$/;
const expectedKeys=['binding','browser_hash','case_ref','cookie_hash',
  'csrf_hash','inspection_ref','operation','revision','scope','session_hash'];
function parse(input,runId){
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('invalid');
  const keys=Object.keys(input).sort();
  if(JSON.stringify(keys)!==JSON.stringify(expectedKeys))throw Error('extra_data');
  if(input.operation!=='setup.opening'||input.revision!==1||
     !CASE.test(input.case_ref)||!input.case_ref.startsWith('CASE_P53_'+runId+'_')||
     !RECEIPT.test(input.inspection_ref)||!input.inspection_ref.startsWith('INSPECT_P53_'+runId+'_')||
     !['binding','browser_hash','cookie_hash','csrf_hash','scope','session_hash'].every(k=>H.test(input[k])))
    throw Error('bad_reference');
  return input;
}
function bindNamed(db,sql,values){
  const positional=[];
  const body=sql.replace(/:([a-z_]+)/g,(_,name)=>{
    if(!Object.hasOwn(values,name)||values[name]===undefined)throw Error('missing_param');
    positional.push(values[name]);return '?';
  });
  return db.prepare(body).bind(...positional);
}
const changes=r=>Number(r?.meta?.changes??-1);
export default {async fetch(request,env){
  let step='guard';
  try{
    const u=new URL(request.url);
    if(!env.P53_FRESH_DB||env.P53_DISPOSABLE!=='true'||
       !/^[0-9]{8,15}$/.test(env.P53_RUN_ID||'')||
       u.protocol!=='https:'||
       !u.hostname.startsWith('zenryoku-smash-p45-native-fixture-stage.')||
       !u.hostname.endsWith('.workers.dev')||
       u.search||u.hash)return bad(503);
    if(!env.P53_PROBE_KEY||request.headers.get('x-p53-fixture-key')!==env.P53_PROBE_KEY)
       return bad(404);
    const db=env.P53_FRESH_DB;
    step='recognized';
    if(request.method==='GET'&&u.pathname==='/p53/owner')
      return out(200,{marker:MARKER,fictional:true,runId:env.P53_RUN_ID});
    if(request.method==='GET'&&u.pathname==='/p53/state'){
      const q=async(sql)=>await db.prepare(sql).all();
      const members=await q('SELECT member_id,active,is_admin FROM members ORDER BY member_id');
      const fences=await q('SELECT member_id,revision,status FROM p51_authority_fence ORDER BY member_id');
      const sessions=await q('SELECT member_id,authority_revision,revoked_at IS NOT NULL AS revoked FROM p51_bff_session ORDER BY member_id');
      const inspections=await q('SELECT inspection_ref,acknowledged_at IS NOT NULL AS acknowledged FROM p51_inspection ORDER BY inspection_ref');
      const events=await q('SELECT inspection_ref,event_kind FROM p51_inspection_event ORDER BY inspection_ref');
      const authorityEvents=await q('SELECT member_id,revision,kind FROM p51_authority_event ORDER BY member_id,revision');
      const batch=await q('SELECT probe_id FROM p53_batch_probe ORDER BY probe_id');
      return out(200,{members:members.results,fences:fences.results,
        sessions:sessions.results,inspections:inspections.results,
        events:events.results,authorityEvents:authorityEvents.results,
        batch:batch.results});
    }
    if(request.method!=='POST')return bad(405);
    if(request.headers.get('content-type')!=='application/json')return bad(415);
    const raw=await request.text();
    if(raw.length>1400)return bad(400);
    const data=JSON.parse(raw);
    if(u.pathname==='/p53/inspect'||u.pathname==='/p53/ack'){
      const a=parse(data,env.P53_RUN_ID);
      const now=Math.floor(Date.now()/1000);
      const params={...a,now,...(u.pathname==='/p53/inspect'?{finding:'unresolved'}:{})};
      if(u.pathname==='/p53/inspect'){
        step='insert_inspection';
        const x=await bindNamed(db,QUERIES.insertInspection,params).run();
        return out(changes(x)===1?200:409,{changed:changes(x)});
      }
      // Native D1Database.batch: ACK + read event in one transaction.
      // SQL UPDATE's audit trigger is also atomic. A failed trigger aborts batch.
      step='batch_ack';
      // D1 meta.changes includes the AFTER UPDATE audit-trigger INSERT.
      // It can be 2 for ONE updated inspection. Only RETURNING row cardinality
      // proves a single receipt update; never use meta.changes as a winner flag.
      const ack=bindNamed(db,
        QUERIES.acknowledgeInspection+' RETURNING inspection_ref',params);
      const check=db.prepare('SELECT COUNT(*) AS n FROM p51_inspection_event WHERE inspection_ref=?')
        .bind(a.inspection_ref);
      const result=await db.batch([ack,check]);
      const updated=Array.isArray(result[0]?.results)?result[0].results.length:-1;
      const count=Number(result[1]?.results?.[0]?.n||0);
      return out(updated===1&&count===1?200:409,{
        changed:updated,event:count,writeEffects:changes(result[0])
      });
    }
    if(u.pathname==='/p53/role'){
      step='member_role';
      if(JSON.stringify(Object.keys(data||{}).sort())!==JSON.stringify(['member','mode'])||
         !MEMBER.test(data.member)||data.mode!=='demote')return bad(400);
      // Role trigger changes the fence, sessions and audit in this SAME D1.
      // D1 meta.changes includes those side effects, so use RETURNING rows.
      const x=await db.prepare(
        'UPDATE members SET is_admin=0 WHERE member_id=? AND is_admin=1 RETURNING member_id'
      ).bind(data.member).all();
      const members=Array.isArray(x?.results)?x.results.length:-1;
      return out(members===1?200:409,{changed:members,writeEffects:changes(x)});
    }
    if(u.pathname==='/p53/withdraw'){
      step='withdraw';
      if(JSON.stringify(Object.keys(data||{}).sort())!==JSON.stringify(['member'])||
         !MEMBER.test(data.member))return bad(400);
      // Physical withdrawal + tombstone/revocation/audit have multiple effects.
      const x=await db.prepare(
        'DELETE FROM members WHERE member_id=? RETURNING member_id'
      ).bind(data.member).all();
      const members=Array.isArray(x?.results)?x.results.length:-1;
      return out(members===1?200:409,{changed:members,writeEffects:changes(x)});
    }
    if(u.pathname==='/p53/rollback'){
      if(JSON.stringify(Object.keys(data||{}).sort())!=='["probe"]'||
        data.probe!=='fault')return bad(400);
      // First statement is valid, second fails CHECK; no first-row commit.
      const a=db.prepare('INSERT INTO p53_batch_probe(probe_id,value) VALUES(?,?)')
        .bind('P53_FAKE_BATCH_SHOULD_ROLLBACK',1);
      const x=db.prepare('INSERT INTO p53_batch_probe(probe_id,value) VALUES(?,?)')
        .bind('P53_FAKE_BATCH_INVALID',-1);
      await db.batch([a,x]);
      return bad(500); // if returned, caller treats as test failure.
    }
    return bad(404);
  }catch(e){
    // Diagnostics are only an enum and never expose SQL, parameters, tokens,
    // cookies, credentials, user IDs, or secrets. The Worker is temporary.
    const message=String(e?.message||'');
    const reason=/binding|parameter|argument/i.test(message)?'binding':
      /no such table|no such column/i.test(message)?'schema':
      /constraint|CHECK|UNIQUE|FOREIGN KEY/i.test(message)?'constraint':
      /syntax|prepare|SQLITE/i.test(message)?'sql':'other';
    return out(409,{error:'synthetic_fixture_rejected',step,reason});
  }
}};
