const assert=require('node:assert/strict');
const vm=require('node:vm');const {lineFriendshipLabel}=require('../scripts/line-friendship-ui.cjs');
const render=vm.runInNewContext('('+lineFriendshipLabel.toString()+')');
const cases=[['following','公式フォロー済','attend'],['blocked','公式未フォロー','absent'],['not_following_or_blocked','公式未フォロー','absent'],['unknown','不明','undecided'],['__proto__','不明','undecided']];
for(const [status,label,cls] of cases){const f={status,checkedAt:'2026-11-29T09:00:00Z'};assert.equal(render(f,()=> '2026/11/29 18:00'),'LINE公式：'+label+'（確認：2026/11/29 18:00）');assert.equal(render(f,null,true).label,label);assert.equal(render(f,null,true).cls,cls);}
assert.equal(render(null),'LINE公式：不明');assert.equal(render(undefined,null,true).cls,'undecided');
console.log('PASS: serialized member status, same labels in details and chips, missing evidence is unknown');
