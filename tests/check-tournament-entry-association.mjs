import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {associationUrl,decodeAssociationHtml,discoverScheduleLinks,parseAssociationSchedule,fetchAssociationSchedule,fetchAssociationDocument} from '../d1-staging/app-native/tournament-entry-association.mjs';
const origin='https://ichikawabad.cloudfree.jp',home='<a href="new_2027.html">大会・各種行事</a><a href="https://else.example/">行事予定</a>';
// Fictional table modeled on the visible public column labels; no original data.
const page=`<html><meta charset="Shift_JIS"><h2>2026年度（令和8年度）</h2><table><tr><th></th><th>日 付</th><th>大会名</th><th>案内・申込</th><th>結果</th></tr><tr><td>●</td><td>1月9日(土)</td><td>架空大会<br>架空体育館</td><td><a href="2026/example_essential.pdf">要項</a><a href="2026/example_entry.xlsx">申込書</a><a href="https://else.example/entry.xlsx">申込書</a><a href="2026/result.pdf">結果</a></td><td></td></tr><tr><td></td><td>11月29日<br>12月5日<br>12月6日</td><td>冬季団体戦<br>架空体育館</td><td><a href="special.html">特設</a></td><td></td></tr><tr><td>●</td><td>2月30日</td><td>不正な大会</td><td></td></tr></table></html>`;
const sjis=execFileSync('iconv',['-f','UTF-8','-t','CP932'],{input:page});assert.equal(decodeAssociationHtml(sjis),page);
assert.deepEqual(discoverScheduleLinks(home),[origin+'/new_2027.html']);
const p=parseAssociationSchedule(page,origin+'/new_2027.html');assert.equal(p.fiscalYear,2026);assert.equal(p.events.length,2);assert.deepEqual(p.events[0].dates,['2027-01-09']);assert.equal(p.events[0].venue,'架空体育館');assert.deepEqual(p.events[0].documents.map(x=>x.kind),['guidance','template']);assert.deepEqual(p.events[1].dates,['2026-11-29','2026-12-05','2026-12-06']);assert(p.events[1].excluded&&p.events[1].requiresReview);assert(p.warnings.length);
for(const x of ['https://evil.example/a','//evil.example/a','http://ichikawabad.cloudfree.jp/a','https://ichikawabad.cloudfree.jp@evil.example/a','https://ichikawabad.cloudfree.jp:444/a','/a?url=http://evil.example','/a%2fb','/a\\b'])assert.throws(()=>associationUrl(x));
let calls=[];const fetcher=async(url,opts)=>{calls.push(url);assert.equal(opts.redirect,'manual');assert.equal(opts.credentials,'omit');assert(!('cookie' in opts.headers));if(url.endsWith('/index.html'))return new Response(home);if(url.endsWith('/new_2027.html'))return new Response(sjis);if(url.endsWith('/example_essential.pdf'))return new Response('%PDF-1.7\nfictional');if(url.endsWith('/example_entry.xlsx'))return new Response(new Uint8Array([80,75,3,4,0]));throw Error('unexpected');};
const list=await fetchAssociationSchedule({fetcher});assert.deepEqual(calls,[origin+'/index.html',origin+'/new_2027.html']);assert.equal(list.events[0].title,'架空大会');await fetchAssociationDocument(list.events[0].documents[0],{fetcher});assert.equal(calls.length,3);assert(calls[2].endsWith('.pdf'));await fetchAssociationDocument(list.events[0].documents[1],{fetcher});assert.equal(calls.length,4);
let redirectCalls=0;await assert.rejects(fetchAssociationDocument(list.events[0].documents[0],{fetcher:async()=>{redirectCalls++;return new Response(null,{status:302,headers:{location:'https://evil.example/p.pdf'}})}}),/協会サイト以外/);assert.equal(redirectCalls,1);
await assert.rejects(fetchAssociationDocument(list.events[0].documents[0],{fetcher:async()=>new Response('not a pdf')}),/形式/);await assert.rejects(fetchAssociationDocument(list.events[0].documents[0],{fetcher:async()=>new Response('x',{headers:{'content-length':'9000000'}})}),/大きすぎ/);
await assert.rejects(fetchAssociationDocument({kind:'template',url:origin+'/old.xls'},{fetcher}),/形式/);
assert.throws(()=>parseAssociationSchedule('<h2>2025年度、2026年度</h2>',origin+'/gyouji.html'),/年度/);
assert.throws(()=>parseAssociationSchedule('<h2>2026年度</h2>no table',origin+'/gyouji.html'),/解析/);
console.log('PASS association discovery, CP932, fiscal rollover, multi-date candidates, two-stage downloads, origin and redirect restrictions, file size/signature, malformed input');
const {readAssociationList,readAssociationDetail}=await import('../d1-staging/app-native/tournament-entry-association.mjs');
const args={verifiedLineSubject:'U'+'a'.repeat(32),auditHmacKey:'fixture-only-key-'.repeat(4),now:new Date('2026-11-30T00:00:00Z'),associationFetcher:fetcher};calls=[];const signed=await readAssociationList({...args,body:{}});assert.equal(calls.length,2);const token=signed.events[0].token;assert(!Buffer.from(token.split('.')[0],'base64url').toString().includes(args.verifiedLineSubject));const result=await readAssociationDetail({...args,body:{token}});assert.equal(result.files.length,2);assert.equal(calls.length,4);assert(result.files.every(f=>/^[a-f0-9]{64}$/.test(f.sha256)));const before=calls.length;for(const bad of [{...args,body:{token:token.slice(0,-1)+(token.endsWith('A')?'B':'A')}},{...args,verifiedLineSubject:'U'+'b'.repeat(32),body:{token}},{...args,now:new Date('2026-11-30T00:16:00Z'),body:{token}},{...args,body:{url:origin+'/other.pdf'}}])await assert.rejects(readAssociationDetail(bad));assert.equal(calls.length,before);
const merged=parseAssociationSchedule(`<h2>2026年度</h2><table><tr><th>日付</th><th>大会名</th><th>案内・申込</th></tr><tr><td>1月9日</td><td rowspan="2">架空の複数日大会<br>架空体育館</td><td rowspan="2"><a href="x.pdf">要項</a></td></tr><tr><td>1月10日</td></tr></table>`,origin+'/gyouji.html');assert.equal(merged.events.length,1);assert.deepEqual(merged.events[0].dates,['2027-01-09','2027-01-10']);assert(merged.events[0].requiresReview);
console.log('PASS signed selection, tampering/expiry/other subject refusal before fetch, merged rows preserved');
// Request budget covers all upstream attempts, not just successful pages.
for(const status of [401,403,408,429,500,502,503]){
 let seen=[];await assert.rejects(fetchAssociationSchedule({fetcher:async u=>{seen.push(u);return new Response(null,{status})}}));assert.deepEqual(seen,[origin+'/index.html'],`status ${status} must stop exploration`);
}
let seen=[];await assert.rejects(fetchAssociationSchedule({fetcher:async u=>{seen.push(u);throw Error('network down')}}));assert.equal(seen.length,1);
seen=[];await assert.rejects(fetchAssociationSchedule({fetcher:async u=>{seen.push(u);if(u.endsWith('/index.html'))return new Response('<a href="a.html">行事予定</a><a href="b.html">行事予定</a><a href="c.html">行事予定</a>');if(u.endsWith('/a.html'))return new Response(null,{status:302,headers:{location:'a2.html'}});return new Response('no table');}}));assert.deepEqual(seen,[origin+'/index.html',origin+'/a.html',origin+'/a2.html',origin+'/b.html']);
seen=[];await assert.rejects(fetchAssociationSchedule({fetcher:async u=>{seen.push(u);if(u.endsWith('/index.html'))return new Response('<a href="a.html">行事予定</a>');if(u.endsWith('/a.html'))return new Response(null,{status:302,headers:{location:'a.html'}});return new Response(null,{status:404});}}));assert.equal(new Set(seen).size,seen.length);
seen=[];const stopDetail=await readAssociationDetail({...args,body:{token},associationFetcher:async u=>{seen.push(u);return new Response(null,{status:429})}});assert.equal(seen.length,1);assert.equal(stopDetail.files.length,0);assert(stopDetail.warnings.some(w=>w.includes('追加取得を中止')));
seen=[];const partial=await readAssociationDetail({...args,body:{token},associationFetcher:async u=>{seen.push(u);if(u.endsWith('pdf'))return new Response('%PDF-1.7\nfictional');return new Response(null,{status:503});}});assert.equal(seen.length,2);assert.equal(partial.files.length,1);
seen=[];const redirects=await readAssociationDetail({...args,body:{token},associationFetcher:async u=>{seen.push(u);return new Response(null,{status:302,headers:{location:'r'+seen.length+'.pdf'}})}});assert.equal(seen.length,4);assert.equal(redirects.files.length,0);
console.log('PASS bounded upstream requests including redirects, no repeat URL, refusal/network stop, partial documents retained');
seen=[];await assert.rejects(fetchAssociationSchedule({fetcher:async u=>{seen.push(u);return new Response(null,{status:302,headers:{location:'https://evil.example/'}})}}));assert.equal(seen.length,1);
seen=[];await assert.rejects(fetchAssociationSchedule({fetcher:async u=>{seen.push(u);return new Response('x',{headers:{'content-length':'1048577'}})}}));assert.equal(seen.length,1);

