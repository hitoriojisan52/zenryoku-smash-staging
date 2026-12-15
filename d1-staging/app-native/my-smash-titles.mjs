/** Lifetime read-only achievement projection; no grant ledger or ticket writes. */
import {readActivityTitleRows} from './my-smash-activity.mjs';
import {readMatchTitlePage} from './my-smash-matches.mjs';
import {readEntryTitleSummary,entryTitleGroups} from './tournament-entry-rewards.mjs';
import {assertMySmashAccess,scopedMySmashDb} from './my-smash-read.mjs';
import {nrCatalogVersionSql,nrExpected} from './my-smash-nr-catalog-state.mjs';
const fail=code=>{throw Object.assign(Error(code),{code});};
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const valid=n=>Number.isSafeInteger(n)&&n>=0;
const groups=[
 ['参加','practices','回',[['スマッシュデビュー',1],['スマッシュの仲間入り',5],['バドミントン愛好家',10],['練習の常連',25],['スマッシュ職人',50],['全力スマッシャー',100],['全力レジェンド',200],['全力の鉄人',300],['永遠のスマッシャー',500]]],
 ['参加','hours','時間',[['練習の積み重ね',50],['練習愛好家',100],['努力の証',200],['練習の達人',300],['練習マスター',500],['不屈の努力家',750],['練習レジェンド',1000]]],
 ['試合','matches','試合',[['コートデビュー',1],['期待のプレイヤー',10],['チャレンジプレイヤー',25],['ラリーの達人',50],['コートの常連',100],['コートファイター',200],['コートの猛者',350],['コートマスター',500],['不屈のプレイヤー',750],['コートの支配者',1000]]],
 ['交流','pairs','人とペア',[['はじめてのペア',1],['フレンドリースマッシャー',5],['ナイスパートナー',10],['ペアの輪',20],['交流の達人',30],['絆の達人',40],['みんなのパートナー',50]]],
 ['交流','opponents','人と対戦',[['はじめての対戦',1],['コートの挑戦者',5],['コートの好敵手',10],['ライバルハンター',20],['ライバルマスター',30],['コートの強者',40],['全力ライバルマスター',50]]],
 ['会場','venues','会場',[['体育館巡り',3],['体育館マスター',5]]],
 ['運営','duty','回',[['はじめての当番',1],['運営サポーター',3],['縁の下の力持ち',5],['運営の立役者',10],['頼れる当番担当',15],['運営の達人',20],['運営の柱',30],['全力☆スマッシュの支柱',40],['サークルの守護神',50]]],
 ['運営','shuttle','回',[['シャトルサポーター',1],['シャトルの守護者',5],['シャトルキーパー',10],['シャトルの達人',20],['シャトルスペシャリスト',30],['シャトルの番人',40],['シャトルマスター',50]]],
 ['運営','tournaments','回',[['大会サポーター',1],['大会運営スタッフ',3],['大会運営マスター',5],['大会運営の達人',10],['大会運営の柱',15],['大会を支える者',20]]],
 ['招致','visitors','人（延べ）',[['ウェルカムスマッシャー',1],['ビジターサポーター',3],['サークルの架け橋',5],['仲間づくりの達人',10],['仲間の輪',15],['全力アンバサダー',20]]],
 ['ガチャ','draws','回',[['はじめてのガチャ',1],['ガチャ愛好家',10],['ガチャの常連',50],['ガチャマスター',100],['ガチャの探求者',250],['ガチャレジェンド',500],['ガチャキング',1000]]],
 ['ガチャ','lr','枚',[['幸運の持ち主',1],['幸運の達人',3],['奇跡のコレクター',5]]],
 ['図鑑','srOwned','種',[['SRコレクター',1],['SR愛好家',5],['SRマスター',10],['SRレジェンド',20]]],
 ['図鑑','urOwned','種',[['URコレクター',1],['URマスター',3],['URレジェンド',5]]],
 ['図鑑','catalogOwned','種',[['コレクター',10],['カード収集家',20],['ベテランコレクター',30],['図鑑の達人',50],['図鑑の探求者',60],['コンプリート目前',72]]]
];
const metricLabel={practices:'練習参加',hours:'練習時間',matches:'完了試合',pairs:'有効会員',opponents:'有効会員',venues:'利用会場',duty:'当番',shuttle:'シャトル担当',tournaments:'大会当番',visitors:'ビジター招致',draws:'累積抽選',lr:'LR獲得',srOwned:'SR図鑑',urOwned:'UR図鑑',catalogOwned:'N/R図鑑',entryEvents:'大会参加',entryPartners:'大会パートナー',entryDisciplines:'大会種目'};
// All 27 proposed names and dynamic catalog milestones approved in #1121.
export function mySmashTitles(metrics,entryTitlesEnabled=false){
 const title=(category,metric,name,threshold,condition,id=metric+'-'+threshold,available=true)=>{
  const progress=available?(metrics[metric]??null):null;if(progress!==null&&!valid(progress))fail('unavailable');
  return {id,category,name,metric,threshold,condition,progress,earned:progress===null?null:progress>=threshold};
 };
 const knownTotal=valid(metrics.catalogTotal)&&metrics.catalogTotal>0;
 const out=(entryTitlesEnabled?[...groups,...entryTitleGroups]:groups).flatMap(([category,metric,unit,items])=>items.map(([name,threshold])=>title(category,metric,name,threshold,metric==='lr'&&threshold===1?'LRカードを初獲得':(metricLabel[metric]??(metric==='entryBoth'?'シングルス・ダブルス':metric==='entrySingles'?'シングルス参加':metric==='entryDoubles'?'ダブルス参加':metric.startsWith('entryRank')?metric.slice(9)+'出場':metric.startsWith('entryType')?metric.slice(9)+'出場':metric))+' '+threshold+unit,undefined,metric!=='catalogOwned'||knownTotal&&threshold<=metrics.catalogTotal)));
 // The old half/full names are percentage milestones, not permanent 18/36
 // awards. In NR80 they are 40/80; other fixed thresholds remain unchanged.
 for(const [id,metric,name,total,label] of [['catalog-half','catalogOwned','ハーフコンプリート',knownTotal?Math.ceil(metrics.catalogTotal/2):null,'N/R図鑑の半数'],['catalog-full','catalogOwned','コンプリートマスター',knownTotal?metrics.catalogTotal:null,'N/R図鑑の全種'],['catalog-N-full','catalogNOwned','Nコンプリート',metrics.catalogNTotal,'N図鑑の全種'],['catalog-R-full','catalogROwned','Rコンプリート',metrics.catalogRTotal,'R図鑑の全種']]){
  const ready=valid(total)&&total>0;out.push(title('図鑑',metric,name,ready?total:1,label+(ready?' '+total+'種':''),id,ready));
 }
 return out;
}
// Retain the legacy subset count for existing diagnostics; the expanded
// achievement projection uses all valid N/R ownership. No reward mutation.
const drawFields="COUNT(*) AS draws,COALESCE(SUM(CASE WHEN c.rarity='LR' THEN 1 ELSE 0 END),0) AS lr";
const inventoryFields="COUNT(*) FILTER (WHERE c.rarity IN ('N','R')) AS catalogOwned,COUNT(*) FILTER (WHERE c.rarity='SR') AS srOwned,COUNT(*) FILTER (WHERE c.rarity='UR') AS urOwned,COALESCE(SUM(c.rarity='N'),0) AS catalogNOwned,COALESCE(SUM(c.rarity='R'),0) AS catalogROwned,COALESCE(SUM(CASE WHEN c.rarity='N' AND c.card_id BETWEEN 'N-01' AND 'N-24' OR c.rarity='R' AND c.card_id BETWEEN 'R-01' AND 'R-12' THEN 1 ELSE 0 END),0) AS catalog";
const drawFrom=" FROM app_smash_ticket_journal j LEFT JOIN app_smash_cards c ON c.card_id=j.source_id WHERE j.kind='draw' AND j.delta=-1";
const inventoryFrom=" FROM app_smash_inventory i JOIN app_smash_cards c USING(card_id) WHERE i.quantity>0 AND c.rarity IN ('N','R','SR','UR')";
function checkedGame(game){
 const nr=nrExpected(game.nrVersion);
 if(!nr||!valid(game.draws)||!valid(game.lr)||game.lr>game.draws||!valid(game.catalog)||game.catalog>36||!valid(game.catalogOwned)||game.catalogOwned<game.catalog||game.catalogOwned>nr.N+nr.R||!valid(game.srOwned)||!valid(game.urOwned)||!valid(game.catalogNOwned)||!valid(game.catalogROwned)||game.catalogNOwned>nr.N||game.catalogROwned>nr.R||game.catalogNOwned+game.catalogROwned!==game.catalogOwned||game.nrVersion===1&&game.catalogOwned!==game.catalog)fail('unavailable');
 return {...game,catalogTotal:nr.N+nr.R,catalogNTotal:nr.N,catalogRTotal:nr.R};
}
export async function readMySmashGameMetrics(db,id){
 const rs=await db.batch([q(db,'SELECT '+drawFields+drawFrom+' AND j.member_id=?',id),q(db,'SELECT '+inventoryFields+','+nrCatalogVersionSql+' AS nrVersion'+inventoryFrom+' AND i.member_id=?',id)]);
 if(rs.length!==2||rs.some(x=>x?.success!==true||x.results?.length!==1))fail('unavailable');
 return checkedGame({...rs[0].results[0],...rs[1].results[0]});
}
// Only internal per-member counters are returned to the authenticated title
// projection. No identities or other members' card inventory reach the client.
export async function readMySmashGameRows(db,id){
 const fields=['draws','lr','catalogOwned','srOwned','urOwned','catalogNOwned','catalogROwned','catalog'];
 const active=" IN (SELECT member_id FROM members WHERE active=1)";
 const sql="WITH d AS (SELECT j.member_id,"+drawFields+drawFrom+" AND j.member_id"+active+" GROUP BY j.member_id), i AS (SELECT i.member_id,"+inventoryFields+inventoryFrom+" AND i.member_id"+active+" GROUP BY i.member_id) SELECT m.member_id,"+fields.map(k=>"COALESCE("+(k==='draws'||k==='lr'?'d':'i')+"."+k+",0) AS "+k).join(',')+","+nrCatalogVersionSql+" AS nrVersion FROM members m LEFT JOIN d USING(member_id) LEFT JOIN i USING(member_id) WHERE m.active=1 ORDER BY m.member_id LIMIT 1001";
 const rs=await db.batch([q(db,sql)]),rows=rs[0]?.results;
 if(rs.length!==1||rs[0]?.success!==true||!Array.isArray(rows)||rows.length>1000||new Set(rows.map(x=>x.member_id)).size!==rows.length||rows.some(x=>typeof x.member_id!=='string')||!rows.some(x=>x.member_id===id))fail('unavailable');
 return rows.map(x=>checkedGame(x));
}
function matchProjection(rows,id){
 const own=rows?.find(x=>x.member_id===id)??{},earned={};
 if(rows)for(const [,metric,,items] of groups)if(Object.hasOwn(own,metric))for(const [,threshold] of items)earned[metric+'-'+threshold]=rows.filter(x=>x[metric]>=threshold).length;
 return {own,earned};
}
export async function readMySmashTitles({db:raw,session:s,body:b,now,mySmashStoreEnabled=false,entryTitlesEnabled=false,auditHmacKey}){
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length&&!(Object.keys(b).length===1&&typeof b.matchTitleCursor==='string'&&b.matchTitleCursor.length<=16000))fail('invalid_input');
 await assertMySmashAccess(raw,s);const db=scopedMySmashDb(raw,s),id=s.memberBinding;
 const matchArgs={db,memberId:id,verifiedLineSubject:s.sub,now,auditHmacKey,sessionTag:s.sh??''};
 if(Object.hasOwn(b,'matchTitleCursor')){
  const p=await readMatchTitlePage({...matchArgs,cursor:b.matchTitleCursor}),m=matchProjection(p.rows,id);
  await assertMySmashAccess(raw,s);
  return {ok:true,data:{matchTitlesComplete:p.rows!==null,matchTitleCursor:p.cursor,...(p.rows?{matchTitles:mySmashTitles(m.own).filter(t=>Object.hasOwn(m.earned,t.id)).map(t=>({id:t.id,progress:t.progress,earned:t.earned,earnedMembers:m.earned[t.id]}))}:{})}};
 }
 const activityRows=await readActivityTitleRows({db,verifiedLineSubject:s.sub,now}),activity=activityRows.find(x=>x.member_id===id);
 if(!activity)fail('forbidden');
 const activityEarned={};for(const [,metric,,items] of groups)if(Object.hasOwn(activity,metric))for(const [,threshold] of items)activityEarned[metric+'-'+threshold]=activityRows.filter(x=>x[metric]>=threshold).length;
 let game={draws:null,lr:null,catalog:null},gameEarned={};
 if(mySmashStoreEnabled){
  const rows=await readMySmashGameRows(db,id);game=rows.find(x=>x.member_id===id);
  for(const title of mySmashTitles(game))if(Object.hasOwn(game,title.metric)&&title.progress!==null)gameEarned[title.id]=rows.filter(x=>x[title.metric]>=title.threshold).length;
 }
 const matchPage=await readMatchTitlePage(matchArgs),{own:match,earned:matchEarned}=matchProjection(matchPage.rows,id);
 const entry=entryTitlesEnabled?await readEntryTitleSummary(db,id,now):{metrics:{},earnedMembers:{}};
 await assertMySmashAccess(raw,s);
 return {ok:true,data:{...(entryTitlesEnabled?{entryTitlesAvailable:true}:{}),titles:mySmashTitles({...activity,...game,...match,...entry.metrics},entryTitlesEnabled).map(t=>({...t,...(Object.hasOwn(entry.earnedMembers,t.id)?{earnedMembers:entry.earnedMembers[t.id]}:Object.hasOwn(activityEarned,t.id)?{earnedMembers:activityEarned[t.id]}:Object.hasOwn(gameEarned,t.id)?{earnedMembers:gameEarned[t.id]}:Object.hasOwn(matchEarned,t.id)?{earnedMembers:matchEarned[t.id]}:{})})),gameAvailable:mySmashStoreEnabled,matchTitlesComplete:matchPage.rows!==null,matchTitleCursor:matchPage.cursor,matchTitlesLimited:matchPage.limited}};
}
