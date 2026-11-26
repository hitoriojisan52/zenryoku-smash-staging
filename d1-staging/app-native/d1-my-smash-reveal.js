/* Post-commit reveal; preview is a local fixture, not an actual draw. */
(function(w){
 'use strict';
 const rarities=['N','R','SR','UR','LR'];
 const fixtures={N:{name:'はじめのシャトル',artKey:'N-ART-01'},R:{name:'コートの閃光',artKey:'R-ART-01'},SR:{name:'架空メンバーカード',artKey:'S01'},UR:{name:'架空管理者カード',artKey:'S02'},LR:{name:'全力代表ハラ',artKey:'LR-ART-INITIAL'}};
 function create({call,changed}){
  const $=id=>document.getElementById(id),box=$('smashReveal'),intro=$('smashRevealIntro'),result=$('smashRevealResult'),skip=$('smashSkip'),sound=$('smashSound'),demo=$('smashRevealDemo'),play=$('smashRevealDemoPlay'),art=$('smashRevealArt'),logo=$('smashRevealLogo');
  const preview=document.body.dataset.smashAdmin==='true'&&document.body.dataset.smashWrite!=='true';
  let serial=0,timer=null,phase='closed',blocked=true,audio=null,privateImage=null,tones=[];
  sound.checked=false;demo.hidden=!preview;play.disabled=true;
  const reduce=()=>!!w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  function stopTone(){for(const o of tones){try{o.stop();}catch{}}tones=[];}
  function audioReady(){if(!sound.checked)return;try{const C=w.AudioContext||w.webkitAudioContext;if(!C)return;audio??=new C();const p=audio.resume();p?.catch?.(()=>{});}catch{}}
  function beep(rarity){if(!sound.checked||!audio||audio.state!=='running')return;try{stopTone();const now=audio.currentTime,seq=rarity==='LR'?[523,659,784,1047]:[440,660];for(let i=0;i<seq.length;i++){const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=seq[i];g.gain.setValueAtTime(0,now+i*.1);g.gain.linearRampToValueAtTime(.045,now+i*.1+.02);g.gain.exponentialRampToValueAtTime(.001,now+i*.1+.15);o.connect(g);g.connect(audio.destination);o.start(now+i*.1);o.stop(now+i*.1+.17);tones.push(o);}}catch{stopTone();}}
  function controls(d){blocked=d;play.disabled=d||phase!=='closed';sound.disabled=d;}
  function clear(){serial++;if(timer!==null){w.clearTimeout(timer);timer=null;}stopTone();phase='closed';intro.hidden=result.hidden=true;box.hidden=true;art.replaceChildren();if(privateImage)privateImage.src='';privateImage=null;$('smashRevealText').textContent='';logo.hidden=true;skip.textContent='スキップ';play.disabled=blocked;}
  function finish(g,rarity){if(g!==serial||phase!=='intro')return;if(timer!==null){w.clearTimeout(timer);timer=null;}phase='result';intro.hidden=true;result.hidden=false;skip.textContent='閉じる';beep(rarity);changed();}
  function show(c,isDemo=false){if(!c||!rarities.includes(c.rarity)||typeof c.name!=='string'||isDemo&&!preview)return;clear();const g=serial;box.className='smash-reveal '+c.rarity;$('smashRevealRarity').textContent=c.rarity;$('smashRevealText').textContent=c.name;logo.hidden=c.rarity!=='LR';$('smashRevealPreviewNote').hidden=!isDemo;const img=w.SMD1MySmashArt?.image?.(c.artKey);if(img)art.append(img);else art.textContent='🏸';box.hidden=false;phase='intro';intro.hidden=false;skip.textContent='スキップ';
   if(!isDemo&&c.hasImage&&c.cardId&&c.viewerKey){(async()=>{try{const res=await call('image/read',{viewerKey:c.viewerKey,cardId:c.cardId}),p=res?.image;if(g!==serial||phase==='closed'||!p||typeof p.base64!=='string'||p.base64.length>218456||! /^[A-Za-z0-9+/]+={0,2}$/.test(p.base64)||!Number.isInteger(p.bytes)||p.bytes<1||p.bytes>163840||Math.ceil(p.bytes/3)*4!==p.base64.length)return;const im=document.createElement('img');im.alt='カード画像';im.src='data:image/jpeg;base64,'+p.base64;privateImage=im;art.replaceChildren(im);}catch{}})();}
   if(reduce()||typeof w.setTimeout!=='function')finish(g,c.rarity);else timer=w.setTimeout(()=>finish(g,c.rarity),850);changed();
  }
  skip.addEventListener('click',()=>{if(phase==='intro'){finish(serial,$('smashRevealRarity').textContent);}else{clear();changed();}});
  sound.addEventListener('change',()=>{if(sound.checked)audioReady();else stopTone();});
  play.addEventListener('click',()=>{if(!preview||blocked||phase!=='closed')return;const rarity=$('smashRevealDemoRarity').value;if(!rarities.includes(rarity))return;audioReady();show({rarity,...fixtures[rarity]},true);});
  return {show,clear,controls,active:()=>phase!=='closed'};
 }
 w.SMD1MySmashReveal=Object.freeze({create});
})(window);
