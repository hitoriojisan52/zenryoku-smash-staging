const assert=require('node:assert/strict');
const vm=require('node:vm');const {lineFriendshipLabel}=require('../scripts/line-friendship-ui.cjs');
// Test the exact serialized function used in the generated D1 member screen.
const render=vm.runInNewContext('('+lineFriendshipLabel.toString()+')');
assert.equal(render(null),null);assert.equal(render({status:'unknown',checkedAt:null}),'LINE公式：未確認');
for(const [status,label] of [['following','フォロー済み'],['blocked','ブロック（イベント確認）'],['not_following_or_blocked','未フォロー・ブロック'],['unknown','未確認']])assert.equal(render({status,checkedAt:'2026-11-29T09:00:00Z'},()=> '2026/11/29 18:00'),'LINE公式：'+label+'（確認：2026/11/29 18:00）');
assert.equal(render({status:'__proto__'}),'LINE公式：未確認');
console.log('PASS: serialized existing member card label, manual unknown, confirmed statuses and disabled feature compatibility');
