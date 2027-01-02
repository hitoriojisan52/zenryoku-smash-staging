import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mySmashPoolQuery as next,managedUrReceipt as nextReceipt,mySmashPoolReady as nextReady} from '../d1-staging/app-native/my-smash-store.mjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {definitions}=require('../scripts/q29-read-index-catalog.cjs');
const oldReceipt=nextReceipt.replace("CAST(json_extract(u.response_json,'$.cardId') AS TEXT)=c.card_id","json_extract(u.response_json,'$.cardId')=c.card_id");
assert.notEqual(nextReceipt,oldReceipt);
const old=next.replaceAll(nextReceipt,oldReceipt);
const oldReady=nextReady.replaceAll(nextReceipt,oldReceipt);
const DDL=`
CREATE TABLE members(member_id TEXT PRIMARY KEY,active INTEGER,is_admin INTEGER);
CREATE TABLE app_smash_profiles(member_id TEXT PRIMARY KEY,consent TEXT,owner_enabled INTEGER,developer_stopped INTEGER);
CREATE TABLE app_developer_accounts(member_id TEXT PRIMARY KEY);
CREATE TABLE app_smash_formal_developer_admin(member_id TEXT PRIMARY KEY);
CREATE TABLE app_smash_cards(card_id TEXT PRIMARY KEY,rarity TEXT,owner_member_id TEXT,enabled INTEGER);
CREATE TABLE app_smash_card_content(card_id TEXT PRIMARY KEY);
CREATE TABLE app_smash_admin_operations(operation_id TEXT PRIMARY KEY,kind TEXT,response_json TEXT CHECK(json_valid(response_json)),after_json TEXT CHECK(json_valid(after_json)));
`;
const scenarios=[];
for(const M of [0,1,50,100,150])for(const L of [0,1,2])for(const h of [0,20,500])for(const policy of ['legacy','managed','cancelled','orphan'])scenarios.push({M,L,h,policy});
for(const {M,L,h,policy} of scenarios){
 const db=new DatabaseSync(':memory:');db.exec(DDL);
 for(let i=0;i<M;i++){
  const m='M'+i;
  db.prepare('INSERT INTO members VALUES(?,?,?)').run(m,+(i%17!==0),+(i%12===1));
  db.prepare('INSERT INTO app_smash_profiles VALUES(?,?,?,?)').run(m,i%15===0?'withdrawn':'accepted',+(i%15!==0),+(i%19===0));
  if(i%12===1&&i%2===1){db.prepare('INSERT INTO app_developer_accounts VALUES(?)').run(m);if(i%24===1)db.prepare('INSERT INTO app_smash_formal_developer_admin VALUES(?)').run(m);}
  db.prepare('INSERT INTO app_smash_cards VALUES(?,?,?,?)').run('SR-'+i,'SR',m,+(i%13!==0));
  if(i%12===1)db.prepare('INSERT INTO app_smash_cards VALUES(?,?,?,?)').run('UR-'+i,'UR',m,+(i%25!==0));
 }
 for(const [r,n] of [['N',50],['R',30],['LR',L]])for(let i=0;i<n;i++){
  const id=r+'-'+String(i+1).padStart(2,'0');db.prepare('INSERT INTO app_smash_cards VALUES(?,?,?,1)').run(id,r,null);db.prepare('INSERT INTO app_smash_card_content VALUES(?)').run(id);
 }
 const op=db.prepare('INSERT INTO app_smash_admin_operations VALUES(?,?,?,?)');
 op.run('nr','nrCatalogRefresh',JSON.stringify({action:'nrCatalogRefresh',N:50,R:30,cancelled:false}),JSON.stringify({catalog:Array(80).fill('fixture'),drawState:'paused'}));
 if(L===2)op.run('lr','lrConfigure',JSON.stringify({version:1}),JSON.stringify({detail:{weights:[{cardId:'LR-01',weight:70},{cardId:'LR-02',weight:30}]}}));
 for(let i=0;i<h;i++){
  let kind=policy!=='legacy'&&i%9===0?['managedUr','managedUrAuto','managedUrAll'][i%3]:'other';
  let j={cardId:policy==='orphan'?'UR-missing':'UR-'+(1+12*(i%Math.max(1,Math.floor(M/12)))),cancelled:policy==='cancelled'||i%18===0};
  op.run('o'+i,kind,JSON.stringify(j),'{}');
 }
 assert.equal(db.prepare('SELECT '+oldReady+' AS ok').get().ok,db.prepare('SELECT '+nextReady+' AS ok').get().ok);
 const before=db.prepare(old).all(),after=db.prepare(next).all();assert.deepEqual(after,before,JSON.stringify({M,L,h,policy}));
 db.exec(definitions[1].sql);
 assert.deepEqual(db.prepare(next).all(),before);
 assert.equal(db.prepare('SELECT '+oldReady+' AS ok').get().ok,db.prepare('SELECT '+nextReady+' AS ok').get().ok);
 const queryPlan=db.prepare('EXPLAIN QUERY PLAN '+next).all();
 assert.ok(queryPlan.some(r=>/SEARCH u USING (?:COVERING )?INDEX app_smash_admin_live_managed_ur/.test(r.detail)));
 // Existing transaction guard compares canonical ordered pool, not a saved cache.
 const p=JSON.stringify(before.map(x=>[x.card_id,x.rarity,x.weight]));
 for(const sql of [old,next])assert.equal(db.prepare("SELECT (SELECT json_group_array(json_array(card_id,rarity,weight)) FROM ("+sql+"))=? AS ok").get(p).ok,1);
 if(h&&M>1){
  db.prepare("UPDATE app_smash_cards SET enabled=0 WHERE card_id='N-01'").run();
  assert.equal(db.prepare("SELECT (SELECT json_group_array(json_array(card_id,rarity,weight)) FROM ("+next+"))=? AS ok").get(p).ok,0);
 }
 db.close();
}
// Edge-case affinity: valid JSON types (including absent/null, boolean,
 // numerical and text values, array/object) versus TEXT-affinity card IDs.
const d=new DatabaseSync(':memory:');d.exec(DDL);
const ids=['0','1','-1','0.0','1.0','true','false','null','UR-1','01','1e3','1000','1000.0','{"x":1}','[1,2]','\u0000','日本語',''];
const values=[undefined,null,true,false,0,-1,1,1.0,1e3,'01','UR-1','日本語','\u0000','',[],[1,2],{}, {x:1}];
for(const id of ids)d.prepare("INSERT INTO app_smash_cards VALUES(?,'UR','F',1)").run(id);
for(const [i,v] of values.entries())d.prepare('INSERT INTO app_smash_admin_operations VALUES(?,?,?,?)').run(String(i),'managedUr',JSON.stringify(v===undefined?{}:{cardId:v}),'{}');
const pair=receipt=>d.prepare("SELECT c.card_id,"+receipt+" AS found FROM app_smash_cards c ORDER BY c.card_id").all();
const baseline=pair(oldReceipt);assert.deepEqual(pair(nextReceipt),baseline);d.exec(definitions[1].sql);assert.deepEqual(pair(nextReceipt),baseline);
d.close();
console.log('Pool exact ordered/readiness and transaction fence:',scenarios.length,'fictional scenarios and JSON affinity PASS, with and without index');
