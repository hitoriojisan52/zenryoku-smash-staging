'use strict';
// Offline/read-only witness. The caller must independently load and hash the actual
// complete asset set. Never accept receipt claims alone as proof of artwork.
function refreshedCatalogMatches(rows,edits,legacyMatcher,catalog,assets){
 try{
  if(!Array.isArray(rows)||!Array.isArray(edits)||edits.length>10000||catalog.length!==80||Object.keys(assets).length!==80)return false;
  const refreshes=edits.filter(e=>e.kind==='nrCatalogRefresh');
  if(refreshes.length!==1)return false;
  const e=refreshes[0],i=edits.indexOf(e);
  // In managed-card mode, edits after refresh are separate projections; no further
  // legacy base-content edit is authorized. Never replay a refresh twice.
  if(i!==edits.length-1||edits.slice(0,i).some(x=>x.kind!=='editCard'))return false;
  const b=JSON.parse(e.before_json),a=JSON.parse(e.after_json),v=JSON.parse(e.response_json);
  const initialization=b.initialization===true&&v.initialization===true;
  if((initialization?i!==0:b.initialization!==undefined||v.initialization!==undefined)||v.action!=='nrCatalogRefresh'||v.operationId!==e.operation_id||v.N!==50||v.R!==30||v.cancelled===true||!Number.isSafeInteger(b.version)||b.version<1||v.version!==b.version+1||!Number.isSafeInteger(b.drawVersion)||b.drawVersion<1||a.drawState!=='paused'||!Array.isArray(b.rows)||b.rows.length!==(initialization?0:36)||!Array.isArray(a.catalog)||a.catalog.length!==80)return false;
  if(edits.slice(0,i).some(x=>JSON.parse(x.response_json).version>=v.version))return false;
  const before=b.rows.map(x=>({card_id:x.cardId,rarity:x.rarity,owner_member_id:null,enabled:1,display_name:x.name,art_key:x.artKey})).sort((x,y)=>x.card_id<y.card_id?-1:x.card_id>y.card_id?1:0);
  if(!initialization&&!legacyMatcher(before,edits.slice(0,i)))return false;
  const byId=new Map(a.catalog.map(x=>[x.cardId,x])),hashes=new Set(),expected=[];
  if(byId.size!==80)return false;
  const crypto=require('node:crypto');
  for(const c of catalog){
   const x=byId.get(c.cardId),payload=assets['smash-nr-v2-'+c.cardId+'.webp'];
   if(!x||x.rarity!==c.rarity||x.name!==c.name||x.artKey!==c.artKey||typeof payload!=='string'||!/^[0-9a-f]{64}$/.test(x.sha256)||hashes.has(x.sha256)||crypto.createHash('sha256').update(Buffer.from(payload,'base64')).digest('hex')!==x.sha256)return false;
   hashes.add(x.sha256);expected.push([c.cardId,c.rarity,null,1,c.name,c.artKey]);
  }
  expected.sort((x,y)=>x[0]<y[0]?-1:x[0]>y[0]?1:0);
  return JSON.stringify(rows.map(x=>[x.card_id,x.rarity,x.owner_member_id,x.enabled,x.display_name,x.art_key]))===JSON.stringify(expected);
 }catch{return false;}
}
module.exports={refreshedCatalogMatches};