// Legacy markup: declared CP932 with an invalid byte outside the schedule.
// Preserve good rows; never use a replacement character as a candidate or URL.
const separate=`<meta charset="Shift_JIS"><h2>2026年度</h2><table><tr><th>日 付</th><th>大会名</th><th>会場</th><th>案内・申込</th></tr><tr><td>1月 9日</td><td>架空大会</td><td>架空体育館</td><td><a href="ok.pdf">要項</a></td></tr></table>`;
const damaged=Buffer.concat([execFileSync('iconv',['-f','UTF-8','-t','CP932'],{input:separate+'<footer>'}),Buffer.from([0x81,0x20]),Buffer.from('</footer>')]);
assert.throws(()=>new TextDecoder('shift-jis',{fatal:true}).decode(damaged));
const recovered=decodeAssociationHtml(damaged,'text/html; charset=ISO-8859-1');assert(recovered.includes('\uFFFD'));const recoveredList=parseAssociationSchedule(recovered,origin+'/gyouji.html');assert.equal(recoveredList.events[0].venue,'架空体育館');assert.equal(recoveredList.events[0].requiresReview,false);assert(recoveredList.warnings.length);
assert.equal(decodeAssociationHtml(sjis,'text/html; charset=utf-8'),page);
assert.throws(()=>parseAssociationSchedule(recovered.replace('架空大会','架空\uFFFD大会'),origin+'/gyouji.html'),e=>e.detail==='ENTRY_ASSOCIATION_DECODE');
assert.throws(()=>parseAssociationSchedule(recovered.replace('1月 9日','1月 \uFFFD日'),origin+'/gyouji.html'),e=>e.detail==='ENTRY_ASSOCIATION_DECODE');
assert.throws(()=>parseAssociationSchedule(recovered.replace('架空体育館','架空\uFFFD体育館'),origin+'/gyouji.html'),e=>e.detail==='ENTRY_ASSOCIATION_DECODE');
for(const url of ['/\uFFFD.pdf','/%EF%BF%BD.pdf','/&#65533;.pdf'])assert.throws(()=>associationUrl(url));
assert.equal(parseAssociationSchedule(recovered.replace('ok.pdf','\uFFFD.pdf'),origin+'/gyouji.html').events[0].documents.length,0);
assert.equal(parseAssociationSchedule(recovered.replace('>要項<','>要\uFFFD項<'),origin+'/gyouji.html').events[0].documents.length,0);
for(const [status,detail] of [[403,'REFUSED'],[429,'REFUSED'],[503,'HTTP']]){let n=0;await assert.rejects(readAssociationList({...args,body:{},associationFetcher:async()=>{n++;return new Response(null,{status})}}),e=>e.code==='unavailable'&&e.detail==='ENTRY_ASSOCIATION_'+detail);assert.equal(n,1);}
for(const [error,detail] of [[new Error('private diagnostic'),'NETWORK'],[new DOMException('timeout','TimeoutError'),'TIMEOUT']]){let n=0;await assert.rejects(readAssociationList({...args,body:{},associationFetcher:async()=>{n++;throw error}}),e=>e.code==='unavailable'&&e.detail==='ENTRY_ASSOCIATION_'+detail&&!e.message.includes('private diagnostic'));assert.equal(n,1);}
let n=0;await assert.rejects(readAssociationList({...args,body:{},associationFetcher:async()=>{n++;return new Response(n===1?home:'<h2>2026年度</h2>no table')}}),e=>e.detail==='ENTRY_ASSOCIATION_LAYOUT');assert.equal(n,3);
console.log('PASS legacy charset recovery, separate venue, malformed field/URL exclusion, bounded diagnostics');

