'use strict';
// Pure partition prototype; does not mutate data or authorize a live request.
// Group by dependency and finish every upload before switching credentials.
const {fixedPlan}=require('../candidate/scripts/t01-transfer-plan.cjs');
const fail=x=>{throw Error('T01_SEGMENTS_'+x)};
const count=x=>x.read?.length??(x.prepare.length+(x.final?1:0)+(x.negative?1:0));
function segmentPlan(plan){
 if(!plan.split)fail('SPLIT_PROOF_REQUIRED_FOR_BODY');const all=[...plan.seeds,...plan.actions,...plan.split,...plan.race],by=new Map(all.map(x=>[x.name,x]));if(by.size!==all.length)fail('DUPLICATE');
 const specs=[
  {id:'split-seed-and-save',roles:['admin'],names:[...plan.seeds.map(x=>x.name),'split-zip-max-save'],requires:[]},
  {id:'pdf-save-read',roles:['admin'],names:['pdf-max-save','pdf-max-read'],requires:[]},
  {id:'six-save',roles:['admin'],names:['six-max-save'],requires:[]},
  {id:'read-public-six-boundary',roles:['admin','member'],names:['six-max-read-1','six-max-read-2','six-max-read-3','six-max-read-4','six-max-read-5','six-max-read-6','six-plus-one','pdf-publish','pdf-max-member-read','pdf-plus-one'],requires:['pdf-save-read','six-save']},
  {id:'xlsx-split-read-race',roles:['admin'],names:['xlsx-max-save','xlsx-max-read','xlsx-plus-one','split-zip-max-read','split-zip-plus-one',...plan.race.map(x=>x.name)],requires:['split-seed-and-save','read-public-six-boundary']}
 ];
 const seen=new Set(),complete=new Set();for(const s of specs){if(s.requires.some(x=>!complete.has(x)))fail('DEPENDENCY');s.items=s.names.map(x=>{if(!by.has(x)||seen.has(x))fail('NAME');seen.add(x);return by.get(x)});s.calls=3*s.roles.length+s.items.reduce((n,x)=>n+count(x),0);if(s.calls>100||s.items.some(x=>x.read?.some(r=>r.role==='member')&&!s.roles.includes('member')))fail('SCOPE');complete.add(s.id);}
 if(seen.size!==all.length||specs.reduce((n,s)=>n+s.calls,0)!==plan.calls+12)fail('COUNT');return specs;
}
module.exports={segmentPlan};
