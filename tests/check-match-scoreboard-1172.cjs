'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'scoreboard1172-'));
const behavior=`
 const create=window.SMMatchScoreboard.create, host=document.querySelector('#matchBody');
 const check=(v,msg)=>{if(!v)throw Error(msg)};
 const round=(roundNumber,state)=>({roundNumber,state,courts:[
 {courtNumber:1,teamA:['長い架空の選手氏名サンプル', '架空選手甲','架空選手乙'],teamB:['選手３','選手４']},
 {courtNumber:2,teamA:['選手５'],teamB:['選手６']}]});
 const board=create(), draw=(key,ready,rounds,number=false)=>board.render(host,{key,ready,rounds,label:v=>number?'1 '+v:v});
 try {
  draw('a',true,[round(1,'planned'),round(2,'planned'),round(3,'planned')]);
  const [first,second,third]=host.children;
  check(first.open&&!second.open&&!third.open,'first only');
  second.querySelector('summary').click();third.querySelector('summary').click();
  check(second.open&&third.open,'not accordion');
  draw('a',true,[round(1,'planned'),round(2,'planned'),round(3,'planned')]);
  check(host.children[1]===second&&second.open,'same markup and state on refresh');
  draw('a',true,[round(1,'planned'),round(2,'planned'),round(3,'planned')],true);
  check(host.children[1].open&&host.children[2].open&&host.textContent.includes('1 架空選手甲'),'number change updates labels but keeps open plans');
  draw('a',true,[round(1,'planned'),round(2,'planned'),round(3,'planned')]);
  check(!host.textContent.includes('1 架空選手甲'),'names-only renders on toggle off');
  draw('a',false,[round(1,'running'),round(2,'planned'),round(3,'planned'),round(4,'planned')]);
  check(host.firstElementChild.tagName==='SECTION'&&host.firstElementChild.textContent.includes('進行中'),'running is not collapsible');
  check(host.children[1].open&&host.children[2].open&&!host.children[3].open,'preserve existing states on advance');
  check(host.querySelectorAll('[data-score-state="running"] .score-player').length===7,'preserve all player labels');
  check(host.textContent.includes('トリダブ')&&host.textContent.includes('シングルス'),'mixed court type');
  board.resetPlans();
  draw('a',false,[round(1,'running'),round(2,'planned'),round(3,'planned')]);
  check([...host.querySelectorAll('details')].every(d=>!d.open),'regeneration closes all plans');
  draw('b',true,[round(1,'planned'),round(2,'planned')]);
  check(host.firstElementChild.open&&!host.children[1].open,'date resets layout');
  check(document.documentElement.scrollWidth<=innerWidth,'no overflow');
  document.body.dataset.result='PASS';
 }catch(e){document.body.dataset.result=e.message}
`;
// Always exercise the application renderer, even where Chromium is absent.
class Element{
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attrs={};this.events={};this.open=false;this.scrollTop=0;}
 get lastElementChild(){return this.children.at(-1);}
 get firstElementChild(){return this.children[0];}
 get textContent(){return (this.text||'')+this.children.map(c=>c.textContent).join('');}
 set textContent(t){this.text=String(t);}
 append(...xs){for(const x of xs)this.insertBefore(x,null);}
 insertBefore(x,ref){x.remove();const i=ref?this.children.indexOf(ref):-1;this.children.splice(i<0?this.children.length:i,0,x);x.parent=this;}
 remove(){if(this.parent){const a=this.parent.children;a.splice(a.indexOf(this),1);this.parent=null;}}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(k,fn){this.events[k]=fn;}
 contains(x){return !!x&&(x===this||this.children.some(c=>c.contains(x)));}
 querySelector(s){return this.querySelectorAll(s)[0];}
 querySelectorAll(s){
  const parts=s.split(' '), map=(node,selector)=>node.children.flatMap(c=>[
   ...((selector.startsWith('[')?c.dataset.scoreState===selector.match(/"(.+)"/)[1]:selector.startsWith('.')?String(c.className||'').split(' ').includes(selector.slice(1)):c.tagName.toLowerCase()===selector)?[c]:[]),...map(c,selector)]);
  return parts.reduce((items,selector)=>items.flatMap(el=>map(el,selector)),[this]);
 }
 click(){if(this.tagName==='SUMMARY'){this.parent.open=!this.parent.open;this.parent.events.toggle?.();}}
}
const assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(root);
assert.ok(assets['match.html'].indexOf('id="matchParticipantNumbers"')>=0);
assert.ok(assets['match.html'].indexOf('id="matchParticipantNumbers"')<assets['match.html'].indexOf('id="matchWeightedFairness"'));
assert.match(assets['match.js'],/showParticipantNumbers:false/);
const host=new Element('main'),body=new Element('body');
const fake={window:{},document:{createElement:t=>new Element(t),querySelector:()=>host,body,documentElement:{scrollWidth:320}},innerWidth:320};
vm.runInNewContext(fs.readFileSync(path.join(root,'match-scoreboard.js'),'utf8')+'\n'+behavior,fake);
assert.equal(body.dataset.result,'PASS');
const ownBoard=fake.window.SMMatchScoreboard.create(),sameName='同姓同名';
const roster=[{participationId:'M-ONE',category:'member'},{participationId:'M-TWO',category:'student'},{participationId:'PV-ONE',category:'visitor'}];
const r=(state,n)=>({roundNumber:n,state,courts:[{courtNumber:1,teamA:['M-ONE'],teamB:['M-TWO']}]});
let own=fake.window.SMMatchScoreboard.ownParticipant({memberId:'M-ONE'},roster),numbers=true;
const drawOwn=()=>ownBoard.render(host,{key:'own',ready:false,rounds:[r('running',1),r('planned',2),r('completed',3)],label:id=>numbers?(id==='M-ONE'?'1 ':'2 ')+sameName:sameName,player:id=>id===own?{own:true,name:sameName,number:numbers?'1':''}:null});
drawOwn();
assert.equal(host.querySelectorAll('.score-player-own-name').length,2);
assert.ok(host.querySelectorAll('.score-player-own-name').every(x=>x.textContent===sameName));
assert.equal(host.querySelectorAll('.score-player-number').length,2);
numbers=false;drawOwn();assert.equal(host.querySelectorAll('.score-player-number').length,0);
own=fake.window.SMMatchScoreboard.ownParticipant({memberId:'M-TWO'},roster);drawOwn();assert.equal(host.querySelectorAll('.score-player-own-name').length,2);
own=fake.window.SMMatchScoreboard.ownParticipant({memberId:'PV-ONE'},roster);drawOwn();assert.equal(host.querySelectorAll('.score-player-own-name').length,0);
assert.equal(fake.window.SMMatchScoreboard.ownParticipant({memberId:'M-ONE'},[...roster,roster[0]]),null);
assert.equal(fake.window.SMMatchScoreboard.ownParticipant(null,roster),null);
const qr=fake.window.SMMatchScoreboard.create();qr.render(host,{key:'qr',ready:true,rounds:[r('running',1)],label:()=>sameName});
assert.equal(host.querySelectorAll('.score-player-own-name').length,0);
assert.match(assets['match.css'],/score-round\.current \.score-round-number\{font-size:19px\}/);
assert.match(assets['match.css'],/score-player-own-name\{color:#B4242D\}/);
console.log('#1262 exact own name (same names, visitor, QR, role identity, numbering) and score number CSS PASS');
console.log('#1172 scoreboard synthetic DOM: live/ready, independent folds, polling, regenerate and mixed court labels');
const chrome=process.env.CHROMIUM||(process.env.CI?['google-chrome','chromium','chromium-browser'].find(bin=>spawnSync('which',[bin]).status===0):null);
if(chrome)try{
 for(const width of [320,360,390,430,680,1024]){
  const html=`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><style>body{margin:0}${fs.readFileSync(path.join(root,'match.css'),'utf8')}</style><body data-sky-theme=premium-sport><main id=matchBody></main><script>${fs.readFileSync(path.join(root,'match-scoreboard.js'),'utf8')}</script><script>${behavior}</script><script>
if(document.body.dataset.result==='PASS')try{
 const host=document.querySelector('main'),board=window.SMMatchScoreboard.create();
 board.render(host,{key:'f1f2',ready:false,rounds:[1,10,100].map((n,i)=>({roundNumber:n,state:i===0?'running':'planned',courts:[{courtNumber:1,teamA:['A'],teamB:['B']}]})),label:id=>'1 長い氏名長い氏名',player:id=>id==='A'?{own:true,name:'長い氏名長い氏名',number:'1'}:null});
 const current=host.querySelector('.score-round.current .score-round-number'),own=host.querySelector('.score-player-own-name');
 if(!current||getComputedStyle(current).fontSize!=='19px'||!own||getComputedStyle(own).color!=='rgb(180, 36, 45)'||document.documentElement.scrollWidth>innerWidth)throw Error('F1/F2 style or overflow');
}catch(e){document.body.dataset.result=e.message}
</script>`;
  const file=path.join(tmp,width+'.html');fs.writeFileSync(file,html);
  const run=spawnSync(chrome,['--headless','--no-sandbox','--disable-gpu','--no-first-run','--disable-background-networking','--force-device-scale-factor=1','--window-size='+width+',400','--dump-dom','file://'+file],{encoding:'utf8',timeout:20000});
  assert.equal(run.status,0,run.stderr);
  assert.match(run.stdout,/<body[^>]*data-result="PASS"/,run.stdout.match(/<body[^>]*>/)?.[0]);
 }
 console.log('#1172 scoreboard: Chromium 320/360/390/430/680/1024, live/ready, independent folds, polling, regenerate, mixed court labels');
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
