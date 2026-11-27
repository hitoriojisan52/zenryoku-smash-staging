import assert from 'node:assert/strict';
import {NR_CATALOG, LEGACY_CATALOG, NR_COUNTS, planNrCatalogV2} from '../d1-staging/app-native/my-smash-nr-catalog-v2.mjs';
assert.deepEqual(NR_COUNTS,{N:50,R:30});
for(const [rarity,n] of Object.entries(NR_COUNTS)){
 const rows=NR_CATALOG.filter(x=>x.rarity===rarity);
 assert.equal(rows.length,n);
 for(let i=0;i<n;i++){
  assert.equal(rows[i].cardId,rarity+'-'+String(i+1).padStart(2,'0'));
  assert.equal(rows[i].displayNo,rows[i].cardId);
 }
}
for(const k of ['cardId','artKey','name'])assert.equal(new Set(NR_CATALOG.map(x=>x[k])).size,80,k);
assert.ok(NR_CATALOG.every(x=>!x.name.includes('全力☆スマッシュ')&&x.artBrief));
const plan=planNrCatalogV2(LEGACY_CATALOG);
assert.equal(plan.state,'ready');
assert.equal(plan.update.length,36);assert.equal(plan.add.length,44);
assert.equal(plan.update.find(x=>x.before.cardId==='R-12').after.name,'クロスの軌跡');
assert.equal(plan.update.find(x=>x.before.cardId==='N-05').after.name,'ガット');
assert.ok(plan.add.every(x=>!LEGACY_CATALOG.some(y=>y.cardId===x.cardId)));
const before=new Map(LEGACY_CATALOG.map((x,i)=>[x.cardId,i+1]));
const inventory=new Map(before);
const receipts=LEGACY_CATALOG.map(x=>Object.freeze({cardId:x.cardId,rarity:x.rarity}));
const simulated=new Map(LEGACY_CATALOG.map(x=>[x.cardId,{...x}]));
for(const {before:old,after} of plan.update){assert.equal(old.cardId,after.cardId);assert.equal(old.rarity,after.rarity);simulated.set(after.cardId,after);}
for(const x of plan.add)simulated.set(x.cardId,x);
assert.equal(simulated.size,80);
assert.equal([...simulated.values()].filter(x=>x.enabled&&x.rarity==='N').length,50);
assert.equal([...simulated.values()].filter(x=>x.enabled&&x.rarity==='R').length,30);
assert.deepEqual(inventory,before);
for(const receipt of receipts){assert.equal(simulated.get(receipt.cardId).rarity,receipt.rarity);assert.ok(inventory.get(receipt.cardId)>0);}
for(const x of plan.add)assert.ok(!inventory.has(x.cardId));
assert.deepEqual(planNrCatalogV2([...simulated.values()]),{state:'already-applied',update:[],add:[]});
const modified=LEGACY_CATALOG.map((x,i)=>i===0?{...x,name:'開発者編集済み',artKey:'S01'}:x);
assert.equal(planNrCatalogV2(modified).update[0].before.name,'開発者編集済み');
assert.equal(planNrCatalogV2(modified).update[0].before.artKey,'S01');
assert.throws(()=>planNrCatalogV2(LEGACY_CATALOG.slice(1)),/size/);
assert.throws(()=>planNrCatalogV2(LEGACY_CATALOG.map((x,i)=>i===0?{...x,enabled:false}:x)),/invalid legacy/);
assert.throws(()=>planNrCatalogV2(LEGACY_CATALOG.map((x,i)=>i===0?{...x,rarity:'R'}:x)),/invalid legacy/);
assert.throws(()=>planNrCatalogV2(LEGACY_CATALOG.map((x,i)=>i===0?LEGACY_CATALOG[1]:x)),/duplicate/);
assert.throws(()=>planNrCatalogV2([...simulated.values()].map((x,i)=>i===0?{...x,name:'後日編集'}:x)),/differs/);
console.log('NR catalog candidate: PASS (offline plan only)');
