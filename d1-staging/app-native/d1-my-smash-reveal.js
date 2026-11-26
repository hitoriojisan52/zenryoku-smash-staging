/* Post-commit reveal. Silent by design. No redraw on tap, skip or close. */
(function(w){
 'use strict';
 const rarities=['N','R','SR','UR','LR'];
 const fixtures={N:{name:'はじめのシャトル',artKey:'N-ART-01'},R:{name:'コートの閃光',artKey:'R-ART-01'},SR:{name:'架空メンバーカード',artKey:'S01'},UR:{name:'架空管理者カード',artKey:'S02'},LR:{name:'全力代表ハラ',artKey:'LR-ART-INITIAL'}};
 const durations={N:1750,R:1950,SR:2150,UR:2400,LR:2700};
 function create({call,changed}){
  const $=id=>document.getElementById(id),box=$('smashReveal'),tap=$('smashRevealTap'),intro=$('smashRevealIntro'),result=$('smashRevealResult'),skip=$('smashSkip'),demo=$('smashRevealDemo'),play=$('smashRevealDemoPlay'),art=$('smashRevealArt'),logo=$('smashRevealLogo');
  const canvas=$('smashRevealCourt'),lobStatus=$('smashRevealLobStatus'),court=window.SMD1MySmashCourt?.create(canvas);
  const preview=document.body.dataset.smashAdmin==='true'&&document.body.dataset.smashWrite!=='true';
  let serial=0,timer=null,phase='closed',blocked=true,privateImage=null,card=null;
  demo.hidden=!preview;play.disabled=true;
  const reduce=()=>!!w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  function controls(d){blocked=d;play.disabled=d||phase!=='closed';}
  function clear(){serial++;if(timer!==null){w.clearTimeout(timer);timer=null;}phase='closed';card=null;if(court?.reset)court.reset();else court?.stop();canvas.hidden=lobStatus.hidden=true;tap.hidden=intro.hidden=result.hidden=true;if(box.open)box.close();box.hidden=true;art.replaceChildren();if(privateImage)privateImage.src='';privateImage=null;$('smashRevealText').textContent='';$('smashRevealRarity').textContent='';logo.hidden=true;skip.textContent='スキップ';play.disabled=blocked;}
  function finish(g){if(g!==serial||!['lob','waiting','intro'].includes(phase)||!card)return;if(timer!==null){w.clearTimeout(timer);timer=null;}phase='result';court?.stop();canvas.hidden=lobStatus.hidden=true;tap.hidden=intro.hidden=true;result.hidden=false;box.className='smash-reveal '+card.rarity+' smash-reveal-complete';$('smashRevealRarity').textContent=card.rarity;$('smashRevealText').textContent=card.name;logo.hidden=card.rarity!=='LR';skip.textContent='閉じる';
   const c=card,img=w.SMD1MySmashArt?.image?.(c.artKey);if(img)art.append(img);else art.textContent='🏸';
   if(!c.isDemo&&c.hasImage&&c.cardId&&c.viewerKey){(async()=>{try{const res=await call('image/read',{viewerKey:c.viewerKey,cardId:c.cardId}),p=res?.image;if(g!==serial||phase!=='result'||!p||typeof p.base64!=='string'||p.base64.length>218456||! /^[A-Za-z0-9+/]+={0,2}$/.test(p.base64)||!Number.isInteger(p.bytes)||p.bytes<1||p.bytes>163840||Math.ceil(p.bytes/3)*4!==p.base64.length)return;const im=document.createElement('img');im.alt='カード画像';im.src='data:image/jpeg;base64,'+p.base64;privateImage=im;art.replaceChildren(im);}catch{}})();}
   skip.focus?.();changed();
  }
  function waiting(g){if(g!==serial||phase!=='lob')return;phase='waiting';lobStatus.hidden=true;tap.hidden=false;tap.focus?.();changed();}
  function begin(){if(phase!=='waiting'||!card)return;const g=serial;phase='intro';tap.hidden=true;box.className='smash-reveal '+card.rarity+' smash-reveal-playing';skip.focus?.();if(reduce()||typeof w.setTimeout!=='function')finish(g);else if(court&&!canvas.hidden){const length=court.duration?.(card.rarity)??window.SMD1MySmashCourt.duration(card.rarity);court.run(card.rarity,'shot',length,()=>finish(g));timer=w.setTimeout(()=>finish(g),length+1000);}else{intro.hidden=false;timer=w.setTimeout(()=>finish(g),durations[card.rarity]);}changed();}
  function show(c,isDemo=false){if(!c||!rarities.includes(c.rarity)||typeof c.name!=='string'||isDemo&&!preview)return;clear();card={...c,isDemo};box.className='smash-reveal smash-reveal-waiting';$('smashRevealPreviewNote').hidden=!isDemo;box.hidden=false;phase='lob';skip.textContent='スキップ';if(!box.open)box.showModal();if(court){canvas.hidden=false;lobStatus.hidden=false;if(reduce()){if(!court.still('N','waiting',0))canvas.hidden=true;waiting(serial);}else{const g=serial;court.run('N','lob',window.SMD1MySmashCourt.LOB,ok=>{if(g!==serial||phase!=='lob')return;if(!ok)canvas.hidden=true;waiting(g);});}}else waiting(serial);changed();}
  tap.addEventListener('click',begin);
  skip.addEventListener('click',()=>{if(phase==='lob'||phase==='waiting'||phase==='intro')finish(serial);else if(phase==='result'){clear();changed();}});
  box.addEventListener('cancel',e=>e.preventDefault()); // Escape/backdrop cannot bypass reveal.
  play.addEventListener('click',()=>{if(!preview||blocked||phase!=='closed')return;const rarity=$('smashRevealDemoRarity').value;if(rarities.includes(rarity))show({rarity,...fixtures[rarity]},true);});
  return {show,clear,controls,active:()=>phase!=='closed'};
 }
 w.SMD1MySmashReveal=Object.freeze({create});
})(window);
