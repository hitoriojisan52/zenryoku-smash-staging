'use strict';
// Layout only: representative fictional data against built and shared CSS.
// The menu/attendance/parking interaction contracts are tested separately.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
module.exports=async assets=>{
 const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);assert.ok(bin,'Chromium required');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'practice-v8-'));
 try{
  const styles=['style.css','stage-ui.css','d1-schedule-master.css','d1-attendance.css','d1-sky-premium.css'];
  for(const f of styles){assert.equal(typeof assets[f],'string',f);fs.writeFileSync(path.join(dir,f),assets[f]);}
  const file=path.join(dir,'fixture.html'),long='長い備考・会場名を途中で折り返して確認します。'.repeat(12);
  fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles.map(f=>'<link rel="stylesheet" href="'+f+'">').join('')+`
   <body class="stage-ui attendance-page" data-sky-theme="premium-sport">
   <main class="attendance-shell">
    <section class="attendance-card"><button class="attendance-card-header">
      <span class="attendance-card-info"><strong class="attendance-date">📅 2027/01/30(土)</strong><span class="attendance-detail">🕒 09:00～12:00</span><span class="attendance-detail">📍架空体育館</span><span class="attendance-parking-badge">駐車場調整中</span><span class="attendance-detail">${long}</span></span>
      <span class="attendance-card-response"><span class="attendance-badge attend">参加</span><span class="participant-card-category">メンバー</span><small class="participation-fee">(800円)</small></span><span class="attendance-chevron">⌄</span>
    </button></section>
    <div id="scheduleList"><section class="schedule-card"><div class="schedule-card-detail"><span>${long}</span><div class="schedule-parking-status-row"><button class="btn-outline schedule-card-parking">駐車場管理</button><span class="schedule-parking-status confirmed">受付終了</span><span class="schedule-parking-status confirmed">確定済</span></div></div><div class="schedule-card-actions"><div class="schedule-card-lock native-notice-toggle schedule-inline-toggle"><span>参加者ロック</span><button aria-pressed="true">ON</button></div><div class="schedule-card-operation-buttons"><button>修正</button><button>削除</button><button>確定</button></div></div></section></div>
   </main>
   <output id="result">PENDING</output><script>
   window.addEventListener('load',()=>{
    const box=s=>document.querySelector(s).getBoundingClientRect(),info=box('.attendance-card-info'),resp=box('.attendance-card-response');
    const c=box('.participant-card-category'),f=box('.participation-fee'),actions=[...document.querySelectorAll('.schedule-card-operation-buttons button')].map(x=>x.getBoundingClientRect());
    const p=box('.schedule-card-parking'),l=box('.schedule-card-lock');
    const good=Math.abs(info.top-resp.top)<2&&info.right<=resp.left&&f.top>=c.bottom&&p.bottom<=l.top+1&&Math.abs(l.left-box('.schedule-card-actions').left)<2&&actions.length===3&&actions.every(x=>x.right<=innerWidth&&Math.abs(x.top-actions[0].top)<2&&(x.top>=l.bottom-1||x.left>=l.right-1&&Math.abs((x.top+x.bottom-l.top-l.bottom)/2)<2))&&document.documentElement.scrollWidth<=innerWidth;
    document.querySelector('#result').textContent=good?'PASS':JSON.stringify({info,resp,c,f,p,l,actions,width:document.documentElement.scrollWidth});
   });</script>`);
  for(const width of [320,360,390,680])await require('./exact-browser-fixture.cjs')({bin,file,width,height:850,profile:path.join(dir,'profile'+width),resultId:'result',expected:'PASS'});
  // Six V4 catalog layouts using the actual rendered sprite, text and tile
  // coordinates. Browser must show every label and pictogram inside its cell.
  const {v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
  const {renderV4}=require('../scripts/app-native-rich-menu-v4.cjs');
  for(const tournament of [false,true]){
   const catalog=v4Catalog({environment:'stage',full:'2012771887-50YzlwL5',tournament,profilePublic:true,gachaPublic:true});
   for(const key of ['member-h-member-0','manager-h-manager','admin-h-admin']){
    const name=key+'-'+tournament,rich=path.join(dir,name+'.html');
    fs.writeFileSync(rich,renderV4(catalog.tiles[key])+`<output id="result" hidden>PENDING</output><script>
    window.addEventListener('load',()=>{
     const issues=[];
     for(const tile of document.querySelectorAll('.tile')){
      const p=tile.querySelector('.panel'),b=p.getBoundingClientRect();
      for(const el of p.querySelectorAll('.art,.label,.brand-copy,.event-copy,.extra-copy,.go')){
       const c=el.getBoundingClientRect();if(c.left<b.left-1||c.right>b.right+1||c.top<b.top-1||c.bottom>b.bottom+1||el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)issues.push(tile.className+':'+tile.textContent.trim()+':'+el.className+':'+JSON.stringify({panel:[b.x,b.y,b.width,b.height],element:[c.x,c.y,c.width,c.height],scroll:[el.scrollWidth,el.scrollHeight]}));
      }
     }
     document.querySelector('#result').textContent=issues.length?issues.join('|'):'PASS';
    });</script>`);
    await require('./exact-browser-fixture.cjs')({bin,file:rich,width:1200,height:810,profile:path.join(dir,name),resultId:'result',expected:'PASS'});
   }
  }
  console.log('V4 rich menu: all six role/tournament layouts, exact 1200x810 canvas and non-clipping content PASS');
  console.log('V8 practice card and attendance: common CSS on 320/360/390/680px');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
};
