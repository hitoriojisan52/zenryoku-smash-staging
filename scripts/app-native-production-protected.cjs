'use strict';
const {createHash}=require('node:crypto');
const kind='zs-protected-sha256-v1',categories=Object.freeze({accountIds:['accountId'],databaseIds:['databaseId'],origins:['origin'],channelIds:['loginChannelId','messagingChannelId'],liffIds:['fullLiffId'],receiptDeploymentIds:['receiptDeploymentId'],receiptFolderIds:['receiptFolderId']});
const knownChannels=Object.freeze(['2012602642','2012771887','2012782629','2012596717']);
const fail=c=>{throw Error('PRODUCTION_PROTECTED_NO_GO_'+c)};
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function digest(k,v){
 if(!Object.hasOwn(categories,k)||typeof v!=='string'||v!==v.trim()||!v||v.length>500)fail('IDENTIFIER');
 return createHash('sha256').update('zs-prod-protected-v1\n'+k+'\n'+v.toLowerCase(),'utf8').digest('hex');
}
function validateHashInventory(input){
 if(!exact(input,['kind','hashes'])||input.kind!==kind||!exact(input.hashes,Object.keys(categories)))fail('INVENTORY');
 const out={};
 for(const k of Object.keys(categories)){
  const a=input.hashes[k];
  if(!Array.isArray(a)||a.length<1||a.length>100||a.some(v=>!hex(v))||new Set(a).size!==a.length||a.some((v,i)=>i&&v<a[i-1]))fail('CATEGORY');
  out[k]=Object.freeze([...a]);
 }
 if(!knownChannels.every(v=>out.channelIds.includes(digest('channelIds',v))))fail('KNOWN_LINE');
 return Object.freeze({kind,hashes:Object.freeze(out)});
}
function hashInventory(raw){
 if(!exact(raw,Object.keys(categories)))fail('INVENTORY');
 const hashes={};
 for(const k of Object.keys(categories)){
  if(!Array.isArray(raw[k])||raw[k].length<1||raw[k].length>100)fail('CATEGORY');
  hashes[k]=[...new Set(raw[k].map(v=>digest(k,v)))].sort();
 }
 return validateHashInventory({kind,hashes});
}
function assertNoProtectedReuse(input,legacy){
 const inventory=validateHashInventory(input.protected).hashes;
 for(const [k,fields] of Object.entries(categories))for(const f of fields)
  if(inventory[k].includes(digest(k,input[f]))&&!(k==='channelIds'&&f==='messagingChannelId'&&legacy?.messagingChannelId==='2012596717'&&input[f]==='2012596717'))fail('REUSED_'+f);
 return true;
}
function inventoryCommitment(input){return createHash('sha256').update(JSON.stringify(validateHashInventory(input)),'utf8').digest('hex')}
module.exports={kind,categories,knownChannels,digest,hashInventory,validateHashInventory,assertNoProtectedReuse,inventoryCommitment};
