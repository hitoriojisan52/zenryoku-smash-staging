// Read-only, bounded discovery for the association's public site. Never forward
// a member request's headers, cookies or body. Returned text is evidence only.
const ORIGIN='https://ichikawabad.cloudfree.jp';
const HTML_LIMIT=1024*1024, PDF_LIMIT=4*1024*1024, XLSX_LIMIT=2*1024*1024;
// Count actual upstream HTTP requests, including redirects and failed requests.
// A single administrator operation must not turn into an exploratory crawl.
const LIST_REQUEST_LIMIT=4, DETAIL_REQUEST_LIMIT=4;
// Fixed public diagnostics, never remote response text, URL or member data.
export const associationErrorDetails=Object.freeze(['ENTRY_ASSOCIATION_NETWORK','ENTRY_ASSOCIATION_TIMEOUT','ENTRY_ASSOCIATION_REFUSED','ENTRY_ASSOCIATION_HTTP','ENTRY_ASSOCIATION_NOT_FOUND','ENTRY_ASSOCIATION_REDIRECT','ENTRY_ASSOCIATION_SIZE','ENTRY_ASSOCIATION_DECODE','ENTRY_ASSOCIATION_LAYOUT','ENTRY_ASSOCIATION_SIGNATURE','ENTRY_ASSOCIATION_INTERNAL']);
const issue=(kind,message)=>Object.assign(Error(message),{code:'unavailable',detail:'ENTRY_ASSOCIATION_'+kind});
const badText=s=>String(s).includes('\uFFFD');
function requestBudget(limit,signal){
 const visited=new Set();let used=0,stopped=false;
 return {get stopped(){return stopped||signal?.aborted||used>=limit;},
  stop(){stopped=true;},
  take(url){if(this.stopped)throw issue(signal?.aborted?'TIMEOUT':'REDIRECT','協会サイトへの取得を中止しました。');if(visited.has(url))throw issue('REDIRECT','同じ参照先は再取得しません。');visited.add(url);used++;}};
}
const norm=s=>String(s).normalize('NFKC').replace(/\s+/g,' ').trim();
const decodeEntities=s=>s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(m,k)=>{const a={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};if(k[0]!=='#')return a[k.toLowerCase()]??m;const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1));return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):''});
const clean=s=>s.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
const plain=s=>norm(decodeEntities(clean(s).replace(/<br\s*\/?\s*>|<\/p\s*>/gi,'\n').replace(/<[^>]*>/g,' ')));
export function associationUrl(raw,base=ORIGIN+'/'){
 if(typeof raw!=='string'||raw.length>2048||badText(raw)||/[\x00-\x20\\]/.test(raw.trim()))throw Error('参照先URLが不正です。');
 const decoded=decodeEntities(raw.trim());if(badText(decoded))throw Error('参照先URLが不正です。');const u=new URL(decoded,base);if(u.origin!==ORIGIN||u.username||u.password||u.search||/%(?:2f|5c|00|25)|%ef%bf%bd/i.test(u.pathname))throw Error('協会サイト以外は自動取得できません。');u.hash='';return u.href;
}
function anchors(html,base){const out=[];for(const m of clean(html).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)){const h=/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[1]);if(!h)continue;try{const url=associationUrl(h[1]??h[2]??h[3],base),label=plain(m[2]);if(!badText(label))out.push({url,label});}catch{}}return out;}
export function decodeAssociationHtml(bytes,contentType=''){
 if(bytes.byteLength>HTML_LIMIT)throw issue('SIZE','行事予定ページが大きすぎます。');
 const hint=x=>x.match(/charset\s*=\s*["']?([\w-]+)/i)?.[1]?.toLowerCase();
 const encoding=x=>/^(?:shift[_-]?jis|sjis|windows-31j|cp932|ms932|x-sjis|ms_kanji)$/.test(x??'')?'shift-jis':x==='euc-jp'?'euc-jp':/^(?:utf-8|utf8)$/.test(x??'')?'utf-8':null;
 const header=encoding(hint(contentType)),meta=encoding(hint(new TextDecoder().decode(bytes.subarray(0,8192)))),cjk=[header,meta].find(x=>x==='shift-jis'||x==='euc-jp');
 const bom=bytes[0]===239&&bytes[1]===187&&bytes[2]===191;
 const order=bom?['utf-8']:cjk?[...new Set([header??meta,cjk].filter(Boolean))]:['utf-8','shift-jis'];
 for(const enc of order)try{return new TextDecoder(enc,{fatal:true}).decode(bytes)}catch{}
 // A legacy page can contain a damaged byte in an unrelated footer. Only
 // recover with its declared encoding; never guess from two lossy decodes.
 // The parser rejects replacement characters in candidate fields and URLs.
 if(!bom&&cjk)try{return new TextDecoder(cjk).decode(bytes)}catch{}
 throw issue('DECODE','協会ページの文字コードを読み取れませんでした。');
}
export function discoverScheduleLinks(html,base=ORIGIN+'/index.html'){
 return [...new Set(anchors(html,base).filter(a=>/大会[・･]?各種行事|行事予定|大会予定/.test(a.label)&&/\.html?$/i.test(new URL(a.url).pathname)).map(a=>a.url))].slice(0,5);
}
const validDate=(y,m,d)=>{const x=`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;return Number.isFinite(Date.parse(x+'T00:00Z'))&&new Date(x+'T00:00Z').toISOString().slice(0,10)===x?x:null};
function dates(text,year){const res=[];for(const x of norm(text).matchAll(/(?:(\d{4})年\s*)?(\d{1,2})月\s*(\d{1,2})日/g)){const m=Number(x[2]),d=Number(x[3]),y=x[1]?Number(x[1]):year+(m<4?1:0),v=validDate(y,m,d);if(v)res.push(v);}return [...new Set(res)]}
function docLinks(html,base){return anchors(html,base).flatMap(a=>{const p=new URL(a.url).pathname;const kind=/\.pdf$/i.test(p)&&/要項|案内|essential/i.test(a.label+' '+p)?'guidance':/\.xlsx?$/i.test(p)&&/申込|申請|entry/i.test(a.label+' '+p)?'template':/\.html?$/i.test(p)&&/特設|要項|案内/.test(a.label)?'detail':null;return kind?[{...a,kind}]:[];});}
export function parseAssociationSchedule(html,base){
 if(typeof html!=='string'||html.length>HTML_LIMIT)throw issue('SIZE','行事予定ページが大きすぎます。');html=clean(html);const headings=[...html.matchAll(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]\s*>/gi)].map(m=>plain(m[1])).filter(x=>/20\d{2}\s*年度/.test(x));const heading=headings.length?headings.join(' '):plain(html.slice(0,2000));const years=[...new Set([...heading.matchAll(/(20\d{2})\s*年度/g)].map(m=>Number(m[1])))];if(years.length!==1)throw issue(badText(html)?'DECODE':'LAYOUT','掲載年度を特定できません。参照先を確認してください。');// The published site has separate adult, senior-representative, ladies and school sections.
 // Require an actual section heading (not a table-of-contents link or tournament title).
 const scopeHeadings=[...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)];
 const adults=scopeHeadings.filter(m=>/^大会予定等\s*\(\s*成年中心\s*\)$/.test(plain(m[2])));
 if(adults.length!==1)throw issue('LAYOUT','成年中心の大会予定区画を特定できません。手動登録を利用してください。');
 const adult=adults[0],start=adult.index+adult[0].length,next=scopeHeadings.find(m=>m.index>adult.index&&Number(m[1])<=Number(adult[1]));html=html.slice(start,next?.index??html.length);
 const fiscalYear=years[0],events=[],warnings=badText(html)?['一部の文字を判読できませんでした。取得候補と原文を確認してください。']:[];
 // Expand only explicit HTML table spans. Group rows by the same physical
 // name cell, never by approximate title/date. Unknown table layout fails closed.
 for(const table of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table\s*>/gi)){
  let dateCol=-1,nameCol=-1,docCol=-1,venueCol=-1;const carry=new Map(),grouped=new Map();
  for(const row of table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)){
   const cells=[];for(const [col,v] of carry){cells[col]=v.cell;if(--v.left===0)carry.delete(col);}
   let col=0;for(const m of row[1].matchAll(/<(td|th)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi)){
    while(cells[col])col++;const span=k=>{const a=new RegExp(`\\b${k}\\s*=\\s*["']?(\\d+)`,'i').exec(m[2]);return a?Number(a[1]):1;},rows=span('rowspan'),cols=span('colspan');if(rows<1||rows>100||cols<1||cols>20||col+cols>40)throw Error('表の結合範囲を確認できません。');const cell={html:m[3],text:plain(m[3])};for(let i=0;i<cols;i++){if(cells[col+i])throw Error('表の結合位置を確認できません。');cells[col+i]=cell;if(rows>1)carry.set(col+i,{cell,left:rows-1});}col+=cols;
   }
   const texts=cells.map(c=>c?.text??'');const d=texts.findIndex(x=>/^日\s*付$|^開催日$/.test(x)),n=texts.findIndex(x=>/^大会名$|^行事名$/.test(x));if(d>=0&&n>=0){dateCol=d;nameCol=n;docCol=texts.findIndex(x=>/案内|申込/.test(x));venueCol=texts.findIndex(x=>/^会\s*場$/.test(x));continue;}if(dateCol<0)continue;
   const dc=cells[dateCol],nc=cells[nameCol],vc=venueCol>=0?cells[venueCol]:null;if([dc,nc,vc].some(c=>c&&badText(c.text))){warnings.push('文字を判読できない大会行を除外しました。原文を確認してください。');continue;}const days=dates(dc?.text??'',fiscalYear);if(!days.length||!nc?.text||dc===nc){if(texts.some(x=>/大会|\d+月\d+日/.test(x)))warnings.push('日付・大会名の対応を確認できない行があります。');continue;}
   const lines=nc.html.split(/<br\s*\/?\s*>/gi).map(plain).filter(Boolean),last=lines.at(-1)??'';
   // A venue can share its line with the last event (e.g. men's trio). Split only an explicit whitespace-delimited venue suffix, or a standalone venue line.
   const suffix=/(?:^|\s)((?:市川市)?[\p{L}\p{N}ー・]{1,60}(?:体育館|スポーツセンター|アリーナ))$/u.exec(last);
   const venueLine=suffix&&!/シングルス|ダブルス|トリダブ|大会|団体戦/.test(suffix[1])&&(suffix.index>0||lines.length>1);
   const remaining=venueLine?[...lines.slice(0,-1),last.slice(0,suffix.index).trim()].filter(Boolean):lines;
   const title=venueLine?remaining.map(x=>x.replace(/^[・･]+/,'').trim()).filter(Boolean).join('・'):nc.text;
   const rawVenue=vc&&vc!==dc&&vc!==nc?vc.text||null:venueLine?suffix[1]:null;
   const venue=/^(?:市川市)?塩浜市民体育館$/.test(rawVenue??'')?'塩浜体育館':rawVenue;
   if(title.length>200){warnings.push('大会名が長すぎる行があります。');continue;}
   const docs=docLinks(docCol>=0&&cells[docCol]!==nc?cells[docCol]?.html??'':'',base),prev=grouped.get(nc),documents=[...new Map([...(prev?.documents??[]),...docs].map(v=>[v.url,v])).values()];
   if(prev){prev.dates=[...new Set([...prev.dates,...days])];prev.documents=documents;prev.dateText=norm(prev.dateText+' '+dc.text).slice(0,200);prev.requiresReview=true;continue;}
   const item={title,dates:days,venue,documents,source:associationUrl(base),dateText:dc.text.slice(0,200),excluded:/[夏冬]季.*団体戦/.test(title),requiresReview:days.length>1||!venue||(dc.text.match(/\d{1,2}日/g)??[]).length>days.length};grouped.set(nc,item);events.push(item);if(events.length>500)throw Error('大会一覧の件数が上限を超えています。');
  }
 }
 if(!events.length)throw issue(badText(html)?'DECODE':'LAYOUT','大会一覧を解析できません。手動登録を利用してください。');return {fiscalYear,events,warnings:[...new Set(warnings)]};
}
async function boundedFetch(raw,{fetcher=fetch,limit,kind,signal,budget=requestBudget(DETAIL_REQUEST_LIMIT,signal)}){
 let url=associationUrl(raw);for(let i=0;i<=3;i++){
  budget.take(url);let res;try{res=await fetcher(url,{method:'GET',redirect:'manual',credentials:'omit',headers:{accept:kind==='html'?'text/html':kind==='guidance'?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'},signal});}catch(e){budget.stop();throw issue(signal?.aborted||e?.name==='TimeoutError'||e?.name==='AbortError'?'TIMEOUT':'NETWORK','協会サイトへの通信に失敗しました。');}
  if([301,302,303,307,308].includes(res.status)){const dest=res.headers.get('location');await res.body?.cancel();if(!dest||i===3){budget.stop();throw issue('REDIRECT','参照先の移動を確認できません。');}try{url=associationUrl(dest,url)}catch(e){budget.stop();throw issue('REDIRECT','協会サイト以外への移動を拒否しました。');}continue;}
  if(!res.ok){if(![404,410].includes(res.status))budget.stop();await res.body?.cancel();throw issue([401,403,429].includes(res.status)?'REFUSED':[404,410].includes(res.status)?'NOT_FOUND':'HTTP','協会サイトから取得できませんでした。');}const length=res.headers.get('content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>limit)){budget.stop();await res.body?.cancel();throw issue('SIZE','資料が大きすぎます。');}
  const reader=res.body?.getReader();if(!reader)throw issue('HTTP','資料が空です。');let total=0;const chunks=[];try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit)throw issue('SIZE','資料が大きすぎます。');chunks.push(value);}}catch(e){budget.stop();throw associationErrorDetails.includes(e?.detail)?e:issue(signal?.aborted||e?.name==='TimeoutError'||e?.name==='AbortError'?'TIMEOUT':'NETWORK','協会サイトの資料を読み取れませんでした。');}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
  if(kind==='guidance'&&new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw Error('PDFの形式が不正です。');if(kind==='template'&&(bytes[0]!==80||bytes[1]!==75||bytes[2]!==3||bytes[3]!==4))throw Error('xlsx形式を確認してください。旧xlsは手動変換が必要です。');return {url,bytes,contentType:res.headers.get('content-type')??''};
 }throw Error('参照先を確認できません。');
}
// Stage 1 only: no PDF or workbook downloads. Caller must be authenticated
// admin and supply a fixed configuration, not arbitrary user-supplied URLs.
export async function fetchAssociationSchedule({fetcher=fetch,signal=AbortSignal.timeout(12000),fallback=ORIGIN+'/gyouji.html'}={}){
 const budget=requestBudget(LIST_REQUEST_LIMIT,signal);
 const get=async url=>{const r=await boundedFetch(url,{fetcher,limit:HTML_LIMIT,kind:'html',signal,budget});return {url:r.url,html:decodeAssociationHtml(r.bytes,r.contentType)};};
 // The published schedule is the primary source. Discover a new location
 // only after an explicit 404/410; never retry on denial, timeout or parse failure.
 const primary=associationUrl(fallback);let failure;
 try{const page=await get(primary);return parseAssociationSchedule(page.html,page.url)}catch(e){if(e?.detail!=='ENTRY_ASSOCIATION_NOT_FOUND'||budget.stopped)throw e;failure=e;}
 let links=[];try{const home=await get(ORIGIN+'/index.html');links=discoverScheduleLinks(home.html,home.url)}catch(e){failure=e;}
 links=[...new Set(links)].filter(url=>url!==primary&&url!==ORIGIN+'/index.html').slice(0,2);
 for(const url of links){if(budget.stopped)break;try{const page=await get(url);return parseAssociationSchedule(page.html,page.url)}catch(e){
  // Preserve a useful parse/decode diagnosis rather than hiding it behind
  // an absent fallback. A stopped budget always retains the transport cause.
  if(budget.stopped||!failure||e?.detail!=='ENTRY_ASSOCIATION_NOT_FOUND')failure=e;
 }}
 if(signal.aborted)throw issue('TIMEOUT','協会サイトの取得が時間内に完了しませんでした。');
 if(associationErrorDetails.includes(failure?.detail))throw failure;
 throw issue('LAYOUT','協会の大会一覧を取得できません。参照先または手入力を確認してください。');
}
// Stage 2 only: accept links from a freshly verified list, not client supplied
// arbitrary URLs. Caller must verify selection and enforce administrator role.
export async function fetchAssociationDocument(document,{fetcher=fetch,signal=AbortSignal.timeout(12000),budget=requestBudget(DETAIL_REQUEST_LIMIT,signal)}={}){
 const kind=document?.kind;if(!['guidance','template'].includes(kind))throw Error('資料形式を確認してください。');const url=associationUrl(document.url);if(kind==='guidance'&&!/\.pdf$/i.test(new URL(url).pathname)||kind==='template'&&!/\.xlsx$/i.test(new URL(url).pathname))throw Error('資料形式を確認してください。');return boundedFetch(url,{fetcher,signal,kind,limit:kind==='guidance'?PDF_LIMIT:XLSX_LIMIT,budget});
}

// A short-lived HMAC binds a selection to the authenticated LINE subject.
// The browser cannot mint new document URLs or turn this into a proxy.
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
const b64url=bytes=>b64(bytes).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const from64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const reject=code=>{throw Object.assign(Error(code),{code});};
async function signingKey(key){if(typeof key!=='string'||key.length<32)reject('unavailable');return crypto.subtle.importKey('raw',encoder.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
async function ticket(event,subject,key,now){const data=encoder.encode(JSON.stringify(['entry-association-v1',now.getTime()+15*60*1000,event]));if(data.length>6500)return null;const payload=b64url(data),signed=encoder.encode('entry-association-v1:'+subject+':'+payload);return payload+'.'+b64url(new Uint8Array(await crypto.subtle.sign('HMAC',key,signed)));}
async function verifiedTicket(token,subject,key,now){if(typeof token!=='string'||token.length>9000||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token))reject('invalid_input');const [a,b]=token.split('.');try{const data=from64(a),signature=from64(b);if(b64url(data)!==a||b64url(signature)!==b)reject('invalid_input');if(!await crypto.subtle.verify('HMAC',key,signature,encoder.encode('entry-association-v1:'+subject+':'+a)))reject('forbidden');const [tag,expiry,event]=JSON.parse(decoder.decode(data));if(tag!=='entry-association-v1'||!Number.isFinite(expiry)||expiry<now.getTime()||expiry>now.getTime()+15*60*1000||!Array.isArray(event.documents))reject('forbidden');return event;}catch(e){if(e.code)throw e;reject('invalid_input');}}
export async function readAssociationList({body,verifiedLineSubject:subject,auditHmacKey,now=new Date(),associationFetcher=fetch}){
 if(!body||Object.keys(body).length||!/^U[a-f0-9]{32}$/i.test(subject??''))reject('invalid_input');let key;try{key=await signingKey(auditHmacKey)}catch{throw issue('SIGNATURE','大会候補の署名を準備できませんでした。');}
 let list;try{list=await fetchAssociationSchedule({fetcher:associationFetcher});}catch(e){if(associationErrorDetails.includes(e?.detail))throw e;throw issue('INTERNAL','大会一覧の取得処理に失敗しました。');}
 const events=[];try{for(const event of list.events){const token=await ticket(event,subject,key,now);events.push({...event,token});}}catch{throw issue('SIGNATURE','大会候補の署名を作成できませんでした。');}return {...list,events};
}
export async function readAssociationDetail({body,verifiedLineSubject:subject,auditHmacKey,now=new Date(),associationFetcher=fetch}){
 if(!body||Object.keys(body).length!==1||!Object.hasOwn(body,'token')||!/^U[a-f0-9]{32}$/i.test(subject??''))reject('invalid_input');const event=await verifiedTicket(body.token,subject,await signingKey(auditHmacKey),now),signal=AbortSignal.timeout(12000),warnings=[],files=[],budget=requestBudget(DETAIL_REQUEST_LIMIT,signal);let docs=event.documents;
 // Follow one explicitly linked same-origin detail page, never a crawler.
 const detail=docs.filter(d=>d.kind==='detail');if(detail.length===1&&!docs.some(d=>d.kind==='guidance'||d.kind==='template'))try{const p=await boundedFetch(detail[0].url,{fetcher:associationFetcher,limit:HTML_LIMIT,kind:'html',signal,budget});docs=docLinks(decodeAssociationHtml(p.bytes,p.contentType),p.url);}catch{warnings.push('特設ページを取得できませんでした。');}
 for(const kind of ['guidance','template']){
  if(budget.stopped){warnings.push('協会サイトへの追加取得を中止しました。残りの資料は手動選択してください。');break;}
  const candidates=[...new Map(docs.filter(d=>d.kind===kind).map(d=>[d.url,d])).values()];let chosen=candidates.length===1?candidates[0]:null;
  if(kind==='template'&&!chosen){const general=candidates.filter(d=>/一般用|一般申込/.test(d.label));if(general.length===1)chosen=general[0];}
  const label=kind==='guidance'?'大会要項':'申込用紙';if(!chosen){warnings.push(label+(candidates.length?'の候補が複数あります。原本を選択してください。':'が未公開または取得できません。手動選択が可能です。'));continue;}
  try{const x=await fetchAssociationDocument(chosen,{fetcher:associationFetcher,signal,budget});const digest=await crypto.subtle.digest('SHA-256',x.bytes);files.push({kind,url:x.url,sha256:Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join(''),base64:b64(x.bytes)});}catch{warnings.push(label+'を取得できませんでした。ファイルを手動選択してください。');}
 }return {event,files,warnings};
}