const {entryRoutes,entryAssociationErrorDetail}=await import('../d1-staging/app-native/tournament-entry-routes.mjs');
const routeMap=entryRoutes('/d1-app/v1/'),listRoute=routeMap.get('/d1-app/v1/tournament-entry/association-list');assert.equal(listRoute.admin,true);assert.equal(listRoute.write,false);
const {associationErrorDetails}=await import('../d1-staging/app-native/tournament-entry-association.mjs');
for(const detail of associationErrorDetails){assert.equal(entryAssociationErrorDetail(listRoute,'unavailable',detail),detail);assert.equal(entryAssociationErrorDetail(listRoute,'forbidden',detail),null);assert.equal(entryAssociationErrorDetail(routeMap.get('/d1-app/v1/tournament-entry/application'),'unavailable',detail),null);assert.equal(entryAssociationErrorDetail(undefined,'unavailable',detail),null)}
assert.equal(entryAssociationErrorDetail(listRoute,'unavailable','private exception text'),null);
await assert.rejects(listRoute.run({...args,body:{},associationFetcher:async()=>new Response(null,{status:403})}),e=>entryAssociationErrorDetail(listRoute,e.code,e.detail)==='ENTRY_ASSOCIATION_REFUSED');
console.log('PASS scoped route diagnostic allowlist; non-association routes and arbitrary details refused');

