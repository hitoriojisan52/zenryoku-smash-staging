/* B: pre-rendered continuous 30fps 3D motion. Common pose independent of rarity; hints are CSS only. */
(function(w){
 'use strict';
 const version='ea0ae220901da8829e15b36a14ba76a0bc060cbd';
 const frames={COMMON:[54,55],N:[49,67],R:[49,67],SR:[40,61],UR:[56,78],LR:[69,96]};
 const keys=Object.keys(frames),plans=Object.freeze(Object.fromEntries(keys.map(r=>[r,Object.freeze({impact:frames[r][0]/30,duration:frames[r][1]/30})])));
 function create(doc,notify=()=>{},enabled=true){
  const videos=Object.fromEntries(keys.map(r=>[r,doc.getElementById('smashMovie'+r)]));
  if(keys.some(r=>!videos[r]||typeof videos[r].play!=='function')||typeof w.requestAnimationFrame!=='function')return null;
  let generation=0,active=null,ticket=null,kind=null,prepared=false,requested=false;
  const reduced=()=>!!w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const ready=r=>!!plans[r]&&!!videos[r]&&videos[r].readyState>=2&&!videos[r].seeking&&!videos[r].error&&Number.isFinite(videos[r].duration)&&Math.abs(videos[r].duration-plans[r].duration)<.15&&videos[r].currentTime<.08;
  const readyAll=()=>keys.every(ready);
  function prepare(){
   if(prepared||reduced())return;const data=w.SMD1MySmashMovieData;if(!data)return;prepared=true;
   for(const r of keys){
    const v=videos[r],src=data[r];if(typeof src!=='string'||!src.startsWith('data:video/mp4;base64,')||src.length>350000)continue;
    try{v.muted=true;v.defaultMuted=true;v.playsInline=true;v.preload='auto';v.src=src;v.load();}catch{}
   }notify();
  }
  for(const v of Object.values(videos))for(const e of ['loadeddata','canplay','error','seeked'])v.addEventListener(e,notify);
  function enable(){
   if(reduced()||requested)return;requested=true;
   if(w.SMD1MySmashMovieData)prepare();
   else{const script=doc.createElement('script');script.async=true;script.src='d1-my-smash-movie-data.js?v='+version;script.addEventListener('load',prepare,{once:true});script.addEventListener('error',notify,{once:true});doc.head.append(script);}
  }
  if(enabled)enable();
  function cancelWatch(){if(ticket!==null){if(kind==='video')active?.cancelVideoFrameCallback?.(ticket);else w.cancelAnimationFrame(ticket);ticket=null;}}
  function stop(){
   generation++;cancelWatch();active=null;
   for(const v of Object.values(videos)){try{v.pause();if(v.currentTime>0)v.currentTime=0;}catch{}v.hidden=true;}
  }
  function start(r,impact,failed){
   if(reduced()||!ready(r))return false;
   stop();const v=videos[r],p=plans[r],g=generation;active=v;v.hidden=false;let settled=false;
   function fail(){if(g!==generation||settled)return;settled=true;stop();failed();}
   function arrive(){if(g!==generation||settled)return;settled=true;cancelWatch();if(r==='COMMON')v.pause();impact();}
   function schedule(){if(g!==generation||settled)return;if(typeof v.requestVideoFrameCallback==='function'){kind='video';ticket=v.requestVideoFrameCallback((_,m)=>{ticket=null;check(m.mediaTime);});}else{kind='raf';ticket=w.requestAnimationFrame(()=>{ticket=null;check(v.currentTime);});}}
   function check(t){if(g!==generation||settled)return;if(v.error){fail();return;}if(t>=p.impact-.0005||(r==='COMMON'&&v.ended)){arrive();return;}if(v.ended){fail();return;}schedule();}
   try{const playing=v.play();if(playing?.catch)playing.catch(fail);schedule();}catch{stop();return false;}
   return true;
  }
  return {ready,readyAll,enable,start,stop,plans,version};
 }
 w.SMD1MySmashMovie=Object.freeze({create,plans,version});
})(window);
