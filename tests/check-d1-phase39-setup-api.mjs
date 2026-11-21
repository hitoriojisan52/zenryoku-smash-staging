#!/usr/bin/env node
'use strict';
/** No network, no Cloudflare account, no real LINE users, entirely fictional. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createHash}=require('node:crypto');

const subject='U'+'a'.repeat(32);
const another='U'+'b'.repeat(32);
const token='T'.repeat(40);
const setupKey='k'.repeat(48);
const env={
  LINE_LOGIN_CHANNEL_ID:'fictional-channel',
  PHASE39_BOOTSTRAP_KEY:setupKey,
  PHASE39_BOOTSTRAP_SUB_SHA256:createHash('sha256').update(subject).digest('hex'),
  PHASE39_AUDIT_HMAC_KEY:'h'.repeat(48)
};
const validClaims={iss:'https://access.line.me',aud:env.LINE_LOGIN_CHANNEL_ID,
  sub:subject,exp:Math.floor(Date.now()/1000)+3600};
class FakeD1 {
  constructor(){this.data={members:[],setup:null,ledger:[],audit:[]};this.failAtAudit=false;}
  prepare(sql) {
    const db=this;
    return {
      sql, args:[],
      bind(...args){this.args=args;return this;},
      async first(){
        const x=db.data,a=this.args;
        if(sql.includes('FROM operation_audit WHERE operation_id'))
          return x.audit.find(r=>r.operation_id===a[0])||null;
        if(sql.includes('SELECT COUNT(*) AS c FROM members'))
          return {c:x.members.length};
        if(sql.includes('FROM members WHERE line_user_id'))
          return x.members.find(r=>r.line_user_id===a[0]&&r.active&&r.is_admin)||null;
        if(sql.includes('FROM app_setup_state'))
          return x.setup&&{...x.setup};
        throw Error('unexpected SELECT');
      }
    };
  }
  async batch(items){
    const before=structuredClone(this.data);
    const d=this.data;
    try {
      for(const item of items){
        const q=item.sql, a=item.args;
        if(q.startsWith('INSERT INTO members')){
          if(d.members.some(m=>m.member_id===a[0]||m.line_user_id===a[2]))
            throw Error('member unique');
          d.members.push({member_id:a[0],display_name:a[1],line_user_id:a[2],
            name_kana:a[3],active:1,is_admin:1});
        } else if(q.startsWith('INSERT INTO app_setup_state')){
          if(d.setup||d.members.length!==1||d.ledger.length||d.audit.length)
            throw Error('setup unique/guard');
          d.setup={state:'admin_ready',bootstrap_admin_member_id:a[0],
            generation:1,operation_id:a[1]};
        } else if(q.startsWith('INSERT INTO ledger_rows')){
          if(!d.setup||d.setup.state!=='admin_ready'||d.ledger.length||
              !Number.isSafeInteger(a[2])||a[2]<0) throw Error('opening guard');
          d.ledger.push({row_id:a[0],date:a[1],amount:a[2],actor:a[3]});
        } else if(q.startsWith('UPDATE app_setup_state')){
          if(d.setup&&d.setup.state==='admin_ready'&&d.setup.generation===a[3]&&
             d.members.some(m=>m.member_id===a[4]&&m.active&&m.is_admin)){
            d.setup.state='ready';d.setup.opening_row_id=a[0];
            d.setup.generation++;d.setup.operation_id=a[1];
          }
        } else if(q.startsWith('INSERT INTO operation_audit')){
          if(this.failAtAudit){this.failAtAudit=false;throw Error('mock audit failure');}
          const [operation_id,operation,actor_member_id,,target_id,result_json]=a;
          if(d.audit.some(r=>r.operation_id===operation_id)) throw Error('audit duplicate');
          const match=d.setup&&d.setup.operation_id===operation_id&&
            (operation==='setup.admin' ?
              d.setup.state==='admin_ready'&&
                d.setup.bootstrap_admin_member_id===actor_member_id&&target_id==='app':
              operation==='setup.opening'&&d.setup.state==='ready'&&
                d.setup.opening_row_id===target_id&&
                d.members.some(m=>m.member_id===actor_member_id&&m.active&&m.is_admin));
          if(!match) throw Error('audit guard fail');
          d.audit.push({operation_id,operation,actor_member_id,target_id,result_json});
        } else throw Error('unexpected SQL write');
      }
      return items.map(()=>({success:true}));
    } catch(e) {this.data=before;throw e;}
  }
}
const {handlePhase39Setup}=await import('../d1-staging/phase39/initialization-api.mjs');
const db=new FakeD1();
let claims={...validClaims};
const verifyIdToken=async t => {
  if(t!==token) throw Error('bad idToken');
  return claims;
};
async function invoke(path,body,{actorToken=token,key=setupKey,
  extraHeaders={},dbRef=db}={}){
  const request=new Request('https://test.invalid/d1-pilot/setup/'+path,{
    method:'POST',
    headers:{'content-type':'application/json','authorization':'Bearer '+actorToken,
      'x-setup-authorization':key,...extraHeaders},
    body:JSON.stringify(body)
  });
  const response=await handlePhase39Setup(request,env,{db:dbRef,verifyIdToken});
  return {status:response.status,data:await response.json()};
}
(async()=>{
  const admin={operationId:'OP-ADMIN-00123',expectedGeneration:0,
    displayName:'架空 管理者',nameKana:'カクウ'};
  let x=await invoke('admin',admin,{key:'wrong-bootstrap-key-value-000000000'});
  assert.equal(x.status,403);
  assert.equal(db.data.members.length,0);
  x=await invoke('admin',admin,{actorToken:'X'.repeat(40)});
  assert.equal(x.status,401);
  claims={...validClaims,aud:'forged-channel'};
  x=await invoke('admin',admin);assert.equal(x.status,401);
  claims={...validClaims,exp:1};
  x=await invoke('admin',admin);assert.equal(x.status,401);
  claims={...validClaims,sub:another};
  x=await invoke('admin',admin);assert.equal(x.status,403);
  claims={...validClaims};
  x=await invoke('admin',{...admin,isAdmin:true});assert.equal(x.status,400);
  x=await invoke('admin',{...admin,expectedGeneration:1});assert.equal(x.status,409);
  assert.equal(db.data.members.length,0);

  db.failAtAudit=true;
  x=await invoke('admin',admin);assert.equal(x.status,409);
  assert.equal(db.data.members.length,0);
  assert.equal(db.data.setup,null);
  assert.equal(db.data.audit.length,0);

  x=await invoke('admin',admin);assert.equal(x.status,201);
  const memberId=x.data.memberId;
  assert.equal(x.data.state,'admin_ready');
  assert.equal(db.data.audit.length,1);
  assert.equal(db.data.members.length,1);
  const stored=JSON.stringify(db.data.audit);
  assert.ok(!stored.includes(token)&&!stored.includes(setupKey)&&
    !stored.includes(subject)&&!stored.includes(admin.displayName));

  x=await invoke('admin',admin);assert.equal(x.status,200);
  assert.equal(x.data.memberId,memberId);
  assert.equal(x.data.replayed,true);
  x=await invoke('admin',{...admin,displayName:'別人'});
  assert.equal(x.status,409);
  x=await invoke('admin',{...admin,operationId:'OP-ADMIN-99999'});
  assert.equal(x.status,409);
  assert.equal(db.data.members.length,1);

  const opening={operationId:'OP-OPENING-1234',expectedGeneration:1,
    openingDate:'2027-04-01',amountYen:0};
  x=await invoke('opening',{...opening,amountYen:-1});
  assert.equal(x.status,400);
  x=await invoke('opening',{...opening,amountYen:1.5});
  assert.equal(x.status,400);
  x=await invoke('opening',{...opening,amountYen:'0'});
  assert.equal(x.status,400);
  x=await invoke('opening',{...opening,openingDate:'2027-02-29'});
  assert.equal(x.status,400);
  x=await invoke('opening',{...opening,expectedGeneration:999});
  assert.equal(x.status,409);
  claims={...validClaims,sub:another};
  x=await invoke('opening',opening);assert.equal(x.status,403);
  claims={...validClaims};
  assert.equal(db.data.ledger.length,0);

  db.failAtAudit=true;
  x=await invoke('opening',opening);assert.equal(x.status,409);
  assert.equal(db.data.ledger.length,0);
  assert.equal(db.data.setup.state,'admin_ready');
  assert.equal(db.data.audit.length,1);

  x=await invoke('opening',opening);assert.equal(x.status,201);
  assert.equal(x.data.amountYen,0);
  assert.equal(db.data.setup.state,'ready');
  assert.equal(db.data.setup.generation,2);
  const rowId=x.data.openingRowId;
  x=await invoke('opening',opening);assert.equal(x.status,200);
  assert.equal(x.data.openingRowId,rowId);
  assert.equal(x.data.replayed,true);
  x=await invoke('opening',{...opening,amountYen:100});
  assert.equal(x.status,409);
  x=await invoke('opening',{...opening,operationId:'OP-OPENING-NEW99'});
  assert.equal(x.status,409);
  assert.equal(db.data.ledger.length,1);
  assert.equal(db.data.audit.length,2);

  const source=fs.readFileSync('d1-staging/phase39/initialization-api.mjs','utf8');
  assert.match(source,/oauth2\/v2\.1\/verify/);
  assert.match(source,/db\.batch\(/);
  assert.doesNotMatch(source,/GAS_WEB_APP_URL|SPREADSHEET_ID|google\.com\/spreadsheets/);
  const matrix=JSON.parse(fs.readFileSync('d1-staging/phase38/api-domain-map.json','utf8'));
  assert.ok(matrix.routes.length===47&&matrix.routes.every(r=>r.routing==='GAS_ONLY'));
  console.log('PASS phase39 API mock: LINE claim/channel/subject, bootstrap key, role, '
    +'admin/opening atomics, CAS, retry/replay, invalid yen/date, 47 GAS_ONLY');
})().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
