/* Post-commit reveal. Silent by design. No redraw on tap, skip or close. */
(function(w){
 'use strict';
 const rarities=['N','R','SR','UR','LR'];
 const fixtures={N:{name:'はじめのシャトル',artKey:'N-ART-01'},R:{name:'コートの閃光',artKey:'R-ART-01'},SR:{name:'架空メンバーカード',artKey:'S01'},UR:{name:'架空管理者カード',artKey:'S02'},LR:{name:'全力代表ハラ',artKey:'LR-ART-INITIAL'}};
 const durations={N:1750,R:1950,SR:2150,UR:2400,LR:2700};
 // The server result is already fixed. This cosmetic hint changes neither pose nor timing.
 const omen=Object.freeze({N:'',R:'',SR:' smash-omen-1',UR:' smash-omen-2',LR:' smash-omen-3'});
 function create({call,changed}){
  const $=id=>document.getElementById(id),box=$('smashReveal'),tap=$('smashRevealTap'),intro=$('smashRevealIntro'),result=$('smashRevealResult'),skip=$('smashSkip'),demo=$('smashRevealDemo'),play=$('smashRevealDemoPlay'),art=$('smashRevealArt'),logo=$('smashRevealLogo');
  const canvas=$('smashRevealCourt'),lobStatus=$('smashRevealLobStatus'),court=window.SMD1MySmashCourt?.create(canvas);
  const preview=document.body.dataset.smashAdmin==='true'&&document.body.dataset.smashWrite!=='true';
  let serial=0,timer=null,phase='closed',blocked=true,privateImage=null,privateState='idle',card=null,preferMovie=false,useMovie=false;
  const demoMode=$('smashRevealDemoMode'),demoStatus=$('smashRevealDemoStatus'),note=$('smashRevealPreviewNote');
  // Adopted A v18 is the normal path. Legacy B is explicit developer comparison only.
  // Old local settings cannot activate B.
  if(demoMode)demoMode.value='A';
  let movie=null;
  function movieStatus(){if(preview&&demoStatus)demoStatus.textContent=demoMode?.value==='B'?(movie?.readyAll?.()?'旧B比較：映像準備済み':'旧B比較：準備中／未対応時はAで再生'):'採用演出：リアルタイム3DCG（動画通信なし）';}
  movie=w.SMD1MySmashMovie?.create(document,movieStatus,false);movieStatus();
  demoMode?.addEventListener('change',()=>{if(preview&&phase==='closed'&&demoMode.value==='B')movie?.enable();movieStatus();});
  demo.hidden=!preview;play.disabled=true;
  const reduce=()=>!!w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  function controls(d){blocked=d;play.disabled=d||phase!=='closed';if(demoMode)demoMode.disabled=d||phase!=='closed';}
  function clear(){serial++;if(timer!==null){w.clearTimeout(timer);timer=null;}phase='closed';card=null;useMovie=false;box.className='smash-reveal';movie?.stop();if(court?.reset)court.reset();else court?.stop();canvas.hidden=lobStatus.hidden=true;tap.hidden=intro.hidden=result.hidden=true;if(box.open)box.close();box.hidden=true;art.replaceChildren();if(privateImage)privateImage.src='';privateImage=null;privateState='idle';$('smashRevealText').textContent='';$('smashRevealCreator').textContent='';art.setAttribute('data-effect','none');$('smashRevealRarity').textContent='';logo.hidden=true;skip.textContent='スキップ';play.disabled=blocked;}
  // Never present the default artwork as a registered private image.
  function renderPrivate(g){
   if(g!==serial||phase!=='result')return;
   if(privateState==='ready'){art.replaceChildren(privateImage);return;}
   const msg=document.createElement('span');msg.setAttribute('role','status');msg.textContent=privateState==='failed'?'画像を取得できませんでした。':'画像を読み込み中…';
   if(privateState==='failed'&&card.cardId&&card.viewerKey){const retry=document.createElement('button');retry.type='button';retry.textContent='画像を再取得';retry.addEventListener('click',()=>{if(g===serial&&phase==='result'&&privateState==='failed')loadPrivate(g);});art.replaceChildren(msg,retry);}
   else art.replaceChildren(msg);
  }
  async function loadPrivate(g){
   if(g!==serial||!card||card.isDemo||!card.hasImage||privateState==='loading'||privateState==='ready')return;
   const c=card;privateState='loading';renderPrivate(g);
   try{
    if(!c.cardId||!c.viewerKey)throw Error('missing image identity');
    const res=await call('image/read',{viewerKey:c.viewerKey,cardId:c.cardId}),p=res?.image;
    if(g!==serial)return;
    if(!p||typeof p.base64!=='string'||p.base64.length>218456||! /^[A-Za-z0-9+/]+={0,2}$/.test(p.base64)||!Number.isInteger(p.bytes)||p.bytes<1||p.bytes>163840||Math.ceil(p.bytes/3)*4!==p.base64.length)throw Error('invalid image');
    const im=document.createElement('img');im.alt='カード画像';im.src='data:image/jpeg;base64,'+p.base64;
    if(typeof im.decode==='function')await im.decode();
    if(g!==serial){im.src='';return;}
    privateImage=im;privateState='ready';
   }catch{if(g!==serial)return;privateState='failed';}
   renderPrivate(g);
  }
  function finish(g,impact=false){if(g!==serial||!['lob','waiting','intro'].includes(phase)||!card)return;if(timer!==null){w.clearTimeout(timer);timer=null;}phase='result';court?.stop();if(!impact)movie?.stop();if(impact!=='court')canvas.hidden=true;lobStatus.hidden=true;tap.hidden=intro.hidden=true;result.hidden=false;box.className='smash-reveal '+card.rarity+' smash-reveal-complete'+(impact?' smash-movie-impact':'');$('smashRevealRarity').textContent=card.rarity;$('smashRevealText').textContent=card.name;$('smashRevealCreator').textContent=card.rarity==='SR'&&card.creatorKana?card.creatorKana:'';art.setAttribute('data-effect',['none','glow','sparkle','warm','mono','cool','vivid','soft','sepia','neon','gold','hologram'].includes(card.effect)?card.effect:'none');logo.hidden=card.rarity!=='LR';skip.textContent='閉じる';
   if(!card.isDemo&&card.hasImage)renderPrivate(serial);
   else{const img=w.SMD1MySmashArt?.image?.(card.artKey);if(img)art.append(img);else art.textContent='🏸';}
   skip.focus?.();changed();
  }
  function waiting(g){if(g!==serial||phase!=='lob')return;if(timer!==null){w.clearTimeout(timer);timer=null;}phase='waiting';lobStatus.hidden=true;tap.hidden=false;tap.focus?.();changed();}
  function begin(){
   if(phase!=='waiting'||!card)return;const g=serial;phase='intro';tap.hidden=true;box.className='smash-reveal '+card.rarity+' smash-reveal-playing';skip.focus?.();
   if(reduce()||typeof w.setTimeout!=='function'){finish(g);return;}
   function realtime(){
    if(g!==serial||phase!=='intro')return;
    if(timer!==null){w.clearTimeout(timer);timer=null;}movie?.stop();useMovie=false;
    if(card.isDemo)note.textContent=preferMovie?'採用A演出（旧B映像未準備・再生不可時の代替）。チケット・カードは変更されません。':'採用A演出（リアルタイム3DCG）。チケット・カードは変更されません。';
    if(court){canvas.hidden=false;const length=court.duration?.(card.rarity)??window.SMD1MySmashCourt.duration(card.rarity);court.run(card.rarity,'shot',length,()=>finish(g),()=>finish(g,'court'));timer=w.setTimeout(()=>finish(g),length+1000);}
    else{intro.hidden=false;timer=w.setTimeout(()=>finish(g),durations[card.rarity]);}
    changed();
   }
   if(useMovie&&movie?.ready(card.rarity)){
    court?.stop();canvas.hidden=true;
    const ok=movie.start(card.rarity,()=>finish(g,true),realtime);
    if(ok){if(card.isDemo)note.textContent='旧B比較（事前生成映像）。チケット・カードは変更されません。';timer=w.setTimeout(()=>finish(g),Math.ceil(movie.plans[card.rarity].duration*1000)+1000);changed();return;}
   }
   realtime();
  }
  function show(c,isDemo=false){
   if(!c||!rarities.includes(c.rarity)||typeof c.name!=='string'||isDemo&&!preview)return;
   clear();preferMovie=isDemo&&preview&&demoMode?.value==='B';card={...c,isDemo};note.textContent='演出確認用です。チケット・カードは変更されません。';box.className='smash-reveal smash-reveal-waiting'+(reduce()?'':omen[c.rarity]);note.hidden=!isDemo;box.hidden=false;phase='lob';skip.textContent='スキップ';if(!box.open)box.showModal();
   const g=serial;
   if(!isDemo&&card.hasImage)void loadPrivate(g);
   // Select one renderer for the whole reveal without checking the actual rarity.
   // If any legacy clip is missing, all rarities use the same adopted A intro.
   function lightLob(){if(g!==serial||phase!=='lob')return;useMovie=false;movie?.stop();if(timer!==null){w.clearTimeout(timer);timer=null;}
    if(court){canvas.hidden=false;lobStatus.hidden=false;if(reduce()){if(!court.still('N','waiting',0))canvas.hidden=true;waiting(g);}else court.run('N','lob',window.SMD1MySmashCourt.LOB,ok=>{if(g!==serial||phase!=='lob')return;if(!ok||!court.still('N','waiting',0))canvas.hidden=true;waiting(g);});}else waiting(g);changed();
   }
   if(preferMovie&&!reduce()&&movie?.readyAll?.()){
    useMovie=true;lobStatus.hidden=false;const ok=movie.start('COMMON',()=>waiting(g),lightLob);
    if(ok){timer=w.setTimeout(lightLob,Math.ceil(movie.plans.COMMON.duration*1000)+900);changed();return;}
   }
   lightLob();
  }
  tap.addEventListener('click',begin);
  skip.addEventListener('click',()=>{if(phase==='lob'||phase==='waiting'||phase==='intro')finish(serial);else if(phase==='result'){clear();changed();}});
  box.addEventListener('cancel',e=>e.preventDefault()); // Escape/backdrop cannot bypass reveal.
  play.addEventListener('click',()=>{if(!preview||blocked||phase!=='closed')return;const rarity=$('smashRevealDemoRarity').value;if(rarities.includes(rarity))show({rarity,...fixtures[rarity]},true);});
  return {show,clear,controls,active:()=>phase!=='closed'};
 }
 w.SMD1MySmashReveal=Object.freeze({create});
})(window);
