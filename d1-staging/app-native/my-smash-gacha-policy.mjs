/** My Smash v5.0 reward and single-draw policy.
 * Inputs are server-verified state, not request fields. This module does not
 * change a balance or grant a card. D1 source evidence, operation-ID journal,
 * atomic mutation and replay lookup must enclose its use before activation.
 */
export const RARITIES=Object.freeze(['N','R','SR','UR','LR']);
export const RATE_BASIS_POINTS=Object.freeze({N:5000,R:3000,SR:1500,UR:400,LR:100});
import {nrExpected,nrCardIdOk} from './my-smash-nr-catalog-state.mjs';
const err=code=>{throw Object.assign(Error(code),{code});};
const bool=x=>typeof x==='boolean';
const natural=x=>Number.isSafeInteger(x)&&x>=0;
export function cardEligible({activeMember,consent,ownerEnabled,developerStopped}={}){
 if(![activeMember,ownerEnabled,developerStopped].every(bool)||!['unaccepted','accepted','withdrawn'].includes(consent))err('invalid_state');
 return activeMember&&consent==='accepted'&&ownerEnabled&&!developerStopped;
}
function program(x){if(!['inactive','active','retired'].includes(x))err('invalid_state');return x==='active';}
export function firstCardReward({programState,eligible,alreadyGranted}={}){
 const active=program(programState);
 if(![eligible,alreadyGranted].every(bool))err('invalid_state');
 return active&&eligible&&!alreadyGranted?5:0;
}
export function practiceReward({programState,programActiveAtEnd,eligibleAtEnd,ended,attending,paid,confirmed,category,priorEligiblePracticeCount,bonusEvery=5}={}){
 const active=program(programState);
 if(![programActiveAtEnd,eligibleAtEnd,ended,attending,paid,confirmed].every(bool)||!['member','student','duty','shuttle'].includes(category)||![3,5].includes(bonusEvery)||!natural(priorEligiblePracticeCount)||priorEligiblePracticeCount===Number.MAX_SAFE_INTEGER)err('invalid_state');
 // No current card ON test: an event is judged at scheduled end, not at
 // subsequent settlement. Entire gacha pause is independent of earning.
 const earned=active&&programActiveAtEnd&&eligibleAtEnd&&ended&&attending&&paid&&confirmed;
 return {practice:earned?3:0,duty:earned&&category==='duty'?2:0,shuttle:earned&&category==='shuttle'?2:0,bonus:earned&&(priorEligiblePracticeCount+1)%bonusEvery===0?3:0,counted:earned};
}
export function visitorReward({programState,programActiveAtEnd,eligibleAtEnd,ended,attending,paid,confirmed,approved,ownerMatches,alreadyGrantedForPracticeVisitor}={}){
 const active=program(programState);
 if(![programActiveAtEnd,eligibleAtEnd,ended,attending,paid,confirmed,approved,ownerMatches,alreadyGrantedForPracticeVisitor].every(bool))err('invalid_state');
 return active&&programActiveAtEnd&&eligibleAtEnd&&ended&&attending&&paid&&confirmed&&approved&&ownerMatches&&!alreadyGrantedForPracticeVisitor?3:0;
}
export function duplicateExchangeReward({programState,eligible,quantities,requested}={}){
 const active=program(programState);
 if(!bool(eligible)||!Array.isArray(quantities)||!Array.isArray(requested)||!quantities.length||!requested.length)err('invalid_state');
 if(!active||!eligible)err('forbidden');
 const map=new Map(),seen=new Set();let sum=0;
 for(const x of quantities){if(typeof x?.cardId!=='string'||!x.cardId||!natural(x.quantity)||map.has(x.cardId))err('invalid_state');map.set(x.cardId,x.quantity);}
 for(const x of requested){if(typeof x?.cardId!=='string'||!natural(x.quantity)||x.quantity<1||seen.has(x.cardId)||!map.has(x.cardId)||map.get(x.cardId)-x.quantity<1)err('invalid_input');seen.add(x.cardId);sum+=x.quantity;}
 if(sum!==3)err('invalid_input');
 return 1;
}
export function rarityForRoll(roll){
 if(!natural(roll)||roll>=10000)err('invalid_state');
 let upper=0;for(const rarity of RARITIES){upper+=RATE_BASIS_POINTS[rarity];if(roll<upper)return rarity;}
 err('invalid_state');
}
export function validateDrawPools(pools,nrVersion=1){
 const counts=nrExpected(nrVersion);if(!counts)err('invalid_state');
 if(!pools||typeof pools!=='object'||Array.isArray(pools)||Object.keys(pools).length!==RARITIES.length)err('invalid_state');
 const ids=new Set();
 for(const rarity of RARITIES){
  const cards=pools[rarity];
  if(!Array.isArray(cards))err('invalid_state');
  if(!cards.length)err('gacha_pool_empty');
  if(Object.hasOwn(counts,rarity)&&cards.length!==counts[rarity]||rarity==='LR'&&cards.length>100||cards.length>10000)err('invalid_state');
  if(rarity==='LR'&&!validLrWeights(cards))err('invalid_state');
  for(const card of cards){if(typeof card?.cardId!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(card.cardId)||card.rarity!==rarity||ids.has(card.cardId)||nrVersion===2&&Object.hasOwn(counts,rarity)&&!nrCardIdOk(card.cardId,rarity,nrVersion))err('invalid_state');ids.add(card.cardId);}
 }
}
export function validLrWeights(cards){return Array.isArray(cards)&&cards.length>=1&&cards.length<=100&&cards.every(c=>{const n=c.weight??(cards.length===1?100:0);return Number.isSafeInteger(n)&&n>=1&&n<=100;})&&cards.reduce((n,c)=>n+(c.weight??(cards.length===1?100:0)),0)===100;}
export function lrCardForRoll(cards,roll){if(!validLrWeights(cards)||!natural(roll)||roll>=100)err('invalid_state');let upper=0;for(const c of cards){upper+=c.weight??100;if(roll<upper)return c;}err('invalid_state');}
export function uniformIndexFromWord(word,size){
 if(!natural(word)||word>=2**32||!Number.isSafeInteger(size)||size<1||size>2**32)err('invalid_state');
 const limit=Math.floor(2**32/size)*size;
 return word<limit?word%size:null;
}
function secureIndex(size){
 const word=new Uint32Array(1);
 // Rejection sampling avoids modulo bias for non-power-of-two pools.
 for(let i=0;i<128;i++){crypto.getRandomValues(word);const k=uniformIndexFromWord(word[0],size);if(k!==null)return k;}
 err('unavailable');
}
export function chooseGachaCard({programState,eligible,gachaRunning,balance,formalAdminCount,managedUrConfigured=false,pools,nrVersion=1}={}){
 const active=program(programState);
 if(!bool(eligible)||!bool(gachaRunning)||!Number.isSafeInteger(balance)||!natural(formalAdminCount)||!bool(managedUrConfigured))err('invalid_state');
 if(!active||!eligible)err('forbidden');
 if(!gachaRunning||!managedUrConfigured&&formalAdminCount===0)err('gacha_stopped');
 if(balance<1)err('insufficient_tickets');
 validateDrawPools(pools,nrVersion);
 const rarity=rarityForRoll(secureIndex(10000)),card=rarity==='LR'?lrCardForRoll(pools.LR,secureIndex(100)):pools[rarity][secureIndex(pools[rarity].length)];
 return {rarity,cardId:card.cardId};
}
