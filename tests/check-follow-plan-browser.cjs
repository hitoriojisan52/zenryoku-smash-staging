'use strict';
// Exact generated notification UI + dialog + CSS, no live requests or personal data.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
module.exports=async function(assets){
 const markup=assets['live.html'].match(/<dialog id="d1FollowPlanDialog"[\s\S]*?<\/dialog>/)?.[0];assert.ok(markup);
 const css=['style.css','stage-ui.css','d1-management-extension.css','d1-sky-premium.css'].map(k=>assets[k]).join('\n');
 const fixture=String.raw`
 const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],check=(v,m)=>{if(!v)throw Error(m)},flush=async()=>{await Promise.resolve();await Promise.resolve();await Promise.resolve();};
 let calls=0,size=50,fail=false,limited=false,gate=null;
 const days=()=>Array.from({length:6},(_,i)=>({sendDate:'2026-12-'+String(10+i).padStart(2,'0'),practiceDate:'2026-12-'+String(13+i).padStart(2,'0'),practices:i===0?['架空開催A','架空開催B']:['架空開催'],recipients:Array.from({length:i===5?0:size},(_,j)=>({name:j<2?'架空同姓同名':'架空利用者'+j,missing:i===0&&j===0?[1]:i===0?[0,1]:[0]}))}));
 window.SMDate={date:x=>x,dateTimeJst:x=>x};
 window.SMD1Transport={call:async(p,b)=>{check(p==='/api/notification/follow-plan'&&Object.keys(b).length===0,'unexpected request');calls++;if(gate)await gate;if(fail)throw Error();return {checkedAt:'2026-12-02T03:00:00Z',sendEnabled:!limited,limited,days:limited?[]:days()}}};
 `;
 const checks=String.raw`
 (async()=>{try{
 const open=q('#d1FollowPlanOpen'),dialog=q('#d1FollowPlanDialog'),refresh=q('#d1FollowPlanRefresh'),close=q('#d1FollowPlanClose'),list=q('#d1FollowPlanList');
 const cards=()=>all('#d1FollowPlanList article'),details=()=>all('#d1FollowPlanList details'),names=()=>all('#d1FollowPlanList li');
 SMD1NotificationUI.setup({role:'member',notificationAvailable:true});open.click();check(calls===0&&!dialog.open,'member denial');
 SMD1NotificationUI.setup({role:'admin',notificationAvailable:true});open.click();await flush();
 check(calls===1&&cards().length===6&&details().length===5&&details().every(d=>!d.open),'50 / six schedules / initial collapse');
 check(names().length===0,'no initial recipient DOM');const collapsedHeight=cards()[0].getBoundingClientRect().height;check(collapsedHeight<250,'compact initial card');
 check(cards()[5].textContent.includes('0名')&&cards()[5].textContent.includes('通知対象者はいません')&&!cards()[5].querySelector('details'),'zero');
 check(cards()[0].querySelector('.native-follow-plan-count').textContent==='50名','count');
 const first=details()[0],summary=first.querySelector('summary');summary.focus();const opened=new Promise(r=>first.addEventListener('toggle',r,{once:true}));summary.click();await opened;
 check(first.open&&first.querySelectorAll('li').length===50,'expanded all');
 check(first.querySelectorAll('li')[0].textContent.includes('未回答：架空開催B')&&first.querySelectorAll('li')[1].textContent==='架空同姓同名','partial and duplicate name');
 check(cards()[0].getBoundingClientRect().height>collapsedHeight+400&&calls===1,'expanded height, no API');
 summary.click();check(!first.open&&calls===1&&Math.abs(cards()[0].getBoundingClientRect().height-collapsedHeight)<2,'close local');
 check(dialog.scrollWidth<=dialog.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,'no horizontal overflow');
 check(names().length===50,'only opened day rendered');const reopened=new Promise(r=>first.addEventListener('toggle',r,{once:true}));summary.click();await reopened;check(first.open&&names().length===50&&calls===1,'reopen retains exactly one list');details()[1].querySelector('summary').click();size=100;refresh.click();await flush();
 check(calls===2&&details().every(d=>!d.open)&&names().length===0&&cards()[0].querySelector('.native-follow-plan-count').textContent==='100名','refresh collapsed 100');
 const big=details()[0],bigOpened=new Promise(r=>big.addEventListener('toggle',r,{once:true}));big.querySelector('summary').click();await bigOpened;check(big.querySelectorAll('li').length===100&&names().length===100&&calls===2,'100 expanded only once');
 fail=true;refresh.click();await flush();check(!list.querySelector('article')&&!refresh.disabled&&q('#d1FollowPlanStatus').className.includes('error'),'error clears');
 fail=false;limited=true;refresh.click();await flush();check(!cards().length&&q('#d1FollowPlanStatus').textContent.includes('限定検証中'),'limited state');
 limited=false;let release;gate=new Promise(r=>release=r);refresh.click();check(refresh.disabled,'pending');
 SMD1NotificationUI.setup({role:'member',notificationAvailable:true});release();await flush();await new Promise(r=>setTimeout(r,0));check(!dialog.open&&!cards().length&&open.hidden,'role loss / stale response');
 SMD1NotificationUI.setup({role:'admin',notificationAvailable:true});gate=null;open.click();await flush();check(details().every(d=>!d.open)&&cards().length===6,'reopen collapsed');close.click();
 document.getElementById('testResult').textContent='FOLLOW_PLAN_PASS';
 }catch(e){document.getElementById('testResult').textContent='FAIL: '+e.message}})();
 `;
 const html='<!doctype html><meta charset="utf-8"><style>'+css+'</style><body class="stage-ui" data-sky-theme="premium-sport"><button id="d1NoticeOpen"></button><dialog id="d1NoticeHistory"></dialog><button id="d1NoticeClose"></button><button id="d1NoticeRefresh"></button><input id="d1NoticeMonth"><div id="d1NoticeFilters"></div><div id="d1GroupNoticeSettings"></div><button id="d1FollowPlanOpen"></button>'+markup+'<pre id="testResult">PENDING</pre><script>'+fixture+'\n'+assets['d1-notification-ui.js']+'\n'+checks+'</script>';
 const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);assert.ok(bin,'Chromium required');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'follow-plan-'));
 try{const file=path.join(dir,'fixture.html');fs.writeFileSync(file,html);for(const width of [360,400,600]){const run=cp.spawnSync(bin,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-gpu','--window-size='+width+',800','--user-data-dir='+path.join(dir,'chrome-'+width),'--dump-dom','--virtual-time-budget=2000','file://'+file],{encoding:'utf8',timeout:30000,maxBuffer:8*1024*1024});assert.equal(run.status,0,run.error?.message||run.stderr?.slice(-800));assert.match(run.stdout,/<pre id="testResult">FOLLOW_PLAN_PASS<\/pre>/,run.stdout.match(/<pre id="testResult">[^<]*<\/pre>/)?.[0]||'missing result');}}finally{fs.rmSync(dir,{recursive:true,force:true})}
 console.log('Follow plan Chromium: 50/100, six schedules, lazy DOM, 360/400/600px, duplicate/partial/zero, expand/collapse, no API, refresh/error/limited/role loss PASS');
};
