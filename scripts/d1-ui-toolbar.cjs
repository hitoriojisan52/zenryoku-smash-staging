'use strict';
// D1-only build-time layout normalization. Keep original IDs, attributes and
// event handlers; never infer actions from labels or change disabled/hidden state.
// D1-only title fitting. No business events, storage, or network requests.
function fitSkyManagementHeaders(){
 if(!document.body?.hasAttribute('data-sky-theme'))return;
 const bars=[...document.querySelectorAll('dialog[data-popup-kind="screen"] > .stage-dialog-toolbar,.visitor-page-header,.match-app-titlebar')].filter(bar=>bar.querySelector(':scope > h1,:scope > h2'));
 const entries=bars.map(bar=>({bar,title:bar.querySelector(':scope > h1,:scope > h2'),actions:[...bar.children].filter(n=>!n.matches('h1,h2'))}));
 const pending=new Set();let frame=0;
 function schedule(e){pending.add(e);if(!frame)frame=requestAnimationFrame(()=>{frame=0;for(const v of pending)fit(v);pending.clear();});}
 function fit({bar,title}){
  if(!bar.clientWidth)return;
  // Measure the actual remaining width, including the icon and original
  // action group. Only the title font is adjusted; never resize controls.
  bar.dataset.skyFitHeader='line';
  title.style.setProperty('--sky-fit-font','20px');
  let size=20;
  while(size>12&&title.scrollWidth>title.clientWidth+1){size--;title.style.setProperty('--sky-fit-font',size+'px');}
  if(!title.clientWidth||title.scrollWidth>title.clientWidth+1||bar.scrollWidth>bar.clientWidth+1){
   bar.dataset.skyFitHeader='fallback';
   title.style.setProperty('--sky-fit-font','20px');
  }
 }
 // Track inline size only: title height changes cannot cause a resize loop.
 const owner=new Map(),widths=new WeakMap();
 const resize=typeof ResizeObserver==='function'?new ResizeObserver(records=>{
  for(const x of records){const width=x.contentRect.width;if(widths.get(x.target)===width)continue;widths.set(x.target,width);schedule(owner.get(x.target));}
 }):null;
 for(const e of entries){
  e.bar.dataset.skyFitHeader='line';
  for(const n of [e.bar,...e.actions]){owner.set(n,e);resize?.observe(n);}
  new MutationObserver(()=>schedule(e)).observe(e.title,{childList:true,characterData:true,subtree:true});
  schedule(e);
 }
 window.addEventListener('resize',()=>entries.forEach(schedule),{passive:true});
 document.fonts?.ready.then(()=>entries.forEach(schedule));
}

function normalizeToolbars(assets){
 const edit=(page,fn)=>{assets[page]=fn(assets[page]);};
 function once(s,re,label){const m=[...s.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))];if(m.length!==1)throw Error('D1 toolbar contract: '+label+' ('+m.length+')');return m[0][0];}
 const button=(s,id)=>once(s,new RegExp('<button\\b[^>]*\\bid="'+id+'"[^>]*>[^<]*<\\/button>'),'button '+id);
 function blue(b){return b.replace(/class="([^\"]*)"/,(_,c)=>'class="'+c.replace(/\bbtn-outline\b/,'btn-blue')+'"').replace(/>更新<\/button>/,'>🔄 更新</button>');}
 function move(s,id,before){const b=button(s,id),anchor=button(s,before);return s.replace(b,'').replace(anchor,blue(b)+anchor);}
 edit('live.html',s=>{
  for(const [id,close] of [['d1ArchiveRefresh','d1ArchiveClose'],['d1MatchArchiveRefresh','d1MatchArchiveClose'],['participantReload','participantClose']])s=move(s,id,close);
  s=s.replaceAll('参加連絡・予定修正','参加連絡');
  const old=once(s,/<div class="member-pending-heading"><button\b[^>]*\bid="memberAccessRefresh"[^>]*>[^<]*<\/button><\/div>/,'member refresh row');
  const b=button(s,'memberAccessRefresh'),close=button(s,'memberAccessClose');
  return s.replace(old,'').replace(close,b+close);
 });
 // dialog-close relocates actual screen controls before any network response.
 edit('dialog-close.js',s=>s.replace(once(s,/const topActions=\{\};/,'dialog top actions'),"const topActions={memberAccessDialog:['memberAccessRefresh'],scheduleDialog:['scheduleReload'],stageRegistrationDialog:['stageRegistrationRefresh'],participantDialog:['participantReload']};"));
 edit('dialog-close.js',s=>s.replace(once(s,/ 'receiptPreviewDialog'/,'dialog screen list')," 'receiptPreviewDialog','stageRegistrationDialog','stageRolePreviewDialog'"));
 edit('schedule-master.html',s=>{
  const reload=button(s,'scheduleReload'),close=button(s,'schedulePageClose');
  return s.replace(reload,'').replace(close,'<div class="header-btns">'+reload+close+'</div>');
 });
 // Month navigation: identical direction glyphs, existing wording/IDs/events.
 for(const page of ['live.html','schedule-master.html'])edit(page,s=>{
  const ids=page==='live.html'?['prevMonth','nextMonth','schedulePrevMonth','scheduleNextMonth']:['schedulePrevMonth','scheduleNextMonth'];
  for(const id of ids){const b=button(s,id),prev=/prevmonth$/i.test(id),label=prev?'前月':'翌月';if(!b.endsWith('>'+label+'</button>'))throw Error('month label contract: '+id);s=s.replace(b,b.replace('>'+label+'</button>','>'+(prev?'‹ '+label:label+' ›')+'</button>'));}
  return s;
 });
 // Short shared match title, including the guest QR route; preserve Sky art.
 for(const page of ['match.html','match-view.html','guest.html'])edit(page,s=>{
  const oldTitle='全力☆スマッシュ 対戦表',newTitle='全スマ対戦表';
  const title=once(s,/<title>全力☆スマッシュ 対戦表<\/title>/,'match document title '+page);
  const heading=once(s,/<h1\b[^>]*>[\s\S]*?<\/h1>/,'match heading '+page);
  if(!heading.includes(oldTitle))throw Error('match heading label contract: '+page);
  return s.replace(title,title.replace(oldTitle,newTitle)).replace(heading,heading.replace(oldTitle,newTitle));
 });
 edit('registration.html',s=>{
  const row=once(s,/<div class="registration-actions"><button\b[^>]*\bid="registrationRefresh"[\s\S]*?<\/div>/,'registration actions');
  const title=once(s,/<h1\b[^>]*>[\s\S]*?<\/h1>/,'registration title');
  return s.replace(row,'').replace(title,'<header class="app-header d1-registration-header">'+title+'<div class="header-btns">'+button(row,'registrationRefresh')+button(row,'registrationClose')+'</div></header>');
 });
 // Run after dialog-close has built the original screen toolbars.
 assets['d1-sky-header-fit.js']='('+fitSkyManagementHeaders.toString()+')();';
 for(const page of ['live.html','visitor.html','visitor-admin.html','schedule-master.html','participants.html','participants-tall.html','match.html','match-view.html']){
  if(!assets[page].includes('</body>'))throw Error('Sky fitting body contract '+page);
  edit(page,s=>s.replace('</body>','<script defer src="d1-sky-header-fit.js"></script></body>'));
 }
}
module.exports={normalizeToolbars};
