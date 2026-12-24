'use strict';
// Exact deployed header and theme; no LINE SDK, account, server or business data.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const fixture=require('./exact-browser-fixture.cjs');
const root=path.resolve(__dirname,'..'),menu=require('../scripts/app-native-miniapp-menu-stage.cjs').stageMenuAssets(root);
const common=[path.join(root,'style.css'),path.join(root,'stage-ui.css'),path.join(root,'d1-staging/app-native/d1-sky-premium.css')].map(p=>fs.readFileSync(p,'utf8'));
const css=[...common,menu['miniapp-menu.css']].join('\n');
const script=String.raw`
 const h=document.querySelector('.menu-header'),footer=document.getElementById('result');
 function check(v,reason){if(!v)throw Error(reason)}
 async function verify(){
  try{
   const q=s=>h.querySelector(s),box=s=>q(s).getBoundingClientRect(),logo=q('img');
   const range=document.createRange();range.selectNodeContents(q('.brand-name'));
   const title=range.getBoundingClientRect(),sub=box('.brand-sub'),button=box('#closeApp'),mark=box('img');
   check(logo.complete&&logo.naturalWidth>0,'logo loads');
   check(q('.brand-name').textContent==='全力☆スマッシュ アプリ'&&q('.brand-sub').textContent==='総合メニュー'&&q('#closeApp').textContent==='✕ 閉じる','V4 labels; brand and close preserved');
   check([title,sub,button,mark].every(r=>r.width>0&&r.left>=0&&r.right<=innerWidth+1),'content fits viewport');
   check(mark.right<=title.left+1&&Math.max(title.right,sub.right)<=button.left+1,'title, logo and close do not overlap');
   check(document.documentElement.scrollWidth<=innerWidth+1,'no horizontal scroll');
   check(getComputedStyle(q('.brand-name')).fontStyle==='italic'&&getComputedStyle(q('.star')).color==='rgb(11, 140, 182)'&&getComputedStyle(q('.brand-sub')).backgroundColor==='rgb(24, 102, 160)','approved D appearance');
   const find=s=>document.querySelector(s);
   const usual=find('.menu-tile[data-span="2"] .label'),parent=find('#roleMenuPanel');
   check(usual&&parent,'actual menu initialized');
   const icons=[];
   for(const [kind,row,url] of [['マイ☆スマッシュ','.smash-row','profile'],['全力ガチャ','.gacha-row','gacha']]){
    const e=find(row),label=e.querySelector('strong'),icon=e.querySelector('.art'),arrow=e.querySelector('.chevron');
    const style=getComputedStyle(e),standard=getComputedStyle(usual),is=getComputedStyle(icon),rect=e.getBoundingClientRect(),ir=icon.getBoundingClientRect(),ar=arrow.getBoundingClientRect();
    check(label.textContent===kind&&arrow.textContent==='›','label and chevron');
    check(['fontSize','fontWeight','lineHeight'].every(k=>getComputedStyle(label)[k]===standard[k]),'standard label metrics');
    check(style.backgroundImage.includes('rgb(217, 243, 255)')&&style.borderTopColor==='rgb(164, 213, 237)'&&style.color==='rgb(23, 75, 118)','approved sky colors');
    const image=new Image();image.src=is.backgroundImage.slice(5,-2);await image.decode();
    check(image.naturalWidth===80&&icon.classList.contains('art-reward-'+url),'fixed icon renders');
    check(Math.abs(rect.width-parent.clientWidth)<2&&ir.left>=rect.left&&ir.right<=label.getBoundingClientRect().left&&ar.right<=rect.right,'full width and icon/chevron inside');
    icons.push(image.src);
   }
   check(icons[0]!==icons[1]&&!!find('.event-band .art-11'),'distinct codes; tournament art remains');
   find('#menu-tab-admin').click();check(!find('.smash-row')&&!find('.gacha-row'),'no leak to other tabs');
   find('#menu-tab-member').click();check(!!find('.smash-row')&&!!find('.gacha-row'),'member tab restored');
   footer.textContent='D_HEADER_PASS';
  }catch(e){footer.textContent='FAIL: '+e.message}
 }
 window.addEventListener('load',verify,{once:true});
`;
const fixtureSetup=`window.liff={init:async()=>{},isLoggedIn:()=>true,getIDToken:()=> 'fictional',getAccessToken:()=> 'fictional'};
window.fetch=async url=>({ok:true,json:async()=>({ok:true,data:url.endsWith('/context')?{state:'ok',role:'admin',displayName:'架空',entries:['mySmash','mySmashGacha','visitor','tournamentEntry','scheduleMaster']}:url.endsWith('/summary')?{practiceState:'none',tournament:'after'}:{challenge:'fixture'}})});`;
const fixtureCss=css.replaceAll('url("/d1-app/liff/sky-premium-icons.webp")','none').replace(
 /\/d1-app\/miniapp-menu\/reward-(profile|gacha)\.svg/g,(_,key)=>'data:image/svg+xml;base64,'+Buffer.from(menu['miniapp-reward-'+key+'.svg']).toString('base64'));
const html=menu['miniapp-menu.html'].replace(/<link\b[^>]*>|<script\b[^>]*><\/script>/g,'')
 .replace('</head>','<style>'+fixtureCss+'</style></head>')
 .replace('/d1-app/miniapp-menu/logo.webp','data:image/webp;base64,'+menu['miniapp-menu-logo.webp'])
 .replace('</body>','<pre id="result" hidden>PENDING</pre><script>'+fixtureSetup+'\n'+menu['miniapp-menu.js']+'\n'+script+'</script></body>');
(async()=>{
 const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);
 assert.ok(bin,'Chromium required');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'miniapp-header-'));
 try{
  const file=path.join(dir,'header.html');fs.writeFileSync(file,html);
  for(const width of [320,360,390,680])await fixture({bin,file,width,height:760,profile:path.join(dir,'chrome-'+width),resultId:'result',expected:'D_HEADER_PASS'});
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 await require('./check-rich-menu-a48-browser.cjs')();
 console.log('Mini App D header: exact deployed markup and stylesheet, widths 320/360/390/680 PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
