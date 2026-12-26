/** Presentation-only round cards; business state and names stay with each route. */
(function(root){
 'use strict';
 const states={running:'進行中',planned:'予定',completed:'完了',not_played:'未実施'};
 function el(tag,cls,text){
  const node=document.createElement(tag);node.className=cls;
  if(text!==undefined)node.textContent=text;return node;
 }
 // The authenticated route supplies a presentation-only, exact participant
 // identity. QR has no actor or player callback and keeps plain labels.
 function ownParticipant(actor,people){
  const id=actor?.memberId;
  if(typeof id!=='string'||!id||!Array.isArray(people))return null;
  const hits=people.filter(p=>p?.participationId===id);
  return hits.length===1&&['member','student','duty','shuttle'].includes(hits[0].category)?id:null;
 }
 const playerValue=(id,label,player,active)=>active&&player?player(id):null;
 function courtCard(c,label,player,active){
  const court=el('div','match-court score-court'),head=el('div','score-court-head');
  const kind=Math.max(c.teamA.length,c.teamB.length)===3?'トリダブ':c.teamA.length===1&&c.teamB.length===1?'シングルス':'ダブルス';
  head.append(el('strong','','第'+c.courtNumber+'コート'),el('span','score-format',kind));
  const teams=el('div','score-teams');
  const team=(members,side)=>{
   const box=el('div','match-team score-team-'+side);
   for(const id of members){
    const value=playerValue(id,label,player,active);
    if(value?.own===true&&typeof value.name==='string'){
     const line=el('div','score-player');
     if(typeof value.number==='string'&&value.number)line.append(el('span','score-player-number',value.number+' '));
     line.append(el('span','score-player-own-name',value.name));
     box.append(line);
    }else box.append(el('div','score-player',label(id)));
   }
   return box;
  };
  teams.append(team(c.teamA,'a'),el('div','match-versus score-versus','VS'),team(c.teamB,'b'));
  court.append(head,teams);
  return court;
 }
 function create(){
  let scope=null, signature=null, reset=false, nodes=new Map(), opened=new Map();
  function clear(){
   scope=null;signature=null;reset=false;nodes=new Map();opened=new Map();
  }
  function resetPlans(){
   reset=true;signature=null;
  }
  function render(host,{key,ready,rounds,label,player,emptyText}){
   const fresh=scope!==key;
   if(fresh){clear();scope=key;}
   const courtSignature=(r,c)=>[c.courtNumber,...[c.teamA,c.teamB].map(team=>team.map(id=>[label(id),playerValue(id,label,player,['running','planned'].includes(r.state))]))];
   const snapshot=JSON.stringify([rounds.map(r=>[r.roundNumber,r.state,r.courts.map(c=>courtSignature(r,c))]),emptyText]);
   if(signature===snapshot&&host.children.length)return;
   const scroll=host.scrollTop;
   const focused=document.activeElement?.closest?.('summary[data-score-round]');
   const focusKey=host.contains(focused)?focused?.dataset.scoreRound:null;
   const nextNodes=new Map(),nextOpened=new Map(), ordered=[];
   for(const [i,r] of rounds.entries()){
    const number=String(r.roundNumber), planned=r.state==='planned';
    const running=r.state==='running';
    const contents=JSON.stringify([r.state,r.courts.map(c=>courtSignature(r,c))]);
    const old=nodes.get(number);
    const expanded=planned&&!reset&&(old?.card.tagName==='DETAILS'?old.card.open:opened.get(number)??(fresh&&ready&&i===0));
    let card=old?.contents===contents?old.card:null;
    if(!card){
     card=el(planned?'details':'section','match-round score-round'+(running?' current':''));
     card.dataset.scoreState=Object.hasOwn(states,r.state)?r.state:'not_played';
     const heading=el(planned?'summary':'h2','score-round-head');
     if(planned)heading.dataset.scoreRound=number;
     heading.append(el('span','score-round-number','第'+number+'試合'),el('span','score-status',(running?'● ':'')+(states[r.state]??'未実施')));
     if(planned){
      const chevron=el('span','score-chevron');chevron.setAttribute('aria-hidden','true');
      heading.append(chevron);
      card.addEventListener('toggle',()=>{
       if(nodes.get(number)?.card===card){
        opened.set(number,card.open);
        heading.setAttribute('aria-expanded',String(card.open));
       }
      });
     }
     const courts=el('div','score-courts');for(const c of r.courts)courts.append(courtCard(c,label,player,running||planned));
     card.append(heading,courts);
    }
    if(planned){
     if(card.open!==expanded)card.open=expanded;
     card.firstElementChild.setAttribute('aria-expanded',String(expanded));
     nextOpened.set(number,expanded);
    }
    nextNodes.set(number,{card,contents});ordered.push(card);
   }
   if(!ordered.length&&emptyText)ordered.push(el('p','',emptyText));
   // Preserve existing nodes and focus on unchanged cards during polling.
   for(let i=0;i<ordered.length;i++)if(host.children[i]!==ordered[i])host.insertBefore(ordered[i],host.children[i]??null);
   while(host.children.length>ordered.length)host.lastElementChild.remove();
   opened=nextOpened;nodes=nextNodes;signature=snapshot;reset=false;
   if(!fresh){host.scrollTop=scroll;if(focusKey&&!host.contains(document.activeElement))nodes.get(focusKey)?.card.querySelector('summary')?.focus({preventScroll:true});}
  }
  return {render,clear,resetPlans};
 }
 root.SMMatchScoreboard={create,ownParticipant};
 if(typeof module==='object')module.exports=root.SMMatchScoreboard;
})(typeof window==='object'?window:globalThis);
