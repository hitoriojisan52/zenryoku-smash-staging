// Offline candidate: private binding only, not registered in any application
// worker, route, or deployment. No LINE data, D1 binding, role writes or HTTP API.
// The eventual BFF MUST prove current membership, session/CSRF and operation
// authorization, construct pseudonyms and nonces, and recheck credential version
// and role preimages in the final D1 transaction. A verifier response alone
// is never authorization to change any member's role.
import {DurableObject} from 'cloudflare:workers';
import {createCredential,verifyCredential} from './shared-role-credential-candidate.mjs';
const WINDOW=900000,REQUEST_TTL=180000,GLOBAL_LIMIT=30,PERSON_LIMIT=5;
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const kindOk=k=>k==='pin'||k==='master';
const scopeOk=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{2,63}$/.test(v);
const unavailable=()=>({state:'unavailable'});
const invalid=()=>({state:'invalid'});
export class SharedCredentialObjectCandidate extends DurableObject{
 #ctx;#scope;#pepper;#sql;
 constructor(ctx,env){
  super(ctx,env);
  this.#ctx=ctx;this.#scope=env.SHARED_CREDENTIAL_SCOPE;this.#pepper=env.SHARED_CREDENTIAL_PEPPER;
  if(!scopeOk(this.#scope)||!hex(this.#pepper,64)||!ctx.storage?.sql||typeof ctx.storage.transactionSync!=='function')throw Error('SHARED_CREDENTIAL_OBJECT_CONFIGURATION');
  // Only one fixed object ID per environment may carry the rate budget.
  // The caller must never create an object per member or credential.
  if(typeof ctx.id.name==='string'&&ctx.id.name!=='shared-credential-v1:'+this.#scope)throw Error('SHARED_CREDENTIAL_OBJECT_SCOPE');
  this.#sql=ctx.storage.sql;
  this.#sql.exec("CREATE TABLE IF NOT EXISTS attempts (nonce TEXT PRIMARY KEY, actor TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID");
  this.#sql.exec("CREATE INDEX IF NOT EXISTS attempts_at ON attempts(at)");
  this.#sql.exec("CREATE TABLE IF NOT EXISTS failures (actor TEXT PRIMARY KEY, count INTEGER NOT NULL CHECK(count BETWEEN 1 AND 5), until INTEGER NOT NULL) WITHOUT ROWID");
  this.#sql.exec("CREATE INDEX IF NOT EXISTS failures_until ON failures(until)");
 }
 async fetch(){return new Response(null,{status:404});}
 #one(q,...args){return this.#sql.exec(q,...args).toArray()[0]??null;}
 #reserve(v,now){
  return this.#ctx.storage.transactionSync(()=>{
   if(this.#one('SELECT nonce FROM attempts WHERE nonce=?',v.nonce))return {state:'duplicate'};
   this.#sql.exec('DELETE FROM attempts WHERE at<=?',now-WINDOW);
   this.#sql.exec('DELETE FROM failures WHERE until<=?',now);
   const p=this.#one('SELECT count,until FROM failures WHERE actor=?',v.actor);
   if(p?.count>=PERSON_LIMIT)return {state:'person_locked'};
   const n=this.#one('SELECT COUNT(*) AS n FROM attempts').n;
   if(!integer(n)||n>=GLOBAL_LIMIT)return {state:'global_limited'};
   this.#sql.exec('INSERT INTO attempts(nonce,actor,at) VALUES(?,?,?)',v.nonce,v.actor,now);
   // Charge a failure before invoking crypto. Crash/timeout therefore cannot
   // erase the attempt or grant a new guessing opportunity.
   const count=(p?.count??0)+1;
   this.#sql.exec('INSERT INTO failures(actor,count,until) VALUES(?,?,?) ON CONFLICT(actor) DO UPDATE SET count=excluded.count,until=excluded.until',v.actor,count,now+WINDOW);
   return {state:'reserved'};
  });
 }
 #validate(v,mode,now){
  const keys=['actor','nonce','expiresAt','kind','secret','version',...(mode==='verify'?['record']:[])];
  return exact(v,keys)&&hex(v.actor,64)&&hex(v.nonce,64)&&integer(v.expiresAt)&&v.expiresAt>now&&v.expiresAt<=now+REQUEST_TTL&&kindOk(v.kind)&&typeof v.secret==='string'&&v.secret.length<=128&&integer(v.version)&&v.version>=1;
 }
 async #run(v,mode){
  // Serial within one object, even across awaits. No external I/O inside
  // this block. Durable reservations precede crypto, including setup work.
  return this.#ctx.blockConcurrencyWhile(async()=>{
   const now=Date.now();
   if(!this.#validate(v,mode,now))return invalid();
   const reserved=this.#reserve(v,now);if(reserved.state!=='reserved')return reserved;
   try{
    const input={kind:v.kind,secret:v.secret,version:v.version,scope:this.#scope,pepper:this.#pepper};
    const result=mode==='verify'?await verifyCredential({...input,record:v.record}):await createCredential(input);
    if(Date.now()>=v.expiresAt)return {state:'expired'};
    if(result===false)return {state:'rejected'};
    this.#ctx.storage.transactionSync(()=>this.#sql.exec('DELETE FROM failures WHERE actor=?',v.actor));
    return mode==='verify'?{state:'verified',version:v.version}:{state:'derived',record:result};
   }catch{return unavailable();}
  });
 }
 // Only an authorized internal caller may invoke either RPC method.
 // In particular, derive does not establish initial-setup authorization.
 async verify(v){return this.#run(v,'verify');}
 async derive(v){return this.#run(v,'derive');}
}
export const candidateLimits=Object.freeze({windowMs:WINDOW,requestTtlMs:REQUEST_TTL,globalAttempts:GLOBAL_LIMIT,personFailures:PERSON_LIMIT});
