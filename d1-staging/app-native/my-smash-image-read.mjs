/** Authenticated card-image read. No public image URL, member ID, LINE ID,
 * or unowned card image is returned. Check live consent on every request. */
import {assertMySmashAccess,scopedMySmashDb} from './my-smash-read.mjs';
import {sanitizeCardJpeg,cardImageHash} from './my-smash-image.mjs';
const fail=code=>{throw Object.assign(Error(code),{code});};
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const rows=async(db,ss)=>{let r;try{r=await db.batch(ss);}catch{fail('unavailable');}if(!Array.isArray(r)||r.length!==ss.length||r.some(x=>x?.success!==true||!Array.isArray(x.results)))fail('unavailable');return r.map(x=>x.results);};
export async function readMySmashImage({db:raw,session:s,body:b,mySmashImageEnabled}){
 if(mySmashImageEnabled!==true)fail('not_found');
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||b.own!==true&&!(typeof b.cardId==='string'&&/^(SR|UR)-[a-f0-9]{64}$/.test(b.cardId)))fail('invalid_input');
 await assertMySmashAccess(raw,s);const db=scopedMySmashDb(raw,s);
 const own=b.own===true,id=s.memberBinding;
 const source=own?'members m':'app_smash_inventory i JOIN app_smash_cards c ON c.card_id=i.card_id JOIN members m ON m.member_id=c.owner_member_id';
 const predicate=own?'m.member_id=?':'i.member_id=? AND i.card_id=? AND i.quantity>0 AND c.rarity IN (\'SR\',\'UR\')';
 const args=own?[id]:[id,b.cardId];
 const suffix=' FROM '+source+" JOIN app_smash_profiles p ON p.member_id=m.member_id LEFT JOIN app_smash_profile_images im ON im.member_id=m.member_id WHERE "+predicate+" AND m.active=1 AND p.consent='accepted'";
 const [res]=await rows(db,[q(db,'SELECT im.jpeg_base64,im.sha256,im.width,im.height,im.bytes,p.version'+suffix,...args)]);
 if(res.length>1)fail('unavailable');
 // For a missing or unowned / anonymized image, return no image, not owner metadata.
 const row=res[0];if(!row||row.jpeg_base64===null){await assertMySmashAccess(raw,s);return {image:null};}
 let pic;try{pic=sanitizeCardJpeg(row.jpeg_base64);if(pic.base64!==row.jpeg_base64||pic.width!==row.width||pic.height!==row.height||pic.bytes!==row.bytes||await cardImageHash(pic.base64)!==row.sha256)fail('unavailable');}catch{fail('unavailable');}
 const [latest]=await rows(db,[q(db,'SELECT im.sha256,p.version'+suffix,...args)]);
 if(latest.length!==1||latest[0].sha256!==row.sha256||latest[0].version!==row.version)fail('conflict');
 await assertMySmashAccess(raw,s);
 return {image:pic};
}