// A signing/setup failure cannot masquerade as a website failure or initiate a fetch.
let keyRequests=0;await assert.rejects(readAssociationList({...args,body:{},auditHmacKey:'bad',associationFetcher:async()=>{keyRequests++;throw Error('unexpected request')}}),e=>e.detail==='ENTRY_ASSOCIATION_SIGNATURE');assert.equal(keyRequests,0);
// Temporary diagnostic; this block is removed before integration. Only a newly
// opened PR from our exact diagnostic branch, on its first run, can query the
// known current public schedule URL once. Never follow redirects or fetch files.
async function inspectPublicSchedule(fetcher){
 const result={phase:'request',status:null,bytes:0};let reader;
 try{const r=await fetcher(origin+'/gyouji.html',{method:'GET',redirect:'manual',credentials:'omit',headers:{accept:'text/html'},signal:AbortSignal.timeout(12000)});result.status=r.status;
  if(!r.ok||r.redirected){await r.body?.cancel();return {...result,phase:'http'};}
  const cap=1024*1024,len=r.headers.get('content-length');if(len&&(!/^\d+$/.test(len)||Number(len)>cap)){await r.body?.cancel();return {...result,phase:'size'};}
  reader=r.body?.getReader();if(!reader)return {...result,phase:'empty'};const chunks=[];
  for(;;){const {done,value}=await reader.read();if(done)break;result.bytes+=value.byteLength;if(result.bytes>cap)return {...result,phase:'size'};chunks.push(value);}
  result.phase='decode';const html=decodeAssociationHtml(Buffer.concat(chunks),r.headers.get('content-type')??'');result.tables=(html.match(/<table\b/gi)??[]).length;result.replacement=html.includes('\uFFFD');result.phase='parse';
  const list=parseAssociationSchedule(html,origin+'/gyouji.html');return {...result,phase:'success',fiscalYear:list.fiscalYear,events:list.events.length,future:list.events.filter(e=>!e.excluded&&e.dates.some(d=>d>='2026-11-30')).length,withGuidance:list.events.filter(e=>e.documents.some(d=>d.kind==='guidance')).length,withTemplate:list.events.filter(e=>e.documents.some(d=>d.kind==='template')).length};
 }catch(e){return {...result,detail:associationErrorDetails.includes(e?.detail)?e.detail:null};}finally{if(reader){await reader.cancel().catch(()=>{});reader.releaseLock();}}
}
let probeCalls=0;const probe=await inspectPublicSchedule(async(url,opt)=>{probeCalls++;assert.equal(url,origin+'/gyouji.html');assert.equal(opt.redirect,'manual');return new Response(sjis)});assert.equal(probeCalls,1);assert.equal(probe.phase,'success');assert.equal(probe.events,2);
probeCalls=0;assert.equal((await inspectPublicSchedule(async()=>{probeCalls++;return new Response(null,{status:302,headers:{location:'https://else.example/'}})})).phase,'http');assert.equal(probeCalls,1);
const gh=process.env;if(gh.GITHUB_REPOSITORY==='hitoriojisan52/zenryoku-smash-staging'&&gh.GITHUB_EVENT_NAME==='pull_request'&&gh.GITHUB_HEAD_REF==='fix/tournament-association-runtime-20261130'&&gh.GITHUB_RUN_ATTEMPT==='1'){
 const ev=JSON.parse((await import('node:fs')).readFileSync(gh.GITHUB_EVENT_PATH,'utf8'));if(ev.action==='opened'&&ev.pull_request?.head?.repo?.full_name===gh.GITHUB_REPOSITORY)console.log('ENTRY_ASSOCIATION_PUBLIC_PROBE: '+JSON.stringify(await inspectPublicSchedule(fetch)));
}
