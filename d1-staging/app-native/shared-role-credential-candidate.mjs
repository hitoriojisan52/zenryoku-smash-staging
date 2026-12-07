// Offline credential component. NOT imported by a Worker route.
// This module intentionally has no weak or automatic fallback. The KDF
// must be supported by the actual runtime and fit its CPU budget before use.
const encoder=new TextEncoder();
const scheme='pbkdf2-sha256-600000-hmac-sha256-v1';
const iterations=600000;
const hex=(bytes)=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const isHex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
const unhex=(v,n)=>{if(!isHex(v,n))throw Error('SHARED_CREDENTIAL_FORMAT');return Uint8Array.from(v.match(/../g),x=>parseInt(x,16))};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const versionOk=v=>Number.isSafeInteger(v)&&v>=1;
const kindOk=k=>k==='pin'||k==='master';
function scopeOk(v){return typeof v==='string'&&/^[a-z0-9][a-z0-9-]{2,63}$/.test(v);}
function inputOk(kind,secret){return typeof secret==='string'&&(kind==='pin'?/^[0-9]{8}$/.test(secret):/^[A-Za-z0-9_-]{12,128}$/.test(secret)&&!/^[0-9]{8}$/.test(secret));}
async function material({kind,secret,scope,version,salt,pepper}){
 if(!kindOk(kind)||!inputOk(kind,secret)||!scopeOk(scope)||!versionOk(version)||!isHex(salt,64)||!isHex(pepper,64))throw Error('SHARED_CREDENTIAL_FORMAT');
 const context=encoder.encode(JSON.stringify(['zs-shared-role-credential-v1',scope,kind,version,salt]));
 // The pepper is server-only, independently provisioned per environment.
 // Derived value is never stored. The final verifier is keyed and bound
 // to purpose, environment, credential kind, version and random salt.
 const key=await crypto.subtle.importKey('raw',unhex(pepper,64),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
 const kdf=await crypto.subtle.importKey('raw',encoder.encode(secret),'PBKDF2',false,['deriveBits']);
 let stretched;
 try{stretched=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:context,iterations},kdf,256));}
 catch{throw Error('SHARED_CREDENTIAL_KDF_UNAVAILABLE');}
 const data=new Uint8Array(context.length+1+stretched.length);
 data.set(context);data.set(stretched,context.length+1);stretched.fill(0);
 return {key,data};
}
const recordKeys=['scheme','kind','scope','version','salt','verifier'];
function validRecord(r){return exact(r,recordKeys)&&r.scheme===scheme&&kindOk(r.kind)&&scopeOk(r.scope)&&versionOk(r.version)&&isHex(r.salt,64)&&isHex(r.verifier,64);}
export async function createCredential({kind,secret,scope,version,pepper}={}){
 const salt=hex(crypto.getRandomValues(new Uint8Array(32)));
 const {key,data}=await material({kind,secret,scope,version,salt,pepper});
 try{return Object.freeze({scheme,kind,scope,version,salt,verifier:hex(await crypto.subtle.sign('HMAC',key,data))});}
 finally{data.fill(0);}
}
export async function verifyCredential({record,kind,secret,scope,version,pepper}={}){
 if(!validRecord(record)||record.kind!==kind||record.scope!==scope||record.version!==version||!isHex(pepper,64))throw Error('SHARED_CREDENTIAL_STATE');
 if(!inputOk(kind,secret))return false;
 const {key,data}=await material({kind,secret,scope,version,salt:record.salt,pepper});
 try{return await crypto.subtle.verify('HMAC',key,unhex(record.verifier,64),data);}
 finally{data.fill(0);}
}
export const sharedCredentialScheme=scheme;
export const sharedCredentialIterations=iterations;
