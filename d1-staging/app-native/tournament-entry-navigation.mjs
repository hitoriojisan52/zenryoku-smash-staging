// Fixed, non-authorizing navigation. A tournament ID is a display selector only.
// Kept self-contained so the LIFF bootstrap can serialize this exact function.
export function entryLaunchTarget(search,enabled){
 if(!enabled)return null;
 let q=new URLSearchParams(search),entries=q.getAll('entry'),states=q.getAll('liff.state'),nested=false;
 if(entries.length===0&&states.length===1){
  const s=states[0];if(!s.startsWith('?')&&!s.startsWith('/?'))return null;
  q=new URLSearchParams(s.slice(s.indexOf('?')+1));nested=true;
 }else if(entries.length!==1||states.length!==0)return null;
 if(q.getAll('entry').length!==1||q.get('entry')!=='tournamentEntry')return null;
 if(nested&&[...q.keys()].some(k=>!['entry','tournamentId','view','returnTo'].includes(k)))return null;
 const ids=q.getAll('tournamentId'),views=q.getAll('view'),returns=q.getAll('returnTo');
 if(returns.length>1||returns.length&&!['smash','management'].includes(returns[0])||returns[0]==='management'&&(ids.length!==0||views.length!==1||views[0]!=='manage'))return null;
 if(ids.length>1||views.length>1||ids.length&&!/^[A-Za-z0-9_-]{1,100}$/.test(ids[0])||views.length&&!(ids.length?['manage','events']:['profiles','history','manage']).includes(views[0]))return null;
 const args=new URLSearchParams();if(ids.length)args.set('tournamentId',ids[0]);if(views.length)args.set('view',views[0]);if(returns.length)args.set('returnTo',returns[0]);return '/d1-app/liff/tournament-entry.html'+(args.size?'?'+args.toString():'');
}
export function entryPageSelection(search){
 const q=new URLSearchParams(search);
 if([...q.keys()].some(k=>!['tournamentId','view','returnTo'].includes(k)))return null;
 q.set('entry','tournamentEntry');
 const path=entryLaunchTarget(q.toString(),true);
 if(!path)return null;
 const suffix=path.slice('/d1-app/liff/tournament-entry.html'.length);
 return {path,suffix,profiles:q.get('view')==='profiles',management:q.get('view')==='manage'&&!q.has('tournamentId'),tournamentId:q.get('tournamentId')??null,launch:'/d1-app/liff/?entry=tournamentEntry'+(suffix?'&'+suffix.slice(1):''),registration:'/d1-app/liff/registration.html?entry=tournamentEntry'+(suffix?'&'+suffix.slice(1):'')};
}
export function entryRegistrationSelection(search){
 const q=new URLSearchParams(search);
 if(q.has('liff.state')||q.getAll('entry').length!==1||q.get('entry')!=='tournamentEntry')return null;
 q.delete('entry');return entryPageSelection(q.toString());
}
function once(html,from,to){if(typeof html!=='string'||html.split(from).length!==2)throw Error('ENTRY_ASSET_CONTRACT');return html.replace(from,to)}
export function entryPageHtml(html,nonce,liffId){
 if(!/^[A-Za-z0-9_-]{16,128}$/.test(nonce))throw Error('ENTRY_NONCE');
 if(!/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(liffId))throw Error('ENTRY_LIFF_ID');
 return once(once(once(html,'<style>','<style nonce="'+nonce+'">'),'<script type="module">','<script type="module" nonce="'+nonce+'">'),'<body class="stage-ui entry-page" data-sky-theme="premium-sport">','<body class="stage-ui entry-page" data-sky-theme="premium-sport" data-liff-id="'+liffId+'">');
}
export function entryRegistrationHtml(html,selection){
 // The validated fixed path and query contain only ASCII ID characters.
 const href=selection.launch.replaceAll('&','&amp;');
 return once(html,'</main>','<p><a class="btn-outline" href="'+href+'">大会エントリーへ戻る（承認後）</a></p></main>');
}
export function entryManagementHtml(html){
 if(!html.includes('<div id="memberAccessMembers"></div>'))throw Error('ENTRY_ASSET_CONTRACT');
 return html.replaceAll('権限・通知設定','利用者情報');
}
export function entrySmashHtml(html,available=true){
 if(!available)return once(html,'<div id="smashContent" hidden>','<div id="smashContent" hidden><section class="smash-card"><h2>大会エントリー</h2><button type="button" class="smash-menu-link" disabled>大会募集・申請状況</button><button type="button" class="smash-menu-link" disabled>大会参加履歴</button><p>準備中</p></section>');
 return once(html,'<div id="smashContent" hidden>','<div id="smashContent" hidden><section class="smash-card"><h2>大会エントリー</h2><a class="smash-menu-link" href="/d1-app/liff/tournament-entry.html?returnTo=smash">大会募集・申請状況</a><a class="smash-menu-link" href="/d1-app/liff/tournament-entry.html?view=history&amp;returnTo=smash">大会参加履歴</a></section>');
}
