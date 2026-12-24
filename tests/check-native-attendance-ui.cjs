'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path');
(async()=>{
 const assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(path.resolve(__dirname,'..'));
 // Static native HTML stays in the same output and is decorated by the same theme.
 const fs=require('node:fs'),sky=require('../scripts/sky-premium-art.cjs');
 const dialogMarkup=fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/d1-management-dialogs.html'),'utf8');
 const participantMarkup=fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/participants.html'),'utf8').replace(/<title>[^<]*<\/title>/,'<title>全力☆スマッシュ アプリケーション</title>');
 const title='<title>全力☆スマッシュ アプリケーション</title>';
 for(const page of ['live.html','registration.html','attendance.html','participants.html','participants-tall.html','visitor.html','visitor-admin.html','schedule-master.html','my-smash.html','my-smash-gacha.html']){
  assert.deepEqual(assets[page].match(/<title>[^<]*<\/title>/g),[title],page);
 }
 for(const page of ['match.html','match-view.html','guest.html'])assert.deepEqual(assets[page].match(/<title>[^<]*<\/title>/g),['<title>全スマ対戦表</title>'],page);
 assert.match(fs.readFileSync(path.resolve(__dirname,'../live.html'),'utf8'),/<title>全力☆スマッシュ 運用管理（接続試験版）<\/title>/);
 const authSource=fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/auth-bff.mjs'),'utf8');
 assert.ok(authSource.includes(title+'<style nonce='));
 assert.ok(authSource.includes('<title>LINE本人認証エラー</title>'));
 assert.ok(assets['live.html'].includes(sky.decorate('live.html',dialogMarkup)));
 assert.equal(Object.hasOwn(assets,'d1-management-dialogs.html'),false);
 const fitRevision=require('node:crypto').createHash('sha256').update(assets['d1-sky-header-fit.js']).digest('hex');
 const themed=(name,markup)=>sky.decorate(name,markup.replace(/<body\b/,'<body data-sky-theme="premium-sport"').replace('</head>','<link rel="stylesheet" href="d1-sky-premium.css"></head>')).replace('</body>','<script defer src="d1-sky-header-fit.js?v='+fitRevision+'"></script></body>');
 assert.equal(assets['participants.html'],themed('participants.html',participantMarkup));
 assert.equal(assets['participants-tall.html'],themed('participants-tall.html',participantMarkup.replace('sdk.js" async','sdk.js"').replace('src="d1-live-transport.js"','src="d1-participant-tall.js"')));
 // Native roster: both renderers share filter and card header.
 for(const js of ['live.js','d1-participant-view.js']){
  assert.match(assets[js],/SMD1LocalUI\.participantFilter\(/);
  assert.match(assets[js],/SMD1LocalUI\.participantCard\(/);
  assert.match(assets[js],/SMD1LocalUI\.resetParticipantFilter\(/);
 }
 assert.match(assets['live.js'],/function switchParticipantDate_\(\)\{\s*window\.SMD1LocalUI\.resetParticipantFilter/);
 assert.match(assets['live.js'],/function openParticipantManager_\(\)\{\s*window\.SMD1LocalUI\.resetParticipantFilter/);
 for(const page of ['participants.html','participants-tall.html','attendance.html']){
  assert.match(assets[page],/id="participantViewTabsSearch"[^>]*type="search"/);assert.match(assets[page],/id="participantViewTabs"/);assert.match(assets[page],/d1-participant-view\.js/);
 }
 {
  function node(){return {children:[],dataset:{},attributes:{},textContent:'',append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},setAttribute(k,v){this.attributes[k]=v},addEventListener(k,f){this[k]=f}};}
  const search={value:'',disabled:true,oninput:null},window={},document={readyState:'loading',addEventListener(){},createElement:node,getElementById(id){return id==='participantViewTabsSearch'?search:null}};
  vm.runInNewContext(assets['d1-local-ui.js'],{window,document});
  const ui=window.SMD1LocalUI,el=Object.assign(node(),{id:'participantViewTabs'}),rows=[{name:'架空参加',nameKana:'カクウサンカ',category:'member',attendanceStatus:'attend',number:1},{name:'架空未定',category:'member',attendanceStatus:'undecided'},{name:'架空欠席',category:'member',attendanceStatus:'absent'}];let filtered;
  const render=()=>{filtered=ui.participantFilter(el,rows,render)};
  render();assert.equal(filtered[0].name,'架空参加');for(const q of ['かくう','カクウ','ｶｸｳ']){search.value=q;search.oninput();assert.equal(filtered[0].name,'架空参加');}search.value='';search.oninput();assert.equal(el.children.map(b=>b.textContent).join(','),'全件,参加,未定,欠席');
  assert.equal(el.children.map(b=>b.attributes['aria-pressed']).join(','),'false,true,false,false');
  el.children[2].click();assert.equal(filtered[0].name,'架空未定');render();assert.equal(el.children[2].attributes['aria-pressed'],'true');
  ui.resetParticipantFilter(el);render();assert.equal(el.children[1].attributes['aria-pressed'],'true');
  assert.equal(ui.participantFilter(el,[],render).length,0);assert.equal(el.children[1].attributes['aria-pressed'],'true');
  const many=Array.from({length:100},(_,i)=>({name:'架空利用者'+i,attendanceStatus:i%2?'attend':'absent'}));let found;const find=()=>{found=ui.participantFilter(el,many,find)};find();assert.equal(found.length,50);search.value='架空 利用者９９';search.oninput();assert.equal(found.length,1);assert.equal(found[0].name,'架空利用者99');assert.equal(el.children[1].children[0].textContent,'50');search.value='架空利用者98';search.oninput();assert.equal(found.length,0);el.children[0].click();assert.equal(found[0].name,'架空利用者98');ui.suspendParticipantFilter(el);assert.equal(search.disabled,true);assert.equal(search.oninput,null);ui.resetParticipantFilter(el);assert.equal(search.value,'');
  const managed=Object.assign(node(),{id:'participantTabs'}),kana=node(),oldGet=document.getElementById;
  document.getElementById=id=>id==='participantTabsKana'?kana:id==='participantTabsSearch'?search:oldGet(id);
  const managedRows=[...rows,{name:'佐藤欠席',nameKana:'サトウ',attendanceStatus:'absent'},{name:'加藤未定',nameKana:'カトウ',attendanceStatus:'undecided'}];
  let matched;const rm=()=>{matched=ui.participantFilter(managed,managedRows,rm);};ui.resetParticipantFilter(managed);rm();
  assert.equal(matched.length,5);kana.children[2].click();assert.equal(matched.length,2);
  managed.children[2].click();assert.equal(matched[0].name,'加藤未定');
  search.value='ｶﾄｳ';search.oninput();assert.equal(matched.length,1);
  search.value='架空';search.oninput();assert.equal(matched.length,0);
  ui.resetParticipantFilter(managed);rm();assert.equal(matched.length,5);
  for(const p of rows){const c=ui.participantCard(p,'メンバー'),h=c.children[0];assert.equal(h.children[0].children[0].textContent,p.number?'1.':'');assert.equal(h.children[0].children[1].children[0].textContent,p.name);assert.equal(h.children[0].children[1].children[2].textContent,p.nameKana||'カナ未登録');assert.equal(h.children[1].textContent,({attend:'参加',undecided:'未定',absent:'欠席'})[p.attendanceStatus]);}
 }
 {
  const document={getElementById:()=>null,createElement:()=>({children:[],append(...items){this.children.push(...items);}})}, window={};
  require('node:vm').runInNewContext(assets['d1-local-ui.js'],{window,document,location:{pathname:'/d1-app/liff/participant-view.html',search:''}});
  const person={name:'架空参加者',nameKana:'カクウ',attendanceStatus:'attend',number:1,fee:1000};
  function feeNode(p){return window.SMD1LocalUI.participantCard(p,'ビジター').children[0].children[0].children[1].children[1];}
  assert.equal(feeNode(person).children[1].textContent,'(1,000円)');
  for(const attendanceStatus of ['absent','undecided'])assert.equal(feeNode({...person,attendanceStatus}).className,'participant-card-category');
  assert.equal(feeNode({...person,fee:null}).className,'participant-card-category');
  const chips=p=>window.SMD1LocalUI.participantCard(p,'メンバー').children[0].children[0].children[1].children.filter(x=>x.className?.includes('participant-parking-badge'));
  assert.equal(chips({...person,parkingState:'pending'})[0].textContent,'駐車場調整中');
  assert.equal(chips({...person,parkingState:'allowed'})[0].textContent,'駐車場利用可');
  assert.equal(chips({...person,parkingState:'denied'}).length,0);
  assert.equal(chips({...person,parkingState:'allowed',attendanceStatus:'absent'}).length,0);
  assert.match(assets['live.js'],/kana.textContent=p.nameKana\|\|'カナ未登録';[\s\S]*?nameGroup.append\(name,categoryItem,kana\)/);
  assert.match(assets['d1-sky-premium.css'],/#list \.participant-card-name-group\{grid-column:2;display:flex;align-items:baseline/);

  assert.match(assets['attendance.html'],/id="attendanceFee"/);
 }
 assert.match(assets['live.html'],/id="participantTabsSearch"[^>]*type="search"/);assert.match(assets['live.js'],/SMD1LocalUI\.participantManagementDetails\(card,content\)/);
 assert.match(assets['live.html'],/id="d1DutyTodo"/);assert.doesNotMatch(assets['live.html'],/id="d1CollectionProgress"/);assert.match(assets['d1-sky-premium.css'],/native-duty-todo-tile\[data-state=na\]/);assert.match(assets['live.html'],/id="d1CollectionFilter"/);assert.match(assets['live.js'],/function collectionFilter_/);assert.doesNotMatch(assets['match.html'],/id="(?:matchPeopleSearch|matchPeopleCount|matchFixedSearch)"/);assert.match(assets['match.html'],/id="matchPeopleState"/);assert.match(assets['match.css'],/text-decoration:line-through/);assert.match(assets['match.js'],/function filterMatchPeople_/);

 {
  const {dutyTodoSnapshot:f,renderDutyTodo}=require('../scripts/duty-todo-ui.cjs');
  const x={actor:{role:'duty',collectionAvailable:true},pending:new Set(),overview:{practice:{practiceId:'PR-test-001'},participants:Array.from({length:11},(_,i)=>({attending:true,collectionCompleted:i<10})),ledger:{status:'open',expense:3570,expenseRecorded:true,receiptFileId:'',receiptCheckPending:false}}};
  const l=x.overview.ledger;
  const states=()=>f(x).cards.map(c=>c.state);
  assert.deepEqual(states(),['pending','done','pending','pending']);assert.equal(f(x).cards[0].text,'11名中10名');assert.equal(f(x).summary,'1/4 完了');
  l.status='confirmed';assert.deepEqual(states(),['na','done','na','done']);assert.equal(f(x).summary,'2/2 完了');assert.equal(f(x).cards[0].text,'11名中10名・対象外');
  l.status='open';assert.deepEqual(states(),['pending','done','pending','pending']);
  x.overview.participants[10].collectionCompleted=true;l.receiptFileId='attached';assert.equal(f(x).summary,'3/4 完了');l.status='confirmed';assert.equal(f(x).summary,'4/4 完了');
  l.status='open';l.expense=0;for(const saved of [false,true,null,undefined]){l.expenseRecorded=saved;assert.equal(states()[1],'pending');assert.equal(f(x).cards[1].text,'0円');l.status='confirmed';assert.equal(states()[1],'na');l.status='open';}
  l.receiptFileId='';l.receiptCheckPending=true;l.status='confirmed';assert.equal(states()[2],'unknown');assert.equal(f(x).value,null);
  l.receiptCheckPending=false;l.receiptFileId='attached';l.todoEvidenceUnavailable=true;assert.equal(states()[1],'na');assert.equal(states()[2],'unknown');assert.equal(states()[3],'done');assert.equal(f(x).value,null);l.todoEvidenceUnavailable=false;l.receiptFileId='';
  x.paymentNeedsRefresh=true;assert.ok(states().every(s=>s==='unknown'));x.paymentNeedsRefresh=false;x.homeReadFailed=true;assert.equal(f(x).summary,'要確認');x.homeReadFailed=false;
  x.pending.add('payment');assert.ok(states().every(s=>s==='processing'));x.pending.clear();
  x.overview.participants=[];assert.equal(states()[0],'na');
  x.actor.role='member';assert.equal(f(x),null);x.actor.role='admin';assert.ok(f(x));x.homeAccessDenied=true;assert.equal(f(x),null);
  console.log('Duty TODO: collection count, confirmed exclusions, reopening, zero evidence, pending/unknown and role gate PASS');
 }
 // Exercise the exact generated local visibility functions without any API requests.
 {
  const home=assets['live.js'],match=assets['match.js'],access=assets['live-access-v2.js'];
  const extract=(src,name,next)=>{const a=src.indexOf('function '+name+'('),b=src.indexOf('function '+next+'(',a);assert.ok(a>=0&&b>a,name);return src.slice(a,b)};
  const cashRows=Array.from({length:50},(_,i)=>({checked:i%2===0,hidden:false,classList:{contains(k){return k==='checked'&&cashRows[i].checked}}}));
  const buttons=['all','uncollected','complete'].map(filter=>({dataset:{filter},setAttribute(k,v){this[k]=v}})),group={dataset:{},querySelectorAll:()=>buttons},list={scrollTop:300,querySelectorAll:()=>cashRows};
  const cash={ $:id=>id==='list'?list:group };vm.createContext(cash);vm.runInContext(extract(home,'collectionFilter_','renderHome'),cash);
  cash.collectionFilter_('uncollected',true);assert.equal(cashRows.filter(r=>!r.hidden).length,25);assert.equal(list.scrollTop,0);assert.equal(buttons[1]['aria-pressed'],'true');
  cashRows[1].checked=true;assert.equal(cashRows[1].hidden,false);cash.collectionFilter_('complete');assert.equal(cashRows.filter(r=>!r.hidden).length,26);cash.collectionFilter_('all');assert.ok(cashRows.every(r=>!r.hidden));
  assert.doesNotMatch(home.slice(home.indexOf('async function setPayment('),home.indexOf('function setupLongPress(')),/collectionFilter_\(/);
  const footerNodes=Object.fromEntries(['adjustment','adjustmentDirection','expense','income','adjustmentDisplay','expenseDisplay','balance','completedCount'].map(id=>[id,{value:0,removeAttribute(k){delete this[k]}}]));
  const state={overview:{participants:Array.from({length:50},(_,i)=>({attending:true,collectionCompleted:i<25,fee:500})),ledger:{balance:0,income:0,expense:0}},paymentNeedsRefresh:false};
  const footer={$:id=>footerNodes[id],S:state,yen:x=>String(x)};vm.createContext(footer);const adjust=home.split('\n').find(line=>line.startsWith('function adjustmentValue_(){'));assert.ok(adjust);vm.runInContext(adjust+'\n'+home.slice(home.indexOf('function updateFooter('),home.indexOf('async function setPayment(')),footer);footer.updateFooter();assert.equal(footerNodes.completedCount.textContent,'集金完了：25名');
  const matchRows=Array.from({length:30},(_,i)=>({dataset:{status:i%2?'include':'exclude'}}));const mn={matchPeopleState:{value:'all'},matchPeople:{querySelectorAll:()=>matchRows}};
  const mc={$:id=>mn[id]};vm.createContext(mc);vm.runInContext(extract(match,'filterMatchPeople_','selectOptions'),mc);mc.filterMatchPeople_();assert.equal(matchRows.filter(x=>!x.hidden).length,30);mn.matchPeopleState.value='exclude';mc.filterMatchPeople_();assert.equal(matchRows.filter(x=>!x.hidden).length,15);assert.equal(matchRows[0].hidden,false);
  const selection={value:'',disabled:false,options:[],replaceChildren(...a){this.options=a;this.value='';},add(o){this.options.push(o);}};
  const fixed={$:()=>selection,Option:function(text,value){this.text=text;this.value=value;}};vm.createContext(fixed);vm.runInContext(extract(match,'selectOptions','render'),fixed);
  const roster=Array.from({length:30},(_,i)=>({number:i+1,displayName:'架空'+i,participationId:'P'+i}));fixed.selectOptions('groupMember1',roster,'選択',false);assert.equal(selection.options.length,31);fixed.selectOptions('groupMember1',roster,'選択',true);assert.equal(selection.value,'');assert.equal(selection.disabled,true);assert.equal(selection.options.length,31);
  assert.match(match,/new URLSearchParams\(location.search\).get\('from'\)!=='line'/);
  const closeLine=match.split('\n').find(s=>s.includes("$('matchClose').addEventListener('click'"));assert.ok(closeLine);
  for(const [search,view,expected] of [['?from=line',false,'line'],['',false,'menu'],['',true,'line']]){let click,closed=0;const location={search,href:''};vm.runInNewContext(closeLine,{$:()=>({addEventListener(_n,fn){click=fn;}}),S:{busy:false},SMMatchConfirm:{isOpen:()=>false},nativeReadOnly:()=>view,URLSearchParams,location,window:{liff:{isInClient:()=>true,closeWindow(){closed++;}}}});click();assert.equal(closed,expected==='line'?1:0);assert.equal(location.href,expected==='menu'?'/d1-app/liff/live.html#manage':'');}
  assert.match(match,/epoch!==nativeMatchReadEpoch\|\|S.practiceId!==id/);
  const applicants=Array.from({length:50},(_,i)=>({dataset:{pendingName:'架空'+i,pendingKana:'サトウ'+i}}));const pn={memberAccessPendingSearch:{value:'さとう４９'},memberAccessPending:{querySelectorAll:()=>applicants},memberAccessPendingCount:{textContent:''}};
  const pc={$:id=>pn[id]},ps=access.split('\n').find(line=>line.includes('function filterPendingApplications_(){'));assert.ok(ps);vm.createContext(pc);vm.runInContext(ps,pc);pc.filterPendingApplications_();assert.equal(pn.memberAccessPendingCount.textContent,'1 / 50件');assert.equal(applicants[49].hidden,false);pn.memberAccessPendingSearch.value='不存在';pc.filterPendingApplications_();assert.equal(pn.memberAccessPendingCount.textContent,'0 / 50件（該当なし）');pn.memberAccessPendingSearch.value='';pc.filterPendingApplications_();assert.equal(pn.memberAccessPendingCount.textContent,'50 / 50件');
 }
 // Fixed roster fairness: exact existing engine, deterministic fictional 40/50/100 people, four courts.
 const engine=(await import('../d1-staging/app-native/match-engine.mjs')).default;
 for(const n of [40,50,100]){
  const people=Array.from({length:n},(_,i)=>({participationId:'P'+i,displayName:'架空'+i,attending:true,category:'member'})),settings={enabledCourts:[1,2,3,4],excludedIds:[],fixedGroups:[{groupId:'G1',participationIds:['P0','P1']}]},history=[],counts=Object.fromEntries(people.map(p=>[p.participationId,0]));
  for(let k=1;k<=12;k++){const round=engine.generateOne(people,settings,history,k,1234+k*7919,120),ids=round.courts.flatMap(c=>[...c.teamA,...c.teamB]);assert.equal(ids.length,16);assert.equal(new Set(ids).size,16);assert.equal(ids.includes('P0'),ids.includes('P1'));if(ids.includes('P0'))assert.ok(round.courts.some(c=>[c.teamA,c.teamB].some(x=>x.includes('P0')&&x.includes('P1'))));for(const id of ids)counts[id]++;history.push(round);}
  const vals=Object.values(counts),min=Math.min(...vals),max=Math.max(...vals);assert.ok(min>=1);assert.ok(max-min<=(n===100?2:1));console.log('Multiuser match engine: '+n+' people, 12 rounds, min/max='+min+'/'+max);
 }
 {
  for(const page of ['live.html','visitor-admin.html'])assert.match(assets[page],/id="visitorAdminSearch"[^>]*type="search"/);
  assert.doesNotMatch(assets['live.html'],/id="d1AllVisitorSearch"/);
  for(const js of ['visitor-approval.js','d1-visitor-admin-review.js'])assert.match(assets[js],/SMD1LocalUI\?\.visitorSearch\(target,rows\)/);
  const w={},search={value:'',dataset:{},disabled:true},count={textContent:''},practice={value:'PR1'};
  const doc={readyState:'loading',addEventListener(){},getElementById(id){return {visitorAdminSearch:search,visitorAdminSearchCount:count,visitorAdminPractice:practice}[id]}};
  vm.runInNewContext(assets['d1-local-ui.js'],{window:w,document:doc});
  const rows=Array.from({length:100},(_,i)=>({name:'架空ビジター'+i,nameKana:'ビジター'+i,requestedByName:'架空申請者'+(i%5),requestedByNameKana:'シンセイ'+(i%5)}));
  const target={id:'visitorAdminCards',children:rows.map(()=>({hidden:false}))};
  w.SMD1LocalUI.visitorSearch(target,rows);search.value='架空 ビジター９９';search.oninput();assert.equal(target.children.filter(c=>!c.hidden).length,1);assert.equal(count.textContent,'1 / 100件');
  search.value='しんせい４';search.oninput();assert.equal(target.children.filter(c=>!c.hidden).length,20);
  const stale=search.oninput;target.children=[];stale();assert.equal(target.children.length,0);assert.equal(count.textContent,'');
  practice.value='PR2';target.children=rows.map(()=>({hidden:false}));w.SMD1LocalUI.visitorSearch(target,rows);assert.equal(search.value,'');assert.equal(target.children.filter(c=>!c.hidden).length,100);
  w.SMD1LocalUI.suspendVisitorSearch('visitorAdmin',true);assert.equal(search.disabled,true);assert.equal(search.oninput,null);
 }
 console.log('Multiuser local controls: collection stable visibility and unknown progress; match/registration search PASS');
 console.log('Unified native roster: shared header/filter, order, selection, refresh, reset, zero rows PASS');
 const manualOpen=assets['live.html'].match(/<button\b[^>]*id="d1ManualMemberOpen"[^>]*>[\s\S]*?<\/button>/)?.[0];
 assert.ok(manualOpen);assert.match(manualOpen,/<button\b[^>]*hidden disabled[^>]*>/);assert.match(manualOpen,/<button\b[^>]*data-sky-icon="visitorAdmin"/);assert.equal(manualOpen.replace(/<[^>]+>/g,''),'📝 手動利用者登録');
 for(const [prefix,label] of [['d1FollowPlan','📨 フォロー通知予定'],['d1GroupConfig','📨 配信グループ名'],['d1ManualMember','📝 手動利用者登録']]){
  const live=assets['live.html'],open=live.match(new RegExp('<button[^>]*id="'+prefix+'Open"[^>]*>[\\s\\S]*?</button>'))?.[0],dialog=live.match(new RegExp('<dialog[^>]*id="'+prefix+'Dialog"[^>]*>[\\s\\S]*?</dialog>'))?.[0];
  assert.ok(open&&dialog,prefix);assert.match(open,/<button\b[^>]*hidden disabled/);assert.equal(open.replace(/<[^>]+>/g,'').trim(),label,prefix);const title=dialog.match(/<h2[^>]*>[\s\S]*?<\/h2>/)?.[0];assert.ok(title,prefix);assert.equal(title.replace(/<[^>]+>/g,'').trim(),label,prefix);
 }
 assert.match(assets['live.html'],/id="d1ManualMemberLine"[\s\S]*id="d1ManualMemberName"[\s\S]*id="d1ManualMemberKana"[\s\S]*id="d1ManualMemberConfirm"/);
 assert.match(assets['live.js'],/SMD1ManualMember\?\.setup\(S.actor\)/);
 assert.doesNotMatch(assets['registration.html'],/d1ManualMember/);
 for(const html of ['live.html','schedule-master.html']){
  const toolbar=assets[html].match(/<div class="schedule-list-toolbar">[\s\S]*?<\/div>/)?.[0];
  assert.ok(toolbar,html);
  assert.match(toolbar,/<button id="scheduleAdd"[^>]*>[^<]*<\/button><button id="scheduleCopy"[^>]*disabled>[^<]*<\/button><button id="scheduleLineShare"[^>]*disabled>LINE共有<\/button>/);
  assert.equal((assets[html].match(/id="scheduleReload"/g)||[]).length,1);
 }
 assert.match(assets['dialog-close.js'],/scheduleDialog:\['scheduleReload'\]/);
 assert.match(assets['schedule-master.html'],/<div class="header-btns"><button id="scheduleReload"[^>]*>[^<]*<\/button><button id="schedulePageClose"[^>]*>[^<]*<\/button><\/div><\/header>/);
 assert.doesNotMatch(assets['schedule-master.html'].match(/<div class="schedule-list-toolbar">[\s\S]*?<\/div>/)[0],/id="scheduleReload"/);
 for(const js of ['live.js','d1-schedule-master.js']){
  assert.match(assets[js],/SMD1LocalUI\.bindScheduleShare\(/);
  assert.match(assets[js],/loadScheduleMaster_\(isCurrent=\(\)=>true\)\{\s*window\.SMD1LocalUI\?\.scheduleShareReady\(false\)/);
  assert.match(assets[js],/scheduleShareReady\(S\.actor\?\.role==='admin'\)/);
 }
 for(const screen of ['menu','standalone']){
  let calls=[],mode='success',available=true,current=true;
  const button={disabled:true,addEventListener:(name,fn)=>{button.click=fn;}},status={};
  const sdk={init:async x=>assert.equal(x.liffId,'12345678-fictional'),isInClient:()=>true,isLoggedIn:()=>true,isApiAvailable:x=>x==='shareTargetPicker'&&available,shareTargetPicker:async(m,o)=>{calls.push([m,o]);if(mode==='error')throw Error('unknown');return mode==='success'?{status:'success'}:undefined;}};
  const document={readyState:'loading',addEventListener(){},body:{dataset:{liffId:'12345678-fictional'}},getElementById:id=>id==='scheduleLineShare'?button:id===(screen==='menu'?'scheduleCopyStatus':'schedulePageStatus')?status:null};
  const window={liff:sdk,SMStageUX:{isBusy:()=>false}};
  vm.runInNewContext(assets['d1-local-ui.js'],{window,document,setTimeout,clearTimeout});
  const ui=window.SMD1LocalUI;ui.bindScheduleShare(()=>current);
  assert.equal(button.disabled,true);await button.click();assert.equal(calls.length,0);
  ui.scheduleShareReady(true);assert.equal(button.disabled,false);
  await button.click();assert.equal(calls.length,1);assert.equal(calls[0][0][0].contents.footer.contents[0].action.uri,'https://liff.line.me/12345678-fictional?entry=attendance');const card=calls[0][0][0],footer=card.contents.footer.contents;assert.equal(footer.length,1);assert.equal(footer[0].type,'button');assert.equal(footer[0].style,'primary');assert.equal(footer[0].action.label,'参加予定を回答する');assert.equal(footer[0].action.type,'uri');assert.equal(JSON.stringify(card).includes('公式アカウントの友だち追加は不要です'),false);assert.equal(calls[0][1].isMultiple,true);assert.match(status.className,/success/);assert.equal(button.disabled,false);
  mode='cancel';await button.click();assert.match(status.className,/neutral/);mode='error';await button.click();assert.match(status.textContent,/トークを確認/);
  available=false;await button.click();assert.equal(calls.length,3);assert.match(status.className,/warning/);current=false;await button.click();assert.equal(calls.length,3);
  ui.scheduleShareReady(false);assert.equal(button.disabled,true);current=true;await button.click();assert.equal(calls.length,3);
  document.body.dataset.liffId='';ui.scheduleShareReady(true);assert.equal(button.disabled,true);
 }
 console.log('Schedule LINE share: both actual markup and bindings, shared handler, public URI, success/cancel/unknown/unavailable/admin gate PASS');
 await require('./check-member-roster-browser.cjs')(assets);
 await require('./check-1249-collection-browser.cjs')(assets);
 await require('./check-practice-v8-browser.cjs')(assets);
 await require('./check-follow-plan-browser.cjs')(assets);
 await require('./check-tournament-device-ui.cjs')(assets);
 await require('./check-my-smash-device-ui.cjs')(assets);
 await require('./check-my-smash-gacha-ui.cjs')(assets);
 await require('./check-my-smash-admin-ui.cjs')(assets);
 await require('./check-my-smash-managed-ui.cjs')(assets);
 await require('./check-my-smash-art.cjs')(assets);
 assert.doesNotMatch(assets['attendance.html'],/live\.html|src="live\.js|manageDialog|attendancePractice/);
 assert.match(assets['attendance.html'],/id="attendanceProgress"[\s\S]*id="attendanceUrgent"[\s\S]*id="attendanceUndecided" class="attendance-undecided stage-system-message stage-system-message--warning"/);
 assert.match(assets['attendance.html'],/id="attendanceAttend"[\s\S]*id="attendanceMaybe"[\s\S]*id="attendanceAbsent"/);
 function element(){return {hidden:false,disabled:false,value:'',textContent:'',children:[],handlers:{},attributes:{},addEventListener(n,fn){this.handlers[n]=fn;},setAttribute(k,v){this.attributes[k]=v;},replaceChildren(...c){this.children=c;},append(...c){this.children.push(...c);},setCustomValidity(v){this.validation=v;},reportValidity(){return !this.validation;},showModal(){this.open=true;},close(){this.open=false;},click(){calendarClicks.push(this);},remove(){this.removed=true;}};}
 const nodes={};for(const m of assets['attendance.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=element();
 const calendarClicks=[],timers=[];let storageTouches=0;const oldStored=new Map([['zs-attendance-calendar-provider-v1','galaxy']]),storage={getItem:k=>{storageTouches++;return oldStored.get(k)??null;},setItem:(k,v)=>{storageTouches++;oldStored.set(k,v);},removeItem:k=>{storageTouches++;oldStored.delete(k);}};
 const sampleRemark='予定 & 第2体育室\n入口変更 #A + 100% ;,\\ '+ '長い備考🏸'.repeat(25);
 const $=id=>nodes[id],calls=[],nav=[],sub='M-fictional',pr='PR-fictional-one',pr2='PR-fictional-two';
 let parkingOpen=true,parkingWanted=false;
 let role='member',locked=false,version=null,status='unanswered',category='member',memo='',failWrite=false,failRead=false,gate=null,today='2026-12-28';
 const call=async(p,b)=>{
  calls.push([p,b]);assert.ok(['/api/session','/api/attendance/mine','/api/attendance/submit','/api/attendance/schedule'].includes(p));
  if(p==='/api/session')return {role,memberId:sub,participationAvailable:true};
  if(p==='/api/attendance/schedule')return {readOnly:true,currentMonth:'2026-12',asOf:'2026-12-28T04:00:00Z',schedules:[{date:'2026-12-28',place:'終了会場',startTime:'09:00',endTime:'12:00',hours:3,remark:''},{date:'2026-12-31',place:'体育館',startTime:'09:00',endTime:'12:00',hours:3,remark:sampleRemark},{date:'2027-02-01',place:'別会場',startTime:'13:00',endTime:'17:00',hours:4,remark:''}]};
  if(p==='/api/attendance/mine'){
   if(gate)await gate;if(failRead)throw Error('read failure');
   return {memberName:'架空本人',today,practices:[{practiceId:pr,date:'2026-12-31',place:'体育館',startTime:'09:00',endTime:'12:00',hours:3},{practiceId:pr2,date:'2027-01-01',place:'別会場',startTime:'13:00',endTime:'17:00',hours:4}],answers:[{practiceId:pr,attending:status==='attend'||status==='unanswered',attendanceStatus:status,canChooseUndecided:true,category,categoryLocked:false,registered:version!==null,feeByCategory:{member:450,student:300},parking:{open:parkingOpen,wanted:parkingWanted},memo,version,locked,reportedAt:version===null?null:'2026-11-25T00:00:00Z',lastReportedAt:null},{practiceId:pr2,attending:false,attendanceStatus:'absent',canChooseUndecided:false,category:'duty',categoryLocked:role==='member',registered:true,memo:'',version:0,locked:false}]};
  }
  assert.equal(b.practiceId,pr);assert.equal(b.expectedVersion,version);version=version===null?0:version+1;status=b.attendanceStatus;assert.equal(b.attending,status==='attend');memo=b.memo;if(Object.hasOwn(b,'parkingWanted')){assert.equal(status,'attend');assert.equal(parkingOpen,true);parkingWanted=b.parkingWanted;}if(Object.hasOwn(b,'category'))category=b.category;
  if(failWrite)throw Error('lost response');return {operationId:b.operationId,practiceId:pr,participantId:sub,version,attendanceStatus:status,category,reportedAt:'2026-11-25T00:00:00Z'};
 };
 let done;gate=new Promise(r=>{done=r;});let sdkClose=0,seq=0,calendarOpened=[],calendarOpenFails=false,inClient=true,initCalls=[],resolveSdk;const sdkGate=new Promise(r=>{resolveSdk=r;});
 const window={localStorage:storage,navigator:{share:()=>{throw Error('obsolete file share');}},SMD1Transport:{call},SMDate:{date:x=>x,dateTimeJst:x=>x},liff:{isInClient:()=>inClient,init:config=>{initCalls.push(config);return sdkGate;},closeWindow:()=>sdkClose++,openWindow:x=>{if(calendarOpenFails)throw Error('open failed');calendarOpened.push(x);}},close:()=>nav.push('window.close')};
 let sdkLoad;
 vm.runInNewContext(assets['d1-attendance.js'],{window,document:{getElementById:id=>nodes[id],createElement:element,body:Object.assign(element(),{dataset:{liffId:'1234567890-Abcdefgh'}}),querySelector:()=>({addEventListener:(name,fn)=>{assert.equal(name,'load');sdkLoad=fn;}})},location:{origin:'https://example.test',hostname:'example.test',replace:p=>nav.push(p)},crypto:{randomUUID:()=> 'OP-fictional-'+(++seq)},setTimeout:f=>timers.push(f),clearTimeout});
 const flush=()=>new Promise(r=>setImmediate(r)),event={preventDefault(){}},open=i=>$('attendanceCards').children[i].children[0].handlers.click();
 assert.equal(initCalls.length,0,'ordinary attendance must not initialize the optional calendar LIFF SDK');sdkLoad();assert.equal(initCalls.length,0,'async SDK load must not cause navigation in attendance view');
 assert.equal($('attendanceClose').disabled,false);done();gate=null;await flush();
 // Presentation-only focus survives a fresh authenticated document; no extra data requests.
 for(const [search,wanted] of [['?practiceId='+pr,true],['?practiceId=PR-missing-date',false],['?practiceId='+pr+'&practiceId='+pr2,false],['',false]]){
  const ns=Object.fromEntries([...assets['attendance.html'].matchAll(/id="([^"]+)"/g)].map(m=>[m[1],element()]));const start=calls.length;
  const local={...window,location:{search},liff:undefined};
  vm.runInNewContext(assets['d1-attendance.js'],{window:local,URLSearchParams,document:{getElementById:id=>ns[id],createElement:element,body:element()},location:{replace:p=>nav.push(p)},crypto:{randomUUID:()=> 'OP-fictional-focus'}});
  await flush();assert.equal(ns.attendanceEditor.hidden,!wanted);assert.equal(calls.length-start,2);
 }
 assert.equal($('attendanceName').textContent,'架空本人 さん');assert.equal($('attendanceEditor').hidden,true);assert.equal($('attendanceSummary').textContent,'📊 回答状況　1/2件回答済み');assert.equal($('attendanceProgress').value,1);assert.equal($('attendanceCards').children.length,2);
 assert.equal(initCalls.length,0);assert.deepEqual(nav,[]);
 assert.equal($('attendanceUrgent').hidden,false);assert.equal($('attendanceUrgent').textContent,'開催日まで3日以内の未回答が1件あります。');assert.match($('attendanceCards').children[0].children[0].children[0].children[1].textContent,/9:00～12:00\(3h\)/);
 today='2026-12-27';await $('attendanceReload').handlers.click();assert.equal($('attendanceUrgent').hidden,true);today='2026-12-31';await $('attendanceReload').handlers.click();assert.equal($('attendanceUrgent').hidden,false);today='2026-12-28';await $('attendanceReload').handlers.click();
 assert.match(assets['attendance.html'],/id="attendanceNameRow"[^>]*>[\s\S]*?id="attendanceParticipants"/);
 assert.match(assets['attendance.html'],/id="attendanceClose" class="btn-outline"/);
 assert.equal((assets['attendance.html'].match(/日程を選択をして、参加予定を連絡してください。/g)||[]).length,1);
 assert.equal(initCalls.length,0,'attendance refresh and initial render must not start LIFF init');
 const beforeCalendar=calls.length;await $('attendanceCalendarToggle').handlers.click();
 assert.equal($('attendanceSummary').textContent,'📅 日程確認');assert.equal($('attendanceProgress').hidden,true);assert.equal($('attendanceUrgent').hidden,true);assert.equal($('attendanceUndecided').hidden,true);
 assert.equal($('attendanceCalendarMonth').value,'2026-12');assert.equal($('attendanceCalendarPrev').disabled,true);assert.equal($('attendanceCalendarNext').disabled,false);
 assert.equal($('attendanceCards').children.length,2);assert.match($('attendanceCards').children[0].className,/is-ended/);assert.doesNotMatch($('attendanceCards').children[1].className,/is-ended/);assert.equal($('attendanceEditor').hidden,true);
 const calendarCard=()=>$('attendanceCards').children[1],lastRow=c=>c.children.at(-1),calendarLink=c=>lastRow(c).children.at(-1);
 assert.equal($('attendanceCards').children[0].children.length,2);assert.ok(!$('attendanceCards').children[0].children.some(c=>c.className==='attendance-calendar-final-row'));
 assert.equal(calendarCard().children.length,3);assert.equal(calendarCard().children[1].textContent,'📍 体育館');assert.match(lastRow(calendarCard()).className,/attendance-calendar-final-row/);assert.equal(lastRow(calendarCard()).children[0].textContent,'📝 '+sampleRemark);
 const link=calendarLink(calendarCard()),dialog=$('attendanceCalendarDialog'),fallback=$('attendanceCalendarFallback');
 assert.equal(link.textContent,'📅 Googleカレンダー連携');assert.equal(link.type,'button');assert.equal(link.attributes['aria-label'],'2026-12-31 Googleカレンダー連携');
 for(const id of ['attendanceCalendarSettings','attendanceCalendarRemember','attendanceCalendarApply','attendanceCalendarExternal','attendanceCalendarProvider-google'])assert.equal($(id),undefined);
 assert.doesNotMatch(assets['attendance.html'],/マイカレンダー連携|Appleカレンダー|Galaxyカレンダー|\.ics/);
 assert.doesNotMatch(assets['d1-attendance.js'],/localStorage|calendarFile|canShare|createObjectURL|text\/calendar/);
 assert.equal(initCalls.length,1);assert.equal(initCalls[0].liffId,'1234567890-Abcdefgh');assert.equal(initCalls[0].withLoginOnExternalBrowser,false);
 link.handlers.click();assert.equal(dialog.open,true);assert.equal(calendarOpened.length,0);assert.equal(fallback.hidden,false);assert.match(fallback.href,/^https:\/\/calendar.google.com\//);
 assert.match($('attendanceCalendarDialogStatus').textContent,/直接Googleカレンダーを開けません/);
 const pendingUrl=fallback.href;let refused=false;fallback.handlers.click({preventDefault(){refused=true;}});assert.equal(refused,false);
 resolveSdk();await flush();assert.equal(calendarOpened.length,0);
 $('attendanceCalendarDialogClose').handlers.click();assert.equal(dialog.open,false);assert.equal(fallback.hidden,true);assert.equal(fallback.href,'');
 refused=false;fallback.handlers.click({preventDefault(){refused=true;}});assert.equal(refused,true);
 link.handlers.click();assert.equal(dialog.open,false);assert.equal(calendarOpened.length,1);assert.equal(calendarOpened[0].url,pendingUrl);
 const url=new URL(calendarOpened[0].url);assert.equal(calendarOpened[0].external,true);assert.equal(url.origin,'https://calendar.google.com');assert.equal(url.pathname,'/calendar/r/eventedit');assert.equal(url.searchParams.get('action'),'TEMPLATE');assert.equal(url.searchParams.get('text'),'全力☆スマッシュ 練習');assert.equal(url.searchParams.get('dates'),'20261231T000000Z/20261231T030000Z');assert.equal(url.searchParams.get('stz'),'Asia/Tokyo');assert.equal(url.searchParams.get('etz'),'Asia/Tokyo');assert.equal(url.searchParams.get('location'),'体育館');assert.equal(url.searchParams.get('details'),sampleRemark);assert.deepEqual([...url.searchParams.keys()],['action','text','dates','stz','etz','location','details']);
 link.handlers.click();assert.equal(dialog.open,false);assert.equal(calendarOpened.length,2);assert.equal(calls.length,beforeCalendar+1);
 inClient=false;link.handlers.click();assert.equal(calendarClicks.at(-1).href,pendingUrl);assert.equal(calendarClicks.at(-1).target,'_blank');assert.equal(calendarClicks.at(-1).rel,'noopener noreferrer');assert.equal(calendarClicks.at(-1).referrerPolicy,'no-referrer');inClient=true;
 calendarOpenFails=true;link.handlers.click();assert.equal(dialog.open,true);assert.equal(fallback.hidden,false);assert.equal(fallback.href,pendingUrl);assert.equal(calendarOpened.length,2);$('attendanceCalendarDialogClose').handlers.click();calendarOpenFails=false;
 const originalSdk=window.liff;window.liff={...originalSdk};link.handlers.click();assert.equal(fallback.hidden,false);assert.equal(calendarOpened.length,2);$('attendanceCalendarDialogClose').handlers.click();window.liff=originalSdk;
 assert.equal(storageTouches,0);assert.equal(oldStored.get('zs-attendance-calendar-provider-v1'),'galaxy');
 assert.equal(calls.length,beforeCalendar+1);
 await $('attendanceForm').handlers.submit(event);$('attendanceCalendarNext').handlers.click();assert.equal($('attendanceCalendarMonth').value,'2027-01');assert.match($('attendanceCards').children[0].textContent,/ありません/);
 $('attendanceCalendarNext').handlers.click();assert.equal($('attendanceCalendarMonth').value,'2027-02');assert.equal($('attendanceCalendarNext').disabled,true);assert.equal(calls.length,beforeCalendar+1);
 const noRemark=$('attendanceCards').children[0];assert.equal(noRemark.children.length,2);assert.equal(lastRow(noRemark).children[0].textContent,'📍 別会場');const noRemarkLink=calendarLink(noRemark);noRemarkLink.handlers.click();const emptyUrl=new URL(calendarOpened.at(-1).url);assert.equal(emptyUrl.searchParams.get('details'),'');assert.equal(emptyUrl.searchParams.get('dates'),'20270201T040000Z/20270201T080000Z');
 await $('attendanceReload').handlers.click();assert.equal($('attendanceCalendarMonth').value,'2027-02');assert.equal(calls.length,beforeCalendar+2);
 $('attendanceCalendarToggle').handlers.click();const priorOpen=calendarOpened.length;link.handlers.click();noRemarkLink.handlers.click();assert.equal(dialog.open,false);assert.equal(calendarOpened.length,priorOpen);assert.equal($('attendanceSummary').textContent,'📊 回答状況　1/2件回答済み');assert.equal($('attendanceProgress').hidden,false);assert.equal($('attendanceCalendarMonths').hidden,true);assert.equal($('attendanceCards').children.length,2);
 const n=calls.length;open(0);assert.equal($('attendanceCategory').value,'');assert.equal($('attendanceCategory').disabled,true);const none=()=>{for(const id of ['attendanceAttend','attendanceMaybe','attendanceAbsent'])assert.equal($(id).attributes['aria-pressed'],'false');assert.equal($('attendanceSave').disabled,true);};none();await $('attendanceForm').handlers.submit(event);assert.equal(calls.length,n);open(1);assert.equal($('attendanceAbsent').attributes['aria-pressed'],'true');open(0);none();$('attendanceAttend').handlers.click();assert.equal($('attendanceCategory').value,'member');assert.equal($('attendanceCategory').disabled,false);assert.deepEqual($('attendanceCategory').children.map(x=>x.value),['','member','student','shuttle']);$('attendanceCategory').value='duty';await $('attendanceForm').handlers.submit(event);assert.equal(calls.length,n);$('attendanceCategory').value='student';$('attendanceMaybe').handlers.click();assert.equal($('attendanceCategory').value,'');assert.equal($('attendanceCategory').disabled,true);assert.equal($('attendanceSave').disabled,false);$('attendanceCancel').handlers.click();open(0);none();$('attendanceMaybe').handlers.click();assert.equal($('attendanceSave').disabled,false);$('attendanceMemo').value='架空備考';assert.equal($('attendanceCategory').value,'');open(1);assert.equal($('attendanceCategory').value,'');assert.equal($('attendanceCategory').disabled,true);assert.equal($('attendanceMaybe').disabled,true);$('attendanceAttend').handlers.click();assert.equal($('attendanceCategory').value,'duty');assert.equal($('attendanceCategory').disabled,true);$('attendanceAbsent').handlers.click();assert.equal($('attendanceCategory').value,'');open(0);assert.equal($('attendanceMaybe').attributes['aria-pressed'],'true');assert.equal($('attendanceMemo').value,'架空備考');assert.equal($('attendanceCategory').value,'');assert.equal(calls.length,n);
 assert.equal($('attendanceUrgent').hidden,false);await $('attendanceForm').handlers.submit(event);assert.equal($('attendanceUrgent').hidden,true);assert.equal(status,'undecided');assert.equal(version,0);assert.equal(category,'member');assert.ok(!Object.hasOwn(calls.filter(x=>x[0]==='/api/attendance/submit').at(-1)[1],'category'));assert.ok(!$('attendanceCards').children[0].children[0].children.some(x=>x.textContent==='メンバー'));assert.ok(!$('attendanceCards').children[1].children[0].children.some(x=>x.textContent==='当番担当'));assert.equal($('attendanceEditor').hidden,true);assert.equal($('attendanceSummary').textContent,'📊 回答状況　2/2件回答済み');assert.equal($('attendanceUndecided').textContent,'未定が1件あります。開催日当日に欠席に変更されます。');assert.match($('attendanceStatus').className,/success/);
 open(0);assert.equal($('attendanceMaybe').attributes['aria-pressed'],'true');$('attendanceAbsent').handlers.click();$('attendanceCancel').handlers.click();open(0);assert.equal($('attendanceMaybe').attributes['aria-pressed'],'true');
 locked=true;await $('attendanceReload').handlers.click();open(0);assert.equal($('attendanceSave').disabled,true);let n2=calls.length;await $('attendanceForm').handlers.submit(event);assert.equal(calls.length,n2);
 locked=false;await $('attendanceReload').handlers.click();open(0);$('attendanceAttend').handlers.click();failWrite=true;await $('attendanceForm').handlers.submit(event);assert.equal(version,1);assert.equal($('attendanceSave').disabled,true);assert.match($('attendanceStatus').className,/error/);n2=calls.length;await $('attendanceForm').handlers.submit(event);assert.equal(calls.length,n2);
 failWrite=false;await $('attendanceReload').handlers.click();assert.equal($('attendanceUndecided').hidden,true);open(0);assert.equal($('attendanceAttend').attributes['aria-pressed'],'true');assert.equal($('attendanceSave').disabled,false);
  assert.equal($('attendanceParking').hidden,false);assert.equal($('attendanceParkingWanted').disabled,false);
 $('attendanceMaybe').handlers.click();assert.equal($('attendanceParking').hidden,true);assert.equal($('attendanceParkingWanted').disabled,true);
 $('attendanceAttend').handlers.click();parkingOpen=false;await $('attendanceReload').handlers.click();open(0);
 assert.equal($('attendanceParking').hidden,false);assert.equal($('attendanceParkingWanted').disabled,true);assert.ok(!$('attendanceCards').children[0].children[0].children[0].children.some(x=>x.textContent==='駐車場要調整'));
 $('attendanceParkingWanted').checked=true;await $('attendanceForm').handlers.submit(event);
 assert.ok(!Object.hasOwn(calls.filter(x=>x[0]==='/api/attendance/submit').at(-1)[1],'parkingWanted'));
 const headCard=()=>$('attendanceCards').children[0].children[0];
 if(headCard().attributes['aria-expanded']==='true')open(0);
 const feeStack=headCard().children.find(x=>x.className==='attendance-card-response');
 assert.ok(feeStack);assert.equal(feeStack.children[1].textContent,'メンバー');
 assert.equal(feeStack.children[1].className,'participant-card-category');assert.equal(feeStack.children[2]?.textContent,'(450円)');
 for(const elevated of ['duty','admin']){role=elevated;await $('attendanceReload').handlers.click();open(0);assert.deepEqual($('attendanceCategory').children.map(x=>x.value),['','member','student','duty','shuttle']);assert.equal($('attendanceCategory').disabled,false);$('attendanceCategory').value='duty';$('attendanceCategory').handlers.change();assert.equal($('attendanceSave').disabled,false);open(1);$('attendanceAttend').handlers.click();assert.equal($('attendanceCategory').disabled,false);assert.equal($('attendanceCategory').value,'duty');}
 failRead=true;await $('attendanceReload').handlers.click();assert.equal($('attendanceSave').disabled,true);
 await $('attendanceClose').handlers.click();assert.equal(sdkClose,1);assert.deepEqual(nav,[]);assert.equal($('attendanceForm').hidden,true);
 const {readAppNativeAttendanceCalendar,readAppNativeScheduleList}=await import('../d1-staging/app-native/schedule-read.mjs');
 const subject='U'+'a'.repeat(32),at=new Date('2026-11-30T15:00:00Z'),rows=[{practice_id:'synthetic-1',practice_date:'2026-12-01',place:'架空会場',start_time:'09:00',end_time:'12:00',hours:3,enabled:0,remark:'架空備考',version:3}];
 let active=true,reads=0;
 const db={prepare:sql=>({bind:(...args)=>({sql,args,first:async()=>null})}),batch:async statements=>{reads++;assert.equal(statements.length,2);assert.deepEqual(statements[0].args,[subject]);assert.match(statements[0].sql,/active = 1/);assert.deepEqual(statements[1].args,['2026-12-01',subject]);assert.match(statements[1].sql,/practice_date >= \?/);assert.match(statements[1].sql,/EXISTS.*active = 1/);return [{success:true,results:active?[{member_id:'synthetic-member'}]:[]},{success:true,results:active?rows:[]}];}};
 const args={db,verifiedLineSubject:subject,now:at,participationEnabled:true,body:{}};
 const cal=await readAppNativeAttendanceCalendar(args);assert.equal(cal.data.currentMonth,'2026-12');assert.equal(cal.data.readOnly,true);assert.deepEqual(cal.data.schedules,[{date:'2026-12-01',place:'架空会場',startTime:'09:00',endTime:'12:00',hours:3,remark:'架空備考'}]);assert.equal(reads,1);
 await assert.rejects(()=>readAppNativeAttendanceCalendar({...args,body:{month:'2026-11'}}),e=>e.code==='invalid_input');
 await assert.rejects(()=>readAppNativeAttendanceCalendar({...args,verifiedLineSubject:''}),e=>e.code==='schedule_read_unauthenticated');
 await assert.rejects(()=>readAppNativeAttendanceCalendar({...args,participationEnabled:false}),e=>e.code==='schedule_read_unavailable');assert.equal(reads,1);
 active=false;await assert.rejects(()=>readAppNativeAttendanceCalendar(args),e=>e.code==='schedule_read_forbidden');
 await assert.rejects(()=>readAppNativeScheduleList({...args,body:{month:'2026-11'}}),e=>e.code==='schedule_read_forbidden');
 console.log('Attendance calendar: read-only UI, monthly navigation, JST boundary, active member gate, admin-history denial PASS');
 const browser={};vm.runInNewContext(assets['d1-live-transport.js'],{window:browser,location:{protocol:'https:',hostname:'zenryoku-smash-app-native-business-stage.example.workers.dev',pathname:'/d1-app/liff/attendance.html'}});
 assert.ok(browser.SMD1Transport);await assert.rejects(()=>browser.SMD1Transport.call('/api/overview'),/この画面では利用できない/);
 // Exercise actual generated quota UI, including hidden ordinary entry, refresh
 // failure and stale response after closing, with no extra API or local storage.
 assert.ok(assets['stage-ui.css'].includes('\n.stage-ui #manageDialog #d1LineQuotaOpen{min-width:0}'));const qnodes={};for(const m of assets['live.html'].matchAll(/id="(d1LineQuota[^"]+)"/g))qnodes[m[1]]=element();const q=id=>qnodes['d1LineQuota'+id];
 const qdlg=q('Dialog');qdlg.open=false;qdlg.showModal=()=>{qdlg.open=true;};qdlg.close=()=>{qdlg.open=false;qdlg.handlers.close();};
 let qcalls=0,qfail=false,qgate=null,qvalue={month:'2026-11',limit:200,used:160,checkedAt:'2026-11-26T00:00:00Z',approximate:true};
 const qw={SMDate:{dateTimeJst:x=>x},SMD1Transport:{call:async(p,b)=>{assert.equal(p,'/api/developer/line-quota');assert.equal(Object.keys(b).length,0);qcalls++;if(qgate)await qgate;if(qfail)throw Error();return qvalue;}}};
 vm.runInNewContext(assets['d1-audit-ui.js'],{window:qw,document:{getElementById:id=>qnodes[id],createElement:element}});
 qw.SMD1LineQuotaUI.setup({developerAvailable:false});assert.equal(q('Open').hidden,true);q('Open').handlers.click();assert.equal(qcalls,0);
 qw.SMD1LineQuotaUI.setup({developerAvailable:true});q('Open').handlers.click();await flush();assert.equal(q('Remaining').textContent,'40通');assert.match(q('Status').className,/warning/);assert.equal(q('Progress').value,80);
 qvalue={...qvalue,limit:null};q('Refresh').handlers.click();await flush();assert.equal(q('Limit').textContent,'未設定');assert.equal(q('Progress').hidden,true);
 qfail=true;q('Refresh').handlers.click();await flush();assert.equal(q('Data').hidden,true);assert.equal(q('Refresh').disabled,false);assert.match(q('Status').className,/error/);
 qfail=false;let finishQuota;qgate=new Promise(r=>finishQuota=r);q('Refresh').handlers.click();assert.equal(q('Refresh').disabled,true);q('Close').handlers.click();finishQuota();await flush();assert.equal(q('Data').hidden,true);assert.equal(q('Refresh').disabled,false);
 console.log('Developer LINE quota generated UI: authorized tile, actual limits, 80% warning, refresh/error, close while loading PASS');
 assert.match(assets['live.html'],/id="d1NoticeOpen"/);assert.match(assets['live.html'],/id="memberAccessMembers"[\s\S]*id="d1GroupNoticeSettings"/);assert.match(assets['live.html'],/id="d1NoticeHistory"/);
 const noticeMenu=assets['live.html'].match(/<dialog id="manageDialog"[\s\S]*?<\/dialog>/)[0],developerStart=noticeMenu.indexOf('id="d1DeveloperHeading"'),adminStart=noticeMenu.indexOf('id="manageAdminSection"');
 assert.ok(adminStart>=0&&developerStart>adminStart);
 const adminMenu=noticeMenu.slice(adminStart,developerStart),developerMenu=noticeMenu.slice(developerStart);
 assert.match(adminMenu,/<button id="d1FollowPlanOpen"[^>]*hidden disabled/);assert.doesNotMatch(adminMenu,/id="d1NoticeOpen"/);
 assert.match(developerMenu,/<button id="d1NoticeOpen"[^>]*hidden disabled/);assert.doesNotMatch(developerMenu,/id="d1FollowPlanOpen"/);
 const configMarkup=assets['live.html'].match(/<dialog id="d1GroupConfigDialog"[\s\S]*?<\/dialog>/)[0];
 assert.match(assets['live.html'],/id="d1GroupConfigOpen"[^>]*hidden disabled/);
 assert.match(configMarkup,/id="d1GroupConfigName"[^>]*maxlength="100"[^>]*disabled/);
 assert.match(configMarkup,/id="d1GroupConfigSave"[^>]*disabled/);
 assert.match(assets['d1-notification-ui.js'],/configAllowed=actor\?\.developerAvailable===true&&actor\?\.notificationAvailable===true/);
 assert.match(assets['d1-live-transport.js'],/developer\/group-config-save/);
 const planMarkup=assets['live.html'].match(/<dialog id="d1FollowPlanDialog"[\s\S]*?<\/dialog>/)[0];
 assert.match(planMarkup,/受付中の練習日程に対する今後の通知予定/);assert.match(planMarkup,/配信期限（12:10）経過後は表示しません/);assert.doesNotMatch(planMarkup,/7日間/);
 assert.doesNotMatch(assets['d1-notification-ui.js'],/v\.days\.length>7\b/);assert.match(assets['d1-notification-ui.js'],/v\.days\.length>840/);
 assert.equal([...planMarkup.matchAll(/<button\b[^>]*id="([^"]+)"/g)].map(m=>m[1]).join(','),'d1FollowPlanRefresh,d1FollowPlanClose');
 for(const stem of ['d1Archive','d1MatchArchive','d1LineQuota','d1SystemStatus','d1FollowPlan','d1GroupConfig']){
  assert.match(assets['live.html'],new RegExp('id="'+stem+'Refresh"[^>]*>🔄 更新<\\/button><button[^>]*id="'+stem+'Close"'));
 }
 assert.match(assets['registration.html'],/class="app-header d1-registration-header"[\s\S]*id="registrationRefresh"[^>]*>🔄 更新<\/button><button[^>]*id="registrationClose"/);
 assert.match(assets['attendance.html'],/id="attendanceReload"[^>]*>🔄 更新<\/button><button[^>]*id="attendanceClose"/);
 assert.doesNotMatch(assets['live.html'],/class="member-pending-heading"/);
 assert.match(assets['dialog-close.js'],/memberAccessDialog:\['memberAccessRefresh'\]/);
 assert.match(assets['my-smash.html'],/class="d1-section-heading smash-title-heading"><h2>称号<\/h2><button id="smashTitlesRefresh"/);
 assert.match(assets['my-smash-gacha.html'],/class="smash-managed-filter-row"><select id="smashAuditTarget"[\s\S]*?<button id="smashAuditRefresh"/);
 assert.match(assets['d1-live-transport.js'],/notification\/follow-plan/);new vm.Script(assets['d1-notification-ui.js']);
 // Group only equivalent follow records in the actual generated history UI.
 {
  const hn={};for(const id of ['d1NoticeOpen','d1NoticeHistory','d1NoticeClose','d1NoticeRefresh','d1NoticeMonth','d1NoticeFilters','d1NoticeRecords','d1NoticeSummary','d1NoticeStatus','d1GroupNoticeSettings'])hn[id]=element();
  const h=id=>hn['d1Notice'+id],dlg=h('History');dlg.open=false;dlg.showModal=()=>{dlg.open=true;};dlg.close=()=>{dlg.open=false;dlg.handlers.close();};
  Object.defineProperty(h('Records'),'childNodes',{get(){return this.children;}});
  const filters=['all','follow','application'].map(kind=>Object.assign(element(),{dataset:{kind}}));h('Filters').querySelectorAll=()=>filters;
  const a={kind:'follow',at:'2026-12-01T03:00:20.000Z',dates:['架空日程'],names:['架空A'],count:1,estimated:1,status:'accepted',reason:'API受付成功'};
  const b={...a,at:'2026-12-01T03:00:59.999Z',names:['架空B']};
  const source=[b,a,{...a,status:'failed',reason:'API受付失敗',estimated:0},{...a,status:'unknown',reason:'結果不明'},{...a,dates:['別日程']},{...a,at:'2026-12-01T03:01:00Z'},{...a,reason:'別理由'},{...a,kind:'application',subjectName:'架空申請者'}];
  const saved=JSON.stringify(source);for(const x of source){Object.freeze(x.names);Object.freeze(x.dates);Object.freeze(x);}Object.freeze(source);
  let calls=0;const hw={SMDate:{dateTimeJst:x=>x.slice(0,16)},SMD1Transport:{call:async(p,b)=>{assert.equal(p,'/api/notification/history');assert.match(b.month,/^\d{4}-\d{2}$/);calls++;return {entries:source};}}};
  vm.runInNewContext(assets['d1-notification-ui.js'],{window:hw,document:{getElementById:id=>hn[id],createElement:element}});
  hw.SMD1NotificationUI.setup({role:'member',notificationAvailable:true});h('Open').handlers.click();assert.equal(calls,0);
  hw.SMD1NotificationUI.setup({role:'admin',notificationAvailable:true});assert.equal(h('Open').hidden,true);assert.equal(h('Open').disabled,true);h('Open').handlers.click();await flush();assert.equal(calls,0);assert.equal(dlg.open,false);
  hw.SMD1NotificationUI.setup({role:'admin',notificationAvailable:true,developerAvailable:true});assert.equal(h('Open').hidden,false);assert.equal(h('Open').disabled,false);h('Open').handlers.click();await flush();assert.equal(calls,1);assert.equal(h('Records').children.length,7);
  const first=h('Records').children[0];assert.ok(first.children.some(x=>x.textContent==='配信対象：2人　消費目安：2通'));assert.deepEqual(first.children.at(-1).children.map(x=>x.textContent),['配信対象者を確認','架空B','架空A']);
  const totals=()=>h('Summary').children.map(x=>x.children[0].textContent);assert.deepEqual(totals(),['0件','5通','7通']);
  filters[1].handlers.click();assert.equal(h('Records').children.length,6);assert.deepEqual(totals(),['0件','5通','7通']);filters[2].handlers.click();assert.equal(h('Records').children.length,1);
  filters[0].handlers.click();h('Refresh').handlers.click();await flush();assert.equal(calls,2);assert.equal(h('Records').children.length,7);assert.equal(JSON.stringify(source),saved);hw.SMD1NotificationUI.setup({role:'admin',notificationAvailable:true,developerAvailable:false});assert.equal(dlg.open,false);assert.equal(h('Open').hidden,true);assert.equal(h('Open').disabled,true);h('Refresh').handlers.click();h('Open').handlers.click();await flush();assert.equal(calls,2);assert.equal(h('Records').children.length,1);assert.equal(h('Records').children[0].textContent,'該当する通知履歴はありません。');
 }
 // Shared CSS supplies exactly one warning/error/success icon. No literal prefix.
 for(const name of ['d1-notification-ui.js','d1-audit-ui.js','d1-participant-view.js','d1-schedule-master.js']){
  assert.doesNotMatch(assets[name],/['"](?:⚠️|❌|✅) (?:限定検証中|自動配信停止中|フォロー通知予定|LINE通知履歴|API受付失敗|結果不明|操作ログ|操作履歴|月間上限|LINE利用状況|一部の状態|システム稼働状況|参加者一覧)/);
 }
 assert.match(assets['stage-ui.css'],/stage-system-message--warning:not\(:empty\)::before\{content:"⚠️"/);
 assert.match(assets['stage-ui.css'],/stage-system-message--error:not\(:empty\)::before\{[\s\S]*?content:"❌"/);
 assert.match(assets['live-access-v2.js'],/SMD1NotificationUI\?\.member/);assert.match(assets['live-access-v2.js'],/SMD1NotificationUI\?\.group/);
 // Verify both independent client-side gates with the actual generated scripts.
 const accessLocation={protocol:'https:',hostname:'zenryoku-smash-app-native-business-stage.example.workers.dev',pathname:'/d1-app/liff/access.html'};
 const accessWindow={};vm.runInNewContext(assets['d1-live-transport.js'],{window:accessWindow,location:accessLocation});assert.equal(typeof accessWindow.SMD1Transport?.call,'function');
 const pathGuard=assets['live.js'].split('\n').find(x=>x.startsWith('const D1_STANDARD_PATH='));assert.ok(pathGuard);const native=vm.runInNewContext(pathGuard+'\nD1_STANDARD_PATH',{location:accessLocation});assert.equal(native,true);assert.equal(vm.runInNewContext(pathGuard+'\nD1_STANDARD_PATH',{location:{pathname:'/live.html'}}),false);
 const bootStart=assets['live.js'].indexOf('async function boot(){'),bootEnd=assets['live.js'].indexOf(' for(const id',bootStart);assert.ok(bootStart>=0&&bootEnd>bootStart);let nativeBoot=0;await vm.runInNewContext(assets['live.js'].slice(bootStart,bootEnd)+'\nthrow Error("legacy boot must not run");}\nboot()',{D1_STANDARD_PATH:native,bootD1Standard_:async()=>{nativeBoot++;}});assert.equal(nativeBoot,1);
 const navigation=assets['live.js'].split('\n').find(x=>x.includes('.then(()=>{if(D1_STANDARD_PATH&&document.body.dataset.nativeMenuScreen'));assert.ok(navigation);let opened=0;await vm.runInNewContext('Promise.resolve()'+navigation,{D1_STANDARD_PATH:native,document:{body:{dataset:{noticeAccess:'true'}}},window:{SMLiveAccess:{openFromNoticeLink:()=>{opened++;}}}});assert.equal(opened,1);
 const directTargets={cash:'cashCounter',ledger:'openLedger',participantManage:'managePeople',reimbursement:'reimbursementBtn',tournament:'d1TournamentOpen',adminManagement:'manageBtn',dutyManagement:'manageBtn'};
 const direct=(key,role,disabled=false,hidden=false,nativePath=true)=>{const clicked=[];const ctx={D1_STANDARD_PATH:nativePath,document:{body:{dataset:{nativeMenuScreen:key}}},window:{},S:{actor:{role}},$:id=>id==='d1MenuReimbursement'||id==='reimbursementBtn'&&['dutyManagement','adminManagement'].includes(key)?null:({disabled,hidden,click:()=>clicked.push(id)})};return {clicked,result:vm.runInNewContext('Promise.resolve()'+navigation,ctx)};};
 for(const [key,id] of Object.entries(directTargets)){const a=direct(key,'admin');await a.result;assert.deepEqual(a.clicked,[id]);const d=direct(key,'duty');if(['tournament','adminManagement'].includes(key)){await assert.rejects(()=>d.result,/利用権限/);assert.deepEqual(d.clicked,[]);}else{await d.result;assert.deepEqual(d.clicked,[id]);}const m=direct(key,'member');await assert.rejects(()=>m.result,/利用権限/);assert.deepEqual(m.clicked,[]);}
 for(const args of [['cash','admin',true],['cash','admin',false,true],['__proto__','admin']]){const d=direct(...args);await assert.rejects(()=>d.result,/利用権限/);assert.deepEqual(d.clicked,[]);}
 const legacyDirect=direct('cash','admin',false,false,false);await legacyDirect.result;assert.deepEqual(legacyDirect.clicked,[]);
 console.log('V8 direct entry UI: seven allowlisted screens, admin/duty, member denial, disabled/hidden and legacy gate PASS');
 // The native member-management name is independent of the optional entry module.
 assert.ok(assets['live-access-v2.js'].includes("$('memberAccessTitle').textContent='🔐 利用者情報'"));
 assert.ok(assets['live-access-v2.js'].includes("document.createTextNode('利用者情報')"));
 for(const id of ['manageAccess','memberAccessTitle']){
  const element=assets['live.html'].match(new RegExp('<(?:button|h2)\\b[^>]*id="'+id+'"[^>]*>[\\s\\S]*?</(?:button|h2)>'))?.[0];
  assert.ok(element,id);assert.match(element,/利用者情報/,id);assert.doesNotMatch(element,/権限・通知設定/,id);
 }
 console.log('Direct authority entry: native transport, native boot and auto-open continuation PASS');
 // Exercise actual generated D1 collection controls, without touching a live ledger.
 const home=assets['live.js'],homeHtml=assets['live.html'];
 assert.match(homeHtml,/<select id="adjustmentDirection"[\s\S]*?<option value="income">収入<\/option><option value="expense">支出<\/option>/);
 assert.match(homeHtml,/<div id="stageHomeMessageRegion"[\s\S]*?id="d1AmountNotice"/);
 assert.doesNotMatch(homeHtml,/id="(?:adjustmentStatus|expenseStatus)"/);
 const controls=Object.fromEntries(['adjustment','expense','adjustmentDirection','d1AmountNotice'].map(k=>[k,{value:'0',dataset:{},hidden:true,disabled:false}]));
 controls.adjustmentDirection.value='income';const account={version:1,income:500,adjustment:0,expense:0,expenseRecorded:false,balance:1000,status:'open'};
 const state={practiceId:'PR-fictional-amount',actor:{role:'duty'},overview:{ledger:account,collectionAccess:{canCollect:true}},pending:new Set(),paymentNeedsRefresh:false};
 const sent=[],footer=[],ctx={S:state,$:id=>controls[id],uuid:()=> 'OP-fictional-amount',syncPaymentControls:()=>{},updateFooter:()=>footer.push(1),call:async(path,b)=>{sent.push([path,b]);if(b.value===77)throw Error('lost');const adjustment=path.endsWith('/adjustment')?b.value:account.adjustment,expense=path.endsWith('/expense')?b.value:account.expense;return {practiceId:b.practiceId,ledgerVersion:account.version+1,adjustment,expense,income:500+adjustment,balance:1000+adjustment-expense};},toast:()=>{throw Error('amount toast forbidden');},window:{SMStageUX:{showError:()=>{throw Error('amount popup forbidden');}}}};
 const start=home.indexOf('function adjustmentValue_(){'),end=home.indexOf('function ledgerLoadingRow_',start);assert.ok(start>=0&&end>start);
 vm.createContext(ctx);vm.runInContext(home.slice(start,end),ctx);
 // Initial zero is the ordinary existing amount, not a task-specific write.
 ctx.restoreAmount_('expense',0);assert.equal(Number(controls.expense.value),0);
 controls.expense.value='0';await ctx.saveAmount('expense');assert.equal(sent.length,0,'unchanged zero must not save');
 controls.adjustment.value='120';await ctx.saveAmount('adjustment');assert.equal(sent.at(-1)[1].value,120);assert.equal(account.adjustment,120);assert.equal(controls.d1AmountNotice.hidden,true);
 controls.adjustment.value='80';controls.adjustmentDirection.value='expense';await ctx.saveAmount('adjustment');assert.equal(sent.at(-1)[1].value,-80);assert.equal(account.adjustment,-80);assert.equal(controls.adjustment.value,80);assert.equal(controls.adjustmentDirection.value,'expense');
 controls.expense.value='20';await ctx.saveAmount('expense');assert.equal(account.expense,20);assert.equal(controls.d1AmountNotice.hidden,true);
 controls.expense.value='0';await ctx.saveAmount('expense');assert.equal(account.expense,0);assert.equal(sent.at(-1)[1].value,0);
 controls.adjustment.value='999';await ctx.saveAmount('adjustment');assert.equal(sent.at(-1)[1].value,-999);assert.equal(account.income,-499);assert.equal(controls.d1AmountNotice.hidden,true);const savedCount=sent.length;
 controls.expense.value='-1';await ctx.saveAmount('expense');assert.equal(sent.length,savedCount);assert.equal(controls.d1AmountNotice.textContent,'金額を確認してください');
 controls.expense.value='77';await ctx.saveAmount('expense');assert.equal(state.paymentNeedsRefresh,true);assert.match(controls.d1AmountNotice.className,/error/);
 const clickLine=home.split('\n').find(x=>x.includes("card.addEventListener('click',event=>{if(cb.disabled"));assert.ok(clickLine);
 let tap,clicked=0;const checkbox={disabled:false,click:()=>clicked++};vm.runInNewContext(clickLine,{card:{addEventListener:(name,fn)=>{tap=fn;}},cb:checkbox});
 const tapAt=(interactive=false,prevented=false)=>tap({defaultPrevented:prevented,target:{closest:()=>interactive?{}:null}});
 tapAt();assert.equal(clicked,1);tapAt(true);tapAt(false,true);assert.equal(clicked,1);checkbox.disabled=true;tapAt();assert.equal(clicked,1);
 // Actual generated functions: a failed home read never unlocks stale finance,
 // but must not prevent an authenticated manager reaching an independent screen.
 const section=(from,to)=>{const a=home.indexOf(from),b=home.indexOf(to,a+1);assert.ok(a>=0&&b>a,from);return home.slice(a,b);};
 const unavailableSource=section('function nativeHomeMenuAllowed_(){','async function reload(refreshDates)')+section('function homeCashAvailable_(){','function openCash(){')+section('function syncPaymentControls(){','function drainPaymentQueue_(){');
 const scenario=(role,error,alreadyDenied=false)=>{
  const fields=new Map(),get=id=>{if(!fields.has(id))fields.set(id,{disabled:false,hidden:false,options:[{value:'PR-fixture'}],querySelectorAll:()=>[],replaceChildren:()=>{},open:false});return fields.get(id);};
  const state={actor:{role,receiptAvailable:true,collectionAvailable:true,ledgerAvailable:true},pending:new Set(),overview:{ledger:{status:'open',canConfirm:true,receiptFileId:'file-fixture'},collectionAccess:{canCollect:true}},homeReadFailed:false,homeAccessDenied:alreadyDenied};
  const c={S:state,$:get,CASH:{},today:()=> '2026-12-03',close:id=>{get(id).open=false;}};
  c.reload=async()=>{state.homeReadFailed=true;c.showHomeReadError_(error);c.syncPaymentControls();throw error;};
  vm.createContext(c);vm.runInContext(unavailableSource,c);
  return {c,state,get,result:c.nativeInitialHomeRead_()};
 };
 for(const role of ['admin','duty']){
  for(const e of [{code:'D1_OPERATION_UNKNOWN'},{name:'TimeoutError'},{code:'unavailable',status:503}]){
   const x=scenario(role,e);await x.result;assert.equal(x.get('manageBtn').disabled,false);assert.equal(x.get('refresh').disabled,false);
   for(const id of ['date','receiptBtn','homeReceipt','confirm','adjustment','expense','cashCounter','homeCashCounter','reimbursementBtn'])assert.equal(x.get(id).disabled,true,id);
   assert.equal(x.get('d1HomeUnavailableNotice').hidden,false);assert.equal(x.state.homeReadFailed,true);
   assert.equal(x.get('balance').textContent,'残金：--');assert.equal(x.get('adjustment').value,'');
   assert.equal(x.get('d1ReceiptReviewOpen').disabled,false);
   if(e.code==='D1_OPERATION_UNKNOWN')assert.match(x.get('stageInlineError').textContent,/再送せず/);
  }
 }
 for(const [role,e,denied] of [['admin',{status:401},false],['duty',{code:'forbidden_csrf'},false],['admin',{status:503},true],['member',{status:503},false]]){
  const x=scenario(role,e,denied);await assert.rejects(()=>x.result);assert.equal(x.get('manageBtn').disabled,true);assert.equal(x.get('d1HomeUnavailableNotice').hidden,true);
 }
 assert.match(home,/await nativeInitialHomeRead_\(\)/);
 assert.match(home,/S\.homeReadFailed=false;S\.homeAccessDenied=false/);
 assert.match(homeHtml,/id="d1HomeUnavailableNotice"[^>]*hidden/);
 assert.match(home,/window\.SMD1ReceiptReview\?\.setup\(S.actor\)/);
 // Exercise real generated LIFF continuation, including dependent-route fallback.
 const faultDirect=(key,role,disabled=false,denied=false)=>{
  const clicked=[],ctx={D1_STANDARD_PATH:true,document:{body:{dataset:{nativeMenuScreen:key}}},window:{},S:{actor:{role,ledgerAvailable:true},homeReadFailed:true,homeAccessDenied:denied},$:id=>id==='d1MenuReimbursement'?null:({disabled:id==='manageBtn'?denied:disabled,hidden:false,click:()=>clicked.push(id)})};
  return {clicked,result:vm.runInNewContext('Promise.resolve()'+navigation,ctx)};
 };
 for(const [key,id] of Object.entries(directTargets).filter(([k])=>!['cash','reimbursement'].includes(k))){const x=faultDirect(key,'admin');await x.result;assert.deepEqual(x.clicked,[id]);}
 for(const key of ['cash','reimbursement']){const x=faultDirect(key,'duty',true);await x.result;assert.deepEqual(x.clicked,['manageBtn']);}
 for(const [role,denied] of [['member',false],['admin',true]]){const x=faultDirect('adminManagement',role,false,denied);await assert.rejects(()=>x.result,/利用権限/);assert.deepEqual(x.clicked,[]);}
 console.log('D1 home fault isolation: unknown/timeout/read failure, authenticated management and LIFF fallback, finance/auth fences PASS');
 console.log('D1 collection generated UI: single card click, interactive exclusions, signed amount, no success messages, top warnings and unknown fence PASS');
 console.log('Native attendance cards: chronological cards, local choices/drafts, undecided count, explicit save, lock, unknown/reload and LIFF close PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
/* Sky Premium Sport is D1-only, and does not replace existing control/route markup. */
{
 const skyAssets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(require('node:path').resolve(__dirname,'..'));
 const skyAssert=require('node:assert/strict');
 for(const name of ['live.html','registration.html','attendance.html','visitor.html','visitor-admin.html','schedule-master.html','participants.html','participants-tall.html','match.html','match-view.html','guest.html','my-smash.html','my-smash-gacha.html']){
  skyAssert.match(skyAssets[name],/<body data-sky-theme="premium-sport"/);
  skyAssert.match(skyAssets[name],/<link rel="stylesheet" href="d1-sky-premium\.css">/);
  skyAssert.match(skyAssets['d1-sky-premium.css'],/\.match-round\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 }
 skyAssert.match(skyAssets['my-smash-gacha.html'],/id="smashReveal"/);
 skyAssert.match(skyAssets['attendance.html'],/id="attendanceEditor"/);
 skyAssert.match(skyAssets['match-view.html'],/data-match-mode="view"/);
}
