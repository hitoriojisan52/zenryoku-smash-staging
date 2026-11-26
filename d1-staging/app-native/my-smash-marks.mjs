/** Owner-only display preferences. Compare-and-swap protects stale devices.
 * A failed/unknown update is resolved by reloading wallet, never blind retry.
 * No effect on inventory, journal, eligibility, draw or exchange. */
import {assertMySmashAccess,scopedMySmashDb} from './my-smash-read.mjs';
const fail=code=>{throw Object.assign(Error(code),{code});};
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const owned="EXISTS(SELECT 1 FROM app_smash_inventory WHERE member_id=? AND card_id=? AND quantity>0)";
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
async function batch(db,ss){const r=await db.batch(ss);if(!Array.isArray(r)||r.length!==ss.length||r.some(x=>x?.success!==true||!Array.isArray(x.results)))fail('unavailable');return r.map(x=>x.results);}
export async function changeMySmashMark({db:raw,session:s,body:b,mySmashMarksEnabled}){
 if(mySmashMarksEnabled!==true)fail('not_found');
 if(!b||typeof b!=='object'||Array.isArray(b)||!validId(b.cardId)||!Number.isSafeInteger(b.expectedVersion)||b.expectedVersion<0||b.expectedVersion>=Number.MAX_SAFE_INTEGER||!['favorite','acknowledge'].includes(b.action)||Object.keys(b).length!==(b.action==='favorite'?4:3)||b.action==='favorite'&&typeof b.favorite!=='boolean')fail('invalid_input');
 await assertMySmashAccess(raw,s);const db=scopedMySmashDb(raw,s),id=s.memberBinding,card=b.cardId;
 const read=q(db,"SELECT COALESCE(m.favorite,0) AS favorite,COALESCE(m.acknowledged,0) AS acknowledged,COALESCE(m.version,0) AS version FROM app_smash_inventory i LEFT JOIN app_smash_card_marks m ON m.member_id=i.member_id AND m.card_id=i.card_id WHERE i.member_id=? AND i.card_id=? AND i.quantity>0",id,card);
 const [rows]=await batch(db,[read]);if(rows.length!==1)fail('not_found');const old=rows[0];
 if(old.version!==b.expectedVersion)fail('conflict');
 const favorite=b.action==='favorite'?+b.favorite:old.favorite,ack=b.action==='acknowledge'?1:old.acknowledged;
 if(old.favorite===favorite&&old.acknowledged===ack)return {cardId:card,favorite:!!favorite,isNew:!ack,version:old.version};
 let out;try{out=await batch(db,[
  q(db,"INSERT INTO app_smash_card_marks(member_id,card_id,favorite,acknowledged,version) SELECT ?,?,?,?,1 WHERE "+owned+" AND COALESCE((SELECT version FROM app_smash_card_marks WHERE member_id=? AND card_id=?),0)=? ON CONFLICT(member_id,card_id) DO UPDATE SET favorite=excluded.favorite,acknowledged=excluded.acknowledged,version=app_smash_card_marks.version+1 WHERE app_smash_card_marks.version=?",id,card,favorite,ack,id,card,id,card,b.expectedVersion,b.expectedVersion),
  q(db,"SELECT changes() AS changed"),read
 ]);}catch{fail('result_unknown');}
 if(out[1][0]?.changed!==1)fail('conflict');
 const latest=out[2][0];if(!latest||latest.version!==b.expectedVersion+1||latest.favorite!==favorite||latest.acknowledged!==ack)fail('result_unknown');
 await assertMySmashAccess(raw,s);return {cardId:card,favorite:!!favorite,isNew:!ack,version:latest.version};
}
