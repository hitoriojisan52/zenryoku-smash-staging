'use strict';
// D1-only build-time layout normalization. Keep original IDs, attributes and
// event handlers; never infer actions from labels or change disabled/hidden state.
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
}
module.exports={normalizeToolbars};
