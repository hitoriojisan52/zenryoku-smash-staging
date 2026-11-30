// Browser-only XLSX submission preparation. No external upload, AI or paid API.
// Bounded ZIP32/OOXML subset: existing blank cells only, original styles and
// unrelated ZIP entries retained. Unsupported templates fail closed.
const utf8=new TextDecoder('utf-8',{fatal:true}),enc=new TextEncoder();
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main',REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const fail=m=>{throw Error(m)};
const MAX=32*1024*1024;
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0});
function crc(bytes){let n=0xffffffff;for(const v of bytes)n=(n>>>8)^crcTable[(n^v)&255];return (n^0xffffffff)>>>0}
function view(b){return new DataView(b.buffer,b.byteOffset,b.byteLength)}
function join(parts){const n=parts.reduce((s,b)=>s+b.length,0);if(n>MAX)fail('出力サイズが上限を超えます。');const b=new Uint8Array(n);let p=0;for(const a of parts){b.set(a,p);p+=a.length}return b}
function zipRead(input){
 const bytes=new Uint8Array(input),d=view(bytes),u16=p=>d.getUint16(p,true),u32=p=>d.getUint32(p,true);
 if(bytes.length>=8&&bytes[0]===0xd0&&bytes[1]===0xcf)fail('旧形式（.xls）はExcelで.xlsxに保存し直してください。');
 if(bytes.length<22||bytes.length>8*1024*1024)fail('申込書のサイズまたは形式が未対応です。');
 let end=bytes.length-22;for(;end>=Math.max(0,bytes.length-65557);end--)if(u32(end)===0x06054b50&&end+22+u16(end+20)===bytes.length)break;
 if(end<Math.max(0,bytes.length-65557)||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))fail('ZIP形式を確認できません。');
 const count=u16(end+10),start=u32(end+16);if(count<1||count>500||start+u32(end+12)!==end)fail('ZIP構成が未対応です。');
 let p=start,total=0;const entries=new Map(),ranges=[];
 for(let i=0;i<count;i++){
  if(p+46>end||u32(p)!==0x02014b50)fail('ZIP構成が不正です。');
  const flags=u16(p+8),method=u16(p+10),size=u32(p+24),compressed=u32(p+20),nl=u16(p+28),extra=u16(p+30),comment=u16(p+32),offset=u32(p+42),next=p+46+nl+extra+comment;
  if(next>end||flags&~0x80e||![0,8].includes(method)||u16(p+34)||size>MAX||compressed>MAX||(total+=size)>MAX)fail('暗号化・ZIP64・大容量の申込書には対応していません。');
  const name=utf8.decode(bytes.slice(p+46,p+46+nl));
  if(!name||name.startsWith('/')||name.includes('\\')||name.split('/').some(x=>x==='..'||x==='.')||entries.has(name)||/vbaProject|(?:externalLinks|embeddings|activeX|customUI)\/|connections\.xml|_xmlsignatures/i.test(name))fail('外部接続・マクロ等を含む申込書は使用できません。');
  if(offset+30>start||u32(offset)!==0x04034b50||u16(offset+6)!==flags||u16(offset+8)!==method)fail('ZIPの入力情報を確認できません。');
  const localName=u16(offset+26),dataStart=offset+30+localName+u16(offset+28),dataEnd=dataStart+compressed;
  if(dataEnd>start||utf8.decode(bytes.slice(offset+30,offset+30+localName))!==name)fail('ZIPの入力位置が不正です。');
  const local=bytes.slice(offset,dataStart),central=bytes.slice(p,next);
  entries.set(name,{name,local,central,method,flags,size,compressed,checksum:u32(p+16),data:bytes.slice(dataStart,dataEnd)});ranges.push([offset,dataEnd]);p=next;
 }
 ranges.sort((a,b)=>a[0]-b[0]);if(p!==end||ranges.some((r,i)=>i&&r[0]<ranges[i-1][1]))fail('ZIP構成に重複があります。');
 return {entries,comment:bytes.slice(end+22)};
}
async function unpack(e){
 if(!e)fail('Excel内部の必要情報が見つかりません。');let data=e.data;
 if(e.method===8){const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),parts=[];let n=0;try{for(;;){const r=await reader.read();if(r.done)break;n+=r.value.length;if(n>e.size||n>MAX){await reader.cancel();fail('展開サイズが不正です。')}parts.push(r.value)}}finally{reader.releaseLock()}data=join(parts)}
 if(data.length!==e.size||crc(data)!==e.checksum)fail('申込書の内容が破損しています。');return data;
}
function zipWrite(zip,changes){const local=[],central=[];let offset=0;
 for(const e of zip.entries.values()){
  const modified=changes.get(e.name),data=modified??e.data,method=modified?0:e.method,flags=e.flags&~(modified?14:8),checksum=modified?crc(data):e.checksum,size=modified?data.length:e.size;
  const l=e.local.slice(),c=e.central.slice(),lv=view(l),cv=view(c);
  lv.setUint16(6,flags,true);lv.setUint16(8,method,true);lv.setUint32(14,checksum,true);lv.setUint32(18,data.length,true);lv.setUint32(22,size,true);
  cv.setUint16(8,flags,true);cv.setUint16(10,method,true);cv.setUint32(16,checksum,true);cv.setUint32(20,data.length,true);cv.setUint32(24,size,true);cv.setUint32(42,offset,true);
  local.push(l,data);central.push(c);offset+=l.length+data.length;
 }
 const directory=join(central),end=new Uint8Array(22),d=view(end);d.setUint32(0,0x06054b50,true);d.setUint16(8,central.length,true);d.setUint16(10,central.length,true);d.setUint32(12,directory.length,true);d.setUint32(16,offset,true);d.setUint16(20,zip.comment.length,true);return join([...local,directory,end,zip.comment]);
}
const nodes=(d,tag)=>[...d.getElementsByTagNameNS(NS,tag)],kids=(d,tag)=>[...d.children].filter(x=>x.namespaceURI===NS&&x.localName===tag);
async function xml(zip,name){const s=utf8.decode(await unpack(zip.entries.get(name)));if(/<!DOCTYPE|<!ENTITY/i.test(s))fail('未対応のXML形式です。');const d=new DOMParser().parseFromString(s,'application/xml');if(d.getElementsByTagName('parsererror').length)fail('Excel内部のXMLが不正です。');return d}
function address(s){const m=/^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(s??'');if(!m)return null;let col=0;for(const x of m[1])col=col*26+x.charCodeAt(0)-64;const row=Number(m[2]);return col<=16384&&row<=1048576?{col,row,letters:m[1]}:null}
function letters(col){let s='';while(col>0){col--;s=String.fromCharCode(65+col%26)+s;col=Math.floor(col/26)}return s;}
function mergedInterior(ref,merges){const a=address(ref);return merges.some(([x,y])=>a.col>=x.col&&a.col<=y.col&&a.row>=x.row&&a.row<=y.row&&(a.col!==x.col||a.row!==x.row))}
const stringText=n=>nodes(n,'t').filter(t=>t.parentElement?.localName!=='rPh').map(t=>t.textContent).join('');
function cellValue(c,strings){if(kids(c,'f').length)return {kind:'formula',text:'数式'};const v=kids(c,'v')[0]?.textContent??'',type=c.getAttribute('t');let text=type==='s'&&v!==''?strings[Number(v)]??'（文字参照不明）':type==='inlineStr'?stringText(c):v;return {kind:text===''?'blank':'fixed',text};}
export async function openTemplate(input){
 const zip=zipRead(input),book=await xml(zip,'xl/workbook.xml'),rels=await xml(zip,'xl/_rels/workbook.xml.rels');
 const relMap=new Map([...rels.documentElement.children].filter(r=>r.localName==='Relationship'&&r.getAttribute('Type')?.endsWith('/worksheet')&&r.getAttribute('TargetMode')!=='External').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
 const shared=zip.entries.has('xl/sharedStrings.xml')?nodes(await xml(zip,'xl/sharedStrings.xml'),'si').map(stringText):[];
 const sheets=new Map();for(const s of nodes(book,'sheet')){
  const name=s.getAttribute('name'),target=relMap.get(s.getAttributeNS(REL,'id')),path=target?.startsWith('/')?target.slice(1):'xl/'+target;
  if(!name||sheets.has(name)||!/^xl\/worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(path)||!zip.entries.has(path))fail('ワークシート構成が未対応です。');
  const doc=await xml(zip,path),cells=new Map(),merges=nodes(doc,'mergeCell').map(x=>x.getAttribute('ref').split(':').map(address));
  if(merges.some(x=>x.length!==2||!x[0]||!x[1]))fail('結合セルの形式を確認できません。');
  for(const c of nodes(doc,'c')){const ref=c.getAttribute('r');if(!address(ref)||cells.has(ref))fail('セル位置を確認できません。');cells.set(ref,{node:c,...cellValue(c,shared)});}
  sheets.set(name,{name,path,doc,cells,merges,protected:nodes(doc,'sheetProtection').length>0,hidden:s.getAttribute('state')==='hidden'||s.getAttribute('state')==='veryHidden'});
 }
 if(!sheets.size)fail('入力可能なシートがありません。');
 return {zip,sheets};
}
export function templateSummary(template){return [...template.sheets.values()].map(s=>({name:s.name,hidden:s.hidden,protected:s.protected,cells:[...s.cells].filter(([,c])=>c.kind!=='blank').slice(0,120).map(([ref,c])=>({ref,text:c.text.slice(0,120)})),blankCount:[...s.cells].filter(([ref,c])=>c.kind==='blank'&&!mergedInterior(ref,s.merges)).length}));}
// Mappings repeat an explicitly selected source for each approved application
// of a category. Each player name must be present, never silently omitted.
const missing=x=>x===null||x===undefined||x==='';
const tkaId='entry-tka-role',roles=['T','K','A'];
const hasRoles=a=>a.players.length===3&&roles.every(role=>a.players.filter(p=>p.fields?.[tkaId]===role).length===1);
const rolePlayer=(a,role)=>hasRoles(a)?a.players.find(p=>p.fields[tkaId]===role):null;
const playerFor=(a,scope,slot)=>scope==='role'||scope==='role-field'?rolePlayer(a,slot):a.players[Number(slot)-1];
const roleLabel=text=>{const s=String(text).normalize('NFKC').replace(/\s+/g,'').toUpperCase();return /^(T|K|A)$/.test(s)?s:({'T(TOP)':'T','K(KEEP)':'K','A(ANCHOR)':'A'}[s]??null)};
const printedRoles=sheet=>{const rows=new Map();for(const [ref,cell] of sheet.cells){const role=cell.kind==='fixed'?roleLabel(cell.text):null;if(role){const a=address(ref);if(!rows.has(a.row))rows.set(a.row,[]);rows.get(a.row).push({role,col:a.col});}}return rows;};
// A printed role must be uniquely identified on the same row, to the left
// of the destination. No guessing from row order or writing over fixed text.
const roleAt=(rows,ref)=>{const a=address(ref);if(!a)return null;const matches=rows.get(a.row)??[];return matches.length===1&&matches[0].col<a.col?matches[0]:null;};
// A complete printed T/K/A column is a fixed-role layout, even when
// other blank cells could hold explicit slot-role answers. A lone rank A
// or other isolated role-like label does not identify such a layout.
const fixedRoleColumns=rows=>{const byColumn=new Map();for(const markers of rows.values())for(const {role,col} of markers){if(!byColumn.has(col))byColumn.set(col,new Set());byColumn.get(col).add(role);}return new Set([...byColumn].filter(([,rs])=>rs.size===3).map(([col])=>col));};
const roleSource=scope=>scope==='role'||scope==='role-field';
const valueFor=(a,key)=>{const [scope,slot,field]=key.split('|');if(scope==='entry')return {rank:a.rank,category:a.category,eventDate:a.eventDate,venue:a.venue}[slot];if(scope==='team')return a.teamFields[slot];const p=playerFor(a,scope,slot);if(!p)return null;if(scope==='field'||scope==='role-field')return p.fields[field];if(scope==='player'||scope==='role'){const v=p[field];if(field==='gender')return {male:'男',female:'女'}[v]??null;if(field==='associationStatus')return {registered:'登録済',not_registered:'未登録'}[v]??null;return v;}return null};
export function sourceOptions(snapshot,categoryId){const apps=snapshot.applications.filter(a=>a.categoryId===categoryId),first=apps[0];if(!first)return [];const out=[['entry|category','種目'],['entry|rank','出場ランク'],['entry|eventDate','開催日（種目・ランク別）'],['entry|venue','会場（種目・ランク別）']];for(const k of Object.keys(first.teamFields))out.push(['team|'+k,'チーム項目：'+(first.teamLabels?.[k]??k)]);for(const p of first.players){for(const [key,label] of Object.entries({name:'氏名',kana:'カナ',affiliation:'所属',gender:'性別',birthDate:'生年月日',age:'大会当日年齢',associationStatus:'協会登録'}))out.push(['player|'+p.slot+'|'+key,'選手'+p.slot+' '+label]);for(const k of Object.keys(p.fields))out.push(['field|'+p.slot+'|'+k,'選手'+p.slot+' '+(first.playerLabels?.[k]??k)]);}if(apps.every(hasRoles))for(const role of roles){const p=rolePlayer(first,role);for(const [key,label] of Object.entries({name:'氏名',kana:'カナ',affiliation:'所属',gender:'性別',birthDate:'生年月日',age:'大会当日年齢',associationStatus:'協会登録'}))out.push(['role|'+role+'|'+key,role+'選手 '+label+'（固定行）']);for(const k of Object.keys(p.fields).filter(k=>k!==tkaId))out.push(['role-field|'+role+'|'+k,role+'選手 '+(first.playerLabels?.[k]??k)+'（固定行）']);}return out;}
export function planExport(template,snapshot,mappings){
 const writes=[],errors=[],used=new Set(),coverage=new Set(),tkaCoverage=new Set(),roleSheets=new Map(),fixedColumns=new Map(),modes=new Map();
 if(!snapshot.applications.length)errors.push('承認済みの申請がありません。');
 if(!Array.isArray(mappings)||mappings.length>300)fail('入力位置の設定数が上限を超えています。');
 for(const m of mappings){const scope=String(m.source).split('|')[0];if(!['player','field','role','role-field'].includes(scope))continue;const mode=roleSource(scope)?'role':'slot';if(modes.has(m.categoryId)&&modes.get(m.categoryId)!==mode){errors.push('同じ種目の選手番号指定とTKA固定行指定を混在させないでください。');}modes.set(m.categoryId,mode);}
 for(const m of mappings){
  if(m.source==='entry|fee'){errors.push('旧参加費の入力位置設定は廃止されました。協会申込書に必要な場合は手入力してください。');continue;}
  const s=template.sheets.get(m.sheet),start=address(m.cell);
  if(m.source==='manual'){
   const target=s?.cells.get(m.cell),key=m.sheet+'!'+m.cell;
   if(!s||s.hidden||s.protected||!start||!target||target.kind!=='blank'||mergedInterior(m.cell,s.merges)||used.has(key)||typeof m.value!=='string'||!m.value.trim()||m.value.length>200||/[\u0000-\u001f]/.test(m.value)){errors.push(key+'：手入力の値または入力先を確認してください。');continue}
   used.add(key);writes.push({sheet:s.name,ref:m.cell,value:m.value});continue;
  }
  const apps=snapshot.applications.filter(a=>a.categoryId===m.categoryId);
  if(!s||s.hidden||s.protected||!start||!apps.length||!sourceOptions(snapshot,m.categoryId).some(([k])=>k===m.source)||!Number.isSafeInteger(m.step)||m.step<1||m.step>200||!Number.isSafeInteger(m.capacity)||m.capacity<1||m.capacity>1000){errors.push('入力先・種目・行間隔・枠数を確認してください。');continue}
  if(apps.length>m.capacity){errors.push(apps[0].category+'：申込枠が不足しています（'+apps.length+'組／'+m.capacity+'枠）。');continue}
  apps.forEach((a,i)=>{
   const ref=start.letters+(start.row+i*m.step),target=s.cells.get(ref),key=s.name+'!'+ref,val=valueFor(a,m.source),[scope,slot,field]=m.source.split('|');
   if(!address(ref)||!target||target.kind!=='blank'||mergedInterior(ref,s.merges)){errors.push(key+'：空の入力セルではありません（固定文言・数式・結合セルは保護）。');return}
   if(roleSource(scope)||hasRoles(a)&&['player','field'].includes(scope)){
    if(!roleSheets.has(s)){const markers=printedRoles(s);roleSheets.set(s,markers);fixedColumns.set(s,fixedRoleColumns(markers));}
    const markers=roleSheets.get(s);
    if(roleSource(scope)){if(roleAt(markers,ref)?.role!==slot){errors.push(key+'：印刷済みTKAと選手の役割が一致しません。');return}}
    else{const pos=address(ref);if((markers.get(pos.row)??[]).some(x=>x.col<pos.col&&fixedColumns.get(s).has(x.col))){errors.push(key+'：印刷済みTKA固定行は選手番号ではなく役割を指定してください。');return}}
   }
   if(used.has(key)){errors.push(key+'：入力先が重複しています。');return}used.add(key);
   if(missing(val)){if(m.required||['player','role'].includes(scope)&&field==='name')errors.push(key+'：必要な情報がありません。');return}
   if(typeof val!=='string'&&typeof val!=='number'||typeof val==='number'&&!Number.isFinite(val)||typeof val==='string'&&(val.length>32767||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(val))){errors.push(key+'：入力値を確認してください。');return}
   if(['player','role'].includes(scope)&&field==='name'){const actual=playerFor(a,scope,slot).slot;coverage.add(a.applicationId+'|'+actual);if(scope==='role')tkaCoverage.add(a.applicationId+'|'+actual);}
   if(scope==='field'&&field==='entry-tka-role'&&['T','K','A'].includes(val))tkaCoverage.add(a.applicationId+'|'+slot);
   writes.push({sheet:s.name,ref,value:val});
  });
 }
 for(const a of snapshot.applications)for(const p of a.players)if(!coverage.has(a.applicationId+'|'+p.slot))errors.push(a.category+'：'+(p.name??'氏名未設定')+' の氏名入力先がありません。');
 for(const a of snapshot.applications)for(const p of a.players)if(Object.hasOwn(p.fields??{},'entry-tka-role')&&!tkaCoverage.has(a.applicationId+'|'+p.slot))errors.push(a.category+'：選手'+p.slot+'のTKA入力先を確認してください。');
 if(writes.length>10000)fail('出力件数が上限を超えています。');return {writes,errors:[...new Set(errors)]};
}
export async function createSubmission(template,snapshot,mappings){
 const plan=planExport(template,snapshot,mappings);if(plan.errors.length)fail('入力先または不足項目を確認してください。');const changed=new Map();
 // Parse fresh worksheet copies: repeated exports never mutate the template.
 for(const w of plan.writes){const s=template.sheets.get(w.sheet);let target=changed.get(s.path);if(!target){const doc=await xml(template.zip,s.path);target={doc,cells:new Map(nodes(doc,'c').map(c=>[c.getAttribute('r'),c]))};changed.set(s.path,target)}const c=target.cells.get(w.ref),doc=target.doc;for(const k of ['v','is'])for(const child of kids(c,k))child.remove();
  if(typeof w.value==='number'){c.removeAttribute('t');const v=doc.createElementNS(NS,'v');v.textContent=String(w.value);c.append(v)}else{c.setAttribute('t','inlineStr');const is=doc.createElementNS(NS,'is'),t=doc.createElementNS(NS,'t');t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');t.textContent=w.value;is.append(t);c.append(is)}
 }
 return zipWrite(template.zip,new Map([...changed].map(([p,v])=>[p,enc.encode(new XMLSerializer().serializeToString(v.doc))])));
}

// Template identity is a format guard, not a security credential. The full
// ordered ZIP directory signature must match; every destination is revalidated.
export function templateIdentity(template){return JSON.stringify([...template.zip.entries.values()].map(e=>[e.name,e.size,e.checksum]));}
function mappingKey(template){return 'zs-entry-template-v1-'+crc(enc.encode(templateIdentity(template))).toString(16);}
function sourceLabel(snapshot,id,key){return sourceOptions(snapshot,id).find(([k])=>k===key)?.[1];}
export function reusableMappings(template,snapshot,mappings){
 const plan=planExport(template,snapshot,mappings);if(plan.errors.length)fail('確認済みの入力設定だけ保存できます。');
 return {version:1,identity:templateIdentity(template),mappings:mappings.map(m=>{if(m.source==='manual')return {sheet:m.sheet,cell:m.cell,source:'manual'};const a=snapshot.applications.find(a=>a.categoryId===m.categoryId);return {sheet:m.sheet,cell:m.cell,category:a.category,sourceLabel:sourceLabel(snapshot,m.categoryId,m.source),step:m.step,capacity:m.capacity,required:m.required===true};})};
}
export function restoreMappings(template,snapshot,saved){
 if(saved?.version!==1||saved.identity!==templateIdentity(template)||!Array.isArray(saved.mappings)||saved.mappings.length>300)fail('保存した設定と原本が一致しません。入力位置を確認してください。');
 return saved.mappings.map(m=>{
   if(m.sourceLabel==='参加費')fail('保存した旧参加費の入力位置は廃止されました。入力先を再設定してください。');
  const s=template.sheets.get(m.sheet),cell=s?.cells.get(m.cell);if(!s||s.hidden||s.protected||!address(m.cell)||cell?.kind!=='blank'||mergedInterior(m.cell,s.merges))fail('保存した入力位置を確認してください。');
  if(m.source==='manual')return {sheet:m.sheet,cell:m.cell,source:'manual',value:''};
  const matches=[...new Set(snapshot.applications.filter(a=>a.category===m.category).map(a=>a.categoryId))];if(matches.length!==1)fail('保存した種目を一意に照合できません。');
  const id=matches[0],sources=sourceOptions(snapshot,id).filter(([,label])=>label===m.sourceLabel);if(sources.length!==1||!Number.isSafeInteger(m.step)||m.step<1||m.step>200||!Number.isSafeInteger(m.capacity)||m.capacity<1||m.capacity>1000||typeof m.required!=='boolean')fail('保存した入力項目を照合できません。');
  return {sheet:m.sheet,cell:m.cell,categoryId:id,source:sources[0][0],step:m.step,capacity:m.capacity,required:m.required};
 });
}
// Only literal name headings are considered. When a heading spans adjacent
// columns, return each eligible first blank cell; never infer category/slot.
export function nameCellCandidates(template){
 const out=[];for(const s of template.sheets.values()){
  if(s.hidden||s.protected)continue;
  for(const [ref,c] of s.cells){if(c.kind!=='fixed'||!/(?:氏名|フルネーム|選手名)/.test(c.text.normalize('NFKC'))||c.text.length>60)continue;
   const a=address(ref),merged=s.merges.find(([x])=>x.col===a.col&&x.row===a.row),endCol=merged?.[1].col??a.col,endRow=merged?.[1].row??a.row,style=c.node.getAttribute('s');
   for(let col=a.col;col<=Math.min(endCol,a.col+6);col++){
    for(let row=endRow+1;row<=endRow+6;row++){
     const r=letters(col)+row,target=s.cells.get(r);if(!target)continue;
     if(target.kind==='blank'&&!mergedInterior(r,s.merges)&&target.node.getAttribute('s')!==style){out.push({sheet:s.name,header:ref,cell:r,label:c.text.slice(0,60)});break;}
    }
   }
   if(out.length>=60)return out.slice(0,60);
  }
 }return out;
}

// For a printed role-row form, only auto-propose when one unique name
// column has contiguous same-style blank T/K/A blocks in a single role column.
function fixedRoleNameMappings(sheet,needed,categoryId){
 const candidates=nameCellCandidates({sheets:new Map([[sheet.name,sheet]])}),rowRoles=printedRoles(sheet),results=[];
 for(const candidate of candidates){const a=address(candidate.cell),first=sheet.cells.get(candidate.cell),style=first?.node.getAttribute('s');if(!style)continue;
  const block=[];for(let i=0;i<3;i++){const ref=a.letters+(a.row+i),cell=sheet.cells.get(ref),marker=roleAt(rowRoles,ref);if(cell?.kind!=='blank'||cell.node.getAttribute('s')!==style||mergedInterior(ref,sheet.merges)||!marker)break;block.push(marker);}
  if(block.length!==3||new Set(block.map(m=>m.role)).size!==3||new Set(block.map(m=>m.col)).size!==1)continue;
  let capacity=0;for(;capacity<1000;capacity++){let valid=true;for(let i=0;i<3;i++){const ref=a.letters+(a.row+capacity*3+i),cell=sheet.cells.get(ref),marker=roleAt(rowRoles,ref);if(cell?.kind!=='blank'||cell.node.getAttribute('s')!==style||mergedInterior(ref,sheet.merges)||marker?.role!==block[i].role||marker.col!==block[i].col){valid=false;break;}}if(!valid)break;}
  if(capacity>=needed)results.push(block.map((m,i)=>({sheet:sheet.name,cell:a.letters+(a.row+i),categoryId,source:'role|'+m.role+'|name',step:3,capacity,required:true})));
 }
 return results.length===1?results[0]:null;
}
// Conservative layout proposal: exact sheet/category match, explicit slot labels,
// consecutive styled blank cells, unique headings and enough capacity. Unknown
// layouts remain manual; proposals populate editable settings, never generate a file automatically.
export function suggestEntryMappings(template,snapshot){
 const mappings=[],warnings=[];
 const normalize=v=>String(v??'').normalize('NFKC').replace(/\s+/g,'');
 const cats=[...new Map(snapshot.applications.map(a=>[a.categoryId,a.category]))];
 for(const [id,name] of cats){
  const apps=snapshot.applications.filter(a=>a.categoryId===id),slots=apps[0]?.players.length;
  const sheets=[...template.sheets.values()].filter(s=>!s.hidden&&!s.protected&&normalize(s.name)===normalize(name));
  if(sheets.length!==1||!slots||apps.some(a=>a.players.length!==slots)||apps.length>1000){warnings.push(name+'：種目・シートまたは選手枠を一意に照合できません。');continue;}
  const sheet=sheets[0],proposals=[];
  // Reuse the same strict blank-cell geometry for explicitly labelled fields.
  // An ambiguous/missing optional heading is never guessed; the review remains mandatory.
  function fieldProposal(names,source){
   const heads=[...sheet.cells].filter(([,c])=>c.kind==='fixed'&&names.includes(normalize(c.text)));
   if(heads.length!==1)return null;
   const [ref,h]=heads[0],a=address(ref);if(sheet.merges.some(([x,y])=>a.col>=x.col&&a.col<=y.col&&a.row>=x.row&&a.row<=y.row))return null;
   const first=a.letters+(a.row+1),cell=sheet.cells.get(first),style=cell?.node.getAttribute('s');
   if(!style||style===h.node.getAttribute('s'))return null;
   let capacity=0;for(let row=a.row+1;capacity<1000&&row<=1048576;row++){
    const r=a.letters+row,c=sheet.cells.get(r);if(c?.kind!=='blank'||c.node.getAttribute('s')!==style||mergedInterior(r,sheet.merges)||sheet.merges.some(([x,y])=>a.col>=x.col&&a.col<=y.col&&row>=x.row&&row<=y.row))break;capacity++;
   }
   if(capacity<apps.length)return null;
   return {sheet:sheet.name,cell:first,categoryId:id,source,step:1,capacity,required:true};
  }
  for(let slot=1;slot<=slots;slot++){
   const names=slots===1?['氏名','選手名','選手1氏名','選手1名']:['選手'+slot+'氏名','選手'+slot+'名','氏名'+slot];
   const p=fieldProposal(names,'player|'+slot+'|name');if(!p)break;proposals.push(p);
  }
  if(proposals.length!==slots){
   const fixed=apps.every(hasRoles)?fixedRoleNameMappings(sheet,apps.length,id):null;
   if(fixed){mappings.push(...fixed);warnings.push(name+'：印刷済みTKA固定行から氏名候補を設定しました。その他の必須欄も原本で確認してください。');continue;}
   warnings.push(name+'：氏名の入力枠を一意に特定できません。手動で設定してください。');continue;
  }
  for(let slot=1;slot<=slots;slot++)for(const [field,labels] of Object.entries({kana:['カナ','フリガナ'],affiliation:['所属'],gender:['性別'],birthDate:['生年月日'],age:['大会当日年齢'],associationStatus:['協会登録']})){
   const names=labels.flatMap(label=>slots===1?[label,'選手1'+label]:['選手'+slot+label,label+slot]);
   const proposal=fieldProposal(names,'player|'+slot+'|'+field);if(proposal)proposals.push(proposal);
  }
  for(let slot=1;slot<=slots;slot++)if(apps.every(a=>Object.hasOwn(a.players[slot-1]?.fields??{},'entry-tka-role'))){const proposal=fieldProposal(['選手'+slot+'TKA','TKA'+slot,'選手'+slot+'出場順'],'field|'+slot+'|entry-tka-role');if(proposal)proposals.push(proposal);else warnings.push(name+'：選手'+slot+'のTKA入力位置を確認してください。');}
  const rank=fieldProposal(['出場ランク'],'entry|rank');if(rank)proposals.push(rank);
  mappings.push(...proposals);
 }
 // Avoid candidate overlap even across categories; still require normal preview.
 const used=new Set();for(const m of mappings){const a=address(m.cell);for(let i=0;i<m.capacity;i++){const key=m.sheet+'!'+a.letters+(a.row+i*m.step);if(used.has(key))return {mappings:[],warnings:[...warnings,'入力枠が重複するため自動候補を作成しません。']};used.add(key);}}
 return {mappings,warnings};
}

// The explicit reusable settings contain layout only; no player, manual or
// submission values are retained. Browser storage is not a server backup.
// Application values and preview stay in the current page only. No PII
// in localStorage, no implicit export/upload, no arbitrary template download.
export function openEntryExport({parent,tournament,call,save=null,canWrite=()=>true}){
 const E=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 const B=(label,fn)=>{const b=E('button',label);b.type='button';b.className=label.includes('削除')?'btn-danger':/保存|提出済み|訂正/.test(label)?'btn-green':/ダウンロード|確認|読み込|更新|追加/.test(label)?'btn-blue':'btn-outline';b.onclick=fn;return b};const A=(...buttons)=>{const n=E('div');n.className='entry-actions';n.append(...buttons);return n};
 const I=(type,value)=>{const n=E('input');n.type=type;if(value!==undefined)n.value=value;return n};
 const L=(label,n)=>{const l=E('label',label);l.append(n);return l};
 const S=(choices)=>{const s=E('select');for(const [value,label] of choices){const o=E('option',label);o.value=value;s.append(o)}return s};
 const root=E('section');root.className='form';const title=E('h2','Excel申込書作成'),status=E('p'),year=I('number',Number(tournament.eventDate.slice(0,4))),file=I('file'),mapping=E('div'),preview=E('div');file.accept='.xlsx,.xls';year.min='1900';year.max='9999';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 let snapshot=null,template=null,rows=[],closed=false,loadEpoch=0,approvedPlan=null,exporting=false,originalBytes=null,originalRef=null,selectedOriginal=null,loadingOriginals=false;
 function say(text,error=false){status.className='stage-system-message stage-system-message--'+(error?'error':text.includes('読み込んでいます')?'processing':/保存しました|作成しました|読み込みました|訂正しました/.test(text)?'success':'neutral');status.textContent=text;status.dataset.skyTransient=status.classList.contains('stage-system-message--success')?'true':'false';}
 const ask=(title,message,action='実行する')=>window.SMD1UIConfirm?.ask({owner:root,inlineOwner:true,title,message,action})??Promise.resolve(false);
 function resetPreview(){approvedPlan=null;preview.replaceChildren();download.disabled=true;saveMapping.disabled=true;if(save){sharedSave.disabled=true;archiveSave.disabled=true;}}
 const close=B('✕ 閉じる',()=>{closed=true;loadEpoch++;root.remove();});
 const refresh=B('承認済み情報・原本を読み込む',async()=>{
  const epoch=++loadEpoch;refresh.disabled=true;sharedLoad.disabled=true;resetPreview();mapping.replaceChildren();rows=[];addMapping.disabled=addManual.disabled=review.disabled=restoreMapping.disabled=true;snapshot=template=originalBytes=originalRef=null;if(save)originalSave.disabled=true;
  try{if(!file.files?.[0]&&!selectedOriginal&&save){say('保存済み原本を読み込んでいます…');const r=await call('document-read',{mode:'original-list',tournamentId:tournament.tournamentId});if(closed||epoch!==loadEpoch||!root.isConnected)return;const c=r.originals?.[0];if(c){const x=await call('document-read',{mode:'original',tournamentId:tournament.tournamentId,version:c.version});const bytes=Uint8Array.from(atob(x.fileBase64),v=>v.charCodeAt(0));if(bytes.length!==x.sizeBytes||x.contentHash!==c.contentHash||await sha(bytes)!==c.contentHash)throw Error('保存済み原本を照合できませんでした。');if(closed||epoch!==loadEpoch||!root.isConnected)return;selectedOriginal={bytes,version:c.version,contentHash:c.contentHash};originalState.textContent='保存原本 第'+c.version+'版を選択中';}}if(!file.files?.[0]&&!selectedOriginal){advanced.open=true;throw Error('協会のExcel申込書を選択してください。');}const y=Number(year.value);if(!Number.isSafeInteger(y)||y<1900||y>9999)throw Error('協会登録年度を確認してください。');say('申込書を読み込んでいます…');const picked=selectedOriginal,bytes=picked?picked.bytes:new Uint8Array(await file.files[0].arrayBuffer()),t=await openTemplate(bytes),s=await call('export',{tournamentId:tournament.tournamentId,associationYear:y});if(closed||!root.isConnected||epoch!==loadEpoch)return;
   template=t;snapshot=s;originalBytes=bytes;originalRef=picked?{version:picked.version,contentHash:picked.contentHash}:null;if(save)originalSave.disabled=!!originalRef;const d=E('details'),sum=E('summary','原本のシート・セル位置を確認');d.append(sum);for(const sh of templateSummary(t)){d.append(E('h3',sh.name+(sh.hidden?'（非表示）':sh.protected?'（保護）':'')),E('p','空欄の候補：'+sh.blankCount+'セル'));for(const c of sh.cells)d.append(E('p',c.ref+'：'+c.text));}mapping.append(d);
   let restored=null,warning='';
   if(save){try{const x=await call('document-read',{mode:'layout',templateHash:await sha(enc.encode(templateIdentity(t)))});if(closed||epoch!==loadEpoch||!root.isConnected)return;if(x.settings)restored=restoreMappings(t,s,x.settings);}catch{warning='共有設定を照合できません。手動で確認してください。';}}
   if(!restored&&!warning){try{const raw=localStorage.getItem(mappingKey(t));if(raw){if(raw.length>64000)throw Error();restored=restoreMappings(t,s,JSON.parse(raw));}}catch{ /* local storage may be unavailable; do not require it */ }}
   if(closed||epoch!==loadEpoch||!root.isConnected)return;
   const suggested=restored?null:suggestEntryMappings(t,s);const chosen=restored??suggested.mappings;
   for(const m of chosen)addRow(m.source==='manual',m);
   const candidates=nameCellCandidates(t);if(candidates.length){const detail=E('details');detail.append(E('summary','氏名入力先の候補（確認が必要）'));for(const c of candidates)detail.append(E('p',c.sheet+' '+c.header+'（'+c.label+'） → '+c.cell));mapping.append(detail);}
   if(suggested?.warnings.length)for(const w of suggested.warnings)mapping.append(E('p','⚠️ '+w));
   const check=planExport(t,s,rows.map(r=>r.read()));advanced.open=!!(warning||check.errors.length||suggested?.warnings.length);if(warning)mapping.append(E('p',warning));
   restoreMapping.disabled=false;if(save)sharedLoad.disabled=false;addMapping.disabled=addManual.disabled=review.disabled=false;
   say('承認済み '+s.applications.length+'組。'+(restored?'保存した入力設定を読み込みました。':chosen.length?'入力候補を設定しました。':'入力先を確認してください。')+' 出力前に内容・不足項目を確認してください。');if(s.warnings.length)mapping.append(E('p','⚠️ 退会済み・情報不足の選手がいます。申請内容を確認してください。'));
  }catch(e){if(!closed&&root.isConnected&&epoch===loadEpoch)say(e.code?'申請情報を取得できませんでした。':e.message||'原本を読み込めませんでした。',true)}finally{if(!closed&&root.isConnected&&epoch===loadEpoch)refresh.disabled=false;}
 });
 function addRow(manual,initial=null){if(!template||!snapshot)return;resetPreview();const box=E('fieldset'),sheet=S([...template.sheets.values()].filter(s=>!s.hidden&&!s.protected).map(s=>[s.name,s.name])),cell=I('text',''),cat=S([...new Map(snapshot.applications.map(a=>[a.categoryId,a.category]))]),source=S([]),step=I('number',1),capacity=I('number',1),required=I('checkbox'),value=I('text','');required.checked=true;cell.placeholder='例：F17';cell.maxLength=10;step.min=capacity.min='1';capacity.value=String(snapshot.applications.filter(a=>a.categoryId===cat.value).length||1);
  function setSources(){source.replaceChildren(...sourceOptions(snapshot,cat.value).map(([k,label])=>{const o=E('option',label);o.value=k;return o}));const name=sourceOptions(snapshot,cat.value).find(([k])=>k==='player|1|name');if(name)source.value=name[0];resetPreview()}
  cat.onchange=setSources;if(initial?.categoryId)cat.value=initial.categoryId;setSources();if(initial){sheet.value=initial.sheet;cell.value=initial.cell;if(manual)value.value='';else{source.value=initial.source;step.value=initial.step;capacity.value=initial.capacity;required.checked=initial.required;}}const row={box,read:()=>manual?{sheet:sheet.value,cell:cell.value.trim().toUpperCase(),source:'manual',value:value.value}:{categoryId:cat.value,source:source.value,sheet:sheet.value,cell:cell.value.trim().toUpperCase(),step:Number(step.value),capacity:Number(capacity.value),required:required.checked}};rows.push(row);
  box.append(E('legend',manual?'共通・手入力項目':'繰り返し入力項目'),...(manual?[L('入力する値（例：クラブ名・連絡先）',value)]:[L('種目',cat),L('入力する情報',source)]),L('入力先シート',sheet),L('最初のセル',cell),...(manual?[]:[L('1組ごとの行間隔（トリダブは例：3）',step),L('用紙の入力枠数',capacity),L('必須項目',required)]),B('この設定を削除',()=>{rows=rows.filter(r=>r!==row);box.remove();resetPreview()}));box.addEventListener('input',resetPreview);box.addEventListener('change',resetPreview);mapping.append(box);
 }
 const addMapping=B('＋ 入力項目追加',()=>addRow(false)),addManual=B('＋ 共通項目追加',()=>addRow(true)),review=B('入力先・不足項目を確認',()=>{resetPreview();try{const settings=rows.map(r=>r.read()),p=planExport(template,snapshot,settings);preview.append(E('h3',p.errors.length?'確認が必要な項目':'出力プレビュー'));for(const error of p.errors.slice(0,100))preview.append(E('p','⚠️ '+error));if(!p.errors.length){for(const a of snapshot.applications){const row=E('article');row.append(E('h3',a.category+(a.rank?'・'+a.rank:'')),E('p',a.players.map(x=>x.name??'氏名未設定').join('、')));preview.append(row);}preview.append(E('p','Excelを開いて必要項目・印刷内容を確認してください。'));}const cells=E('details');cells.append(E('summary','入力位置と入力値の詳細（'+p.writes.length+'セル）'));for(const w of p.writes.slice(0,300))cells.append(E('p',w.sheet+'!'+w.ref+'：'+w.value));if(p.writes.length>300)cells.append(E('p','全'+p.writes.length+'セル（先頭300セルを表示）'));preview.append(cells);if(!p.errors.length){approvedPlan=settings;download.disabled=saveMapping.disabled=false;if(save)sharedSave.disabled=archiveSave.disabled=false;say('入力位置と値を確認し、原本コピーを作成してください。');}else say('不足や重複を修正してください。',true);}catch(e){say(e.message,true)}});
 const saveMapping=B('入力設定をこの端末に保存',()=>{if(!approvedPlan||!template||!snapshot)return;try{const settings=reusableMappings(template,snapshot,approvedPlan),raw=JSON.stringify(settings);if(raw.length>64000)throw Error('保存設定が大きすぎます。');localStorage.setItem(mappingKey(template),raw);say('入力位置だけを保存しました。選手・手入力の値は保存していません。')}catch(e){say(e.message||'設定を保存できませんでした。',true)}});
 const restoreMapping=B('保存した入力設定を読み込む',async()=>{if(!template||!snapshot)return;try{const raw=localStorage.getItem(mappingKey(template));if(!raw||raw.length>64000)throw Error('この原本の保存設定がありません。');const t=template,s=snapshot,epoch=loadEpoch,settings=restoreMappings(t,s,JSON.parse(raw));if(rows.length&&!await ask('入力設定の置き換え','現在の入力設定を置き換えますか？','置き換える'))return;if(closed||!root.isConnected||t!==template||s!==snapshot||epoch!==loadEpoch)return;for(const r of rows)r.box.remove();rows=[];resetPreview();for(const m of settings)addRow(m.source==='manual',m);say('設定を読み込みました。共通項目は再入力し、入力先・年度を確認してください。')}catch(e){say(e.message||'設定を読み込めませんでした。',true)}});
 const stable=s=>JSON.stringify({...s,generatedAt:null});
 const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 const encode=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)};
 const retrieve=(bytes,name)=>{const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=E('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);};
 const originals=E('div'),originalState=E('p','端末の原本を選択するか、保存済み原本を読み込んでください。');
 const originalList=B('保存済み原本',async()=>{
  if(!save||closed||loadingOriginals||exporting)return;loadingOriginals=true;originalList.disabled=true;originals.replaceChildren();
  try{const r=await call('document-read',{mode:'original-list',tournamentId:tournament.tournamentId});if(closed||!root.isConnected)return;originals.append(E('h3','保存済みExcel原本'));if(!r.originals.length)originals.append(E('p','保存済み原本はありません。'));for(const c of r.originals){const row=E('div'),load=B('原本 第'+c.version+'版を読み込む',async()=>{
   if(closed||exporting||loadingOriginals)return;const epoch=++loadEpoch;loadingOriginals=true;load.disabled=originalList.disabled=true;
   try{const x=await call('document-read',{mode:'original',tournamentId:tournament.tournamentId,version:c.version});const bytes=Uint8Array.from(atob(x.fileBase64),v=>v.charCodeAt(0));if(bytes.length!==x.sizeBytes||await sha(bytes)!==x.contentHash||x.contentHash!==c.contentHash)throw Error('保存済み原本を照合できませんでした。');if(closed||!root.isConnected||epoch!==loadEpoch)return;
    if(rows.length&&!await ask('原本の変更','現在の入力設定を閉じ、保存済み原本を読み込みますか？','読み込む'))return;if(closed||epoch!==loadEpoch||!root.isConnected)return;file.value='';selectedOriginal={bytes,version:c.version,contentHash:c.contentHash};originalState.textContent='保存原本 第'+c.version+'版を選択中';await refresh.onclick();
   }catch(e){if(!closed)say(e.code?'保存済み原本を取得できませんでした。':e.message,true)}finally{loadingOriginals=false;load.disabled=originalList.disabled=false;}});row.append(E('p','原本 第'+c.version+'版 ／ '+c.createdAt),load);originals.append(row)}}catch{say('保存済み原本の一覧を取得できませんでした。',true)}finally{loadingOriginals=false;originalList.disabled=false;}
 });
 const originalSave=B('選択した原本を保存',async()=>{
  if(!save||!canWrite()||!originalBytes||!template||exporting||loadingOriginals)return;const bytes=originalBytes,epoch=loadEpoch,valid=()=>!closed&&root.isConnected&&epoch===loadEpoch&&originalBytes===bytes&&canWrite();exporting=true;originalSave.disabled=true;
  try{if(bytes.length>524288)throw Error('原本の保存上限512KBを超えました。端末の原本を使用してください。');const h=await sha(bytes),r=await call('document-read',{mode:'original-list',tournamentId:tournament.tournamentId});if(!valid())return;const prior=r.originals[0];if(prior?.contentHash===h){originalRef={version:prior.version,contentHash:h};originalState.textContent='保存原本 第'+prior.version+'版と一致';say('同じ原本は保存済みです。');return;}
   const version=(prior?.version??0)+1;if(!await ask('Excel原本の保存','Excel原本を第'+version+'版として管理者専用領域に保存しますか？ 過去版は上書きしません。','保存')||!valid())return;
   await save({mode:'original',expectedVersion:version-1,tournamentId:tournament.tournamentId,fileBase64:encode(bytes)},async()=>{if(closed||epoch!==loadEpoch||originalBytes!==bytes)return;originalRef={version,contentHash:h};originalState.textContent='保存原本 第'+version+'版';say('Excel原本を保存しました。');});
  }catch(e){if(!closed)say(e.code?'原本を保存できませんでした。':e.message,true)}finally{exporting=false;originalSave.disabled=!originalBytes||!!originalRef;}
 });originalSave.disabled=true;
 const copies=E('div');let loadingCopies=false;
 async function refreshCopies(){if(!save||closed||loadingCopies)return;loadingCopies=true;archiveList.disabled=true;copies.replaceChildren();try{
  const r=await call('document-read',{mode:'list',tournamentId:tournament.tournamentId});if(closed||!root.isConnected)return;copies.append(E('h3','保存済みの提出用ファイル'));if(!r.copies.length)copies.append(E('p','保存済みのファイルはありません。'));
  const latest=r.copies[0],sent=r.copies.find(c=>c.version===r.latestSubmittedVersion);if(latest){const label=!sent?'協会への提出記録なし':sent.comparison==='changed'?'⚠️ 提出後に承認情報または原本が変更されました。再出力・再提出を確認してください。':sent.comparison==='unknown'?'⚠️ 提出版と現在の情報を照合できません。確認してください。':latest.version>sent.version?'新しい出力版があります。再提出の要否を確認してください。':'最新の提出記録：第'+sent.version+'版';copies.append(E('p',label));if(latest.comparison==='changed')copies.append(E('p','⚠️ 最新出力版と現在の情報が異なります。再出力してください。'));else if(latest.comparison==='unknown')copies.append(E('p','⚠️ 最新出力版と現在の情報を照合できません。確認してください。'));}
  for(const c of r.copies){const row=E('div');row.append(E('p','第'+c.version+'版 ／ '+c.createdAt+' ／ '+c.applicationCount+'組 ／ '+(c.submittedAt?'提出記録：'+c.submittedAt:c.correctedAt?'提出記録を訂正済み':'提出記録なし')+' ／ '+(c.originalVersion?'原本 第'+c.originalVersion+'版':'原本版未記録')),B('第'+c.version+'版をダウンロード',async()=>{try{const x=await call('document-read',{mode:'copy',tournamentId:tournament.tournamentId,version:c.version});if(closed||!root.isConnected)return;const bytes=Uint8Array.from(atob(x.fileBase64),c=>c.charCodeAt(0));if(bytes.length!==x.sizeBytes||await sha(bytes)!==x.contentHash||x.contentHash!==c.contentHash)throw Error();retrieve(bytes,'大会申込書-'+tournament.eventDate+'-v'+c.version+'.xlsx');}catch{say('保存したファイルを確認できませんでした。',true)}}));
   if(!c.submittedAt&&c.version>r.latestSubmittedVersion){const mark=B('第'+c.version+'版を提出済みとして記録',async()=>{if(!canWrite()||exporting||loadingCopies||closed||!row.isConnected)return;if(!await ask('提出済みの記録','協会へ実際に提出したファイルが第'+c.version+'版であることを確認してください。'+(c.comparison==='changed'?' 現在の情報とは異なる版です。':'')+' この操作で協会へ送信することはありません。','記録する')||!canWrite()||exporting||loadingCopies||closed||!row.isConnected)return;exporting=true;mark.disabled=true;try{await save({mode:'submitted',expectedVersion:r.submissionRevision,tournamentId:tournament.tournamentId,copyVersion:c.version,contentHash:c.contentHash},async()=>{if(closed)return;say('提出済みとして保存しました。');await refreshCopies();});}catch{if(!closed)say('提出記録を保存できませんでした。',true)}finally{exporting=false;mark.disabled=false;}});row.append(mark);}
   if(c.submittedAt){const detail=E('details'),reason=E('input');reason.type='text';reason.maxLength=300;reason.placeholder='例：提出した版を誤って記録';const correct=B('提出記録を訂正',async()=>{if(!canWrite()||exporting||loadingCopies||closed||!row.isConnected)return;if(!reason.value.trim()){say('訂正理由を入力してください。',true);return;}if(!await ask('提出記録の訂正','第'+c.version+'版の提出済み記録を訂正します。ファイルや過去の記録は削除せず、協会への連絡も行いません。よろしいですか？','訂正する')||!canWrite()||exporting||loadingCopies||closed||!row.isConnected||!reason.value.trim())return;exporting=true;correct.disabled=true;try{await save({mode:'submission-correction',expectedVersion:r.submissionRevision,tournamentId:tournament.tournamentId,copyVersion:c.version,contentHash:c.contentHash,reason:reason.value.trim()},async()=>{if(closed)return;say('提出記録を訂正しました。');await refreshCopies();});}catch{if(!closed)say('提出記録を訂正できませんでした。更新して確認してください。',true)}finally{exporting=false;correct.disabled=false;}});detail.append(E('summary','第'+c.version+'版の提出記録を訂正'),L('訂正理由',reason),correct);row.append(detail);}
   copies.append(row)}
  if(r.submissionHistory?.length){const d=E('details');d.append(E('summary','提出・訂正履歴'));for(const h of r.submissionHistory)d.append(E('p','第'+h.copyVersion+'版 ／ '+(h.action==='submitted'?'提出記録':'訂正：'+h.reason)+' ／ '+h.at));copies.append(d);}

 }catch{say('保存済みファイルの一覧を取得できませんでした。',true)}finally{loadingCopies=false;archiveList.disabled=false;}}
 const archiveList=B('保存済み提出用ファイル',refreshCopies);
 const sharedLoad=B('共有設定を読み込む',async()=>{if(!template||!snapshot||exporting)return;const t=template,s=snapshot,epoch=loadEpoch;sharedLoad.disabled=true;try{const x=await call('document-read',{mode:'layout',templateHash:await sha(enc.encode(templateIdentity(t)))});if(closed||epoch!==loadEpoch||t!==template||s!==snapshot)return;if(!x.settings)throw Error('この原本の共有設定はありません。');const settings=restoreMappings(t,s,x.settings);if(rows.length&&!await ask('入力設定の置き換え','現在の入力設定を置き換えますか？','置き換える'))return;if(closed||epoch!==loadEpoch||t!==template||s!==snapshot)return;for(const r of rows)r.box.remove();rows=[];resetPreview();for(const m of settings)addRow(m.source==='manual',m);say('共有設定を読み込みました。共通項目は再入力し、入力先・年度を確認してください。')}catch(e){say(e.code?'共有設定を取得できませんでした。':e.message,true)}finally{sharedLoad.disabled=!template;}});
 const sharedSave=B('共有設定に保存',async()=>{if(!save||!canWrite()||!approvedPlan||exporting)return;const t=template,s=snapshot,plan=approvedPlan;exporting=true;sharedSave.disabled=true;try{const settings=reusableMappings(t,s,plan),key=await sha(enc.encode(settings.identity)),prior=await call('document-read',{mode:'layout',templateHash:key});if(closed||!root.isConnected||plan!==approvedPlan||!canWrite())return;if(!await ask('入力設定の共有','入力位置のみを共有設定の第'+(prior.version+1)+'版として保存しますか？','保存')||closed||!root.isConnected||plan!==approvedPlan||!canWrite())return;await save({mode:'layout',expectedVersion:prior.version,settings},()=>{say('共有設定を保存しました。選手・手入力値は保存していません。')});}catch{say('共有設定を保存できませんでした。',true)}finally{exporting=false;sharedSave.disabled=!approvedPlan;}});
 const archiveSave=B('提出用ファイルを保存',async()=>{if(!save||!canWrite()||!approvedPlan||exporting)return;const t=template,s=snapshot,plan=approvedPlan,ref=originalRef,valid=()=>!closed&&root.isConnected&&plan===approvedPlan&&t===template&&s===snapshot&&canWrite();exporting=true;archiveSave.disabled=true;try{const fresh=await call('export',{tournamentId:tournament.tournamentId,associationYear:s.associationYear});if(!valid())return;if(stable(fresh)!==stable(s)){resetPreview();throw Error('申請・利用者情報が更新されました。再読み込みしてください。')}const bytes=await createSubmission(t,s,plan);if(bytes.length>524288)throw Error('保存上限512KBを超えました。端末へのダウンロードは可能です。');const prior=await call('document-read',{mode:'list',tournamentId:tournament.tournamentId}),version=prior.copies[0]?.version??0,snapshotHash=await sha(enc.encode(stable(s)));if(!valid())return;if(!await ask('提出用ファイルの保存','個人情報を含む提出用ファイルを第'+(version+1)+'版として管理者専用領域に保存しますか？'+(ref?'':' 原本の保存版は未記録です。')+' 協会には送信しません。','保存')||!valid())return;await save({mode:'copy',expectedVersion:version,tournamentId:tournament.tournamentId,associationYear:s.associationYear,snapshotHash,fileBase64:encode(bytes),...(ref?{originalVersion:ref.version,originalHash:ref.contentHash}:{})},async()=>{say('提出用ファイルを保存しました。協会への提出は管理者が行ってください。');await refreshCopies();});}catch(e){if(!closed)say(e.code?'保存用の情報を確認できませんでした。':e.message,true)}finally{exporting=false;archiveSave.disabled=!approvedPlan;}});
 sharedLoad.disabled=sharedSave.disabled=archiveSave.disabled=true;

 const download=B('Excelをダウンロード',async()=>{if(!approvedPlan||exporting)return;const plan=approvedPlan,original=template,source=snapshot,valid=()=>!closed&&root.isConnected&&plan===approvedPlan&&original===template&&source===snapshot;exporting=true;download.disabled=true;try{const fresh=await call('export',{tournamentId:tournament.tournamentId,associationYear:source.associationYear});if(!valid())return;if(stable(fresh)!==stable(source)){resetPreview();throw Error('申請・利用者情報が更新されました。再読み込みしてください。')}const bytes=await createSubmission(original,source,plan);if(!valid())return;const blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),a=E('a');a.href=url;a.download='大会申込書-'+tournament.eventDate+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);say('原本コピーを作成しました。Excelで内容・印刷を確認後、管理者が提出してください。');}catch(e){if(!closed)say(e.code?'最新の申請情報を確認できませんでした。':e.message,true)}finally{exporting=false;download.disabled=!approvedPlan;}});
 const invalidateOriginal=()=>{sharedLoad.disabled=true;loadEpoch++;snapshot=template=originalBytes=originalRef=null;originalSave.disabled=true;rows=[];mapping.replaceChildren();resetPreview();refresh.disabled=false;addMapping.disabled=addManual.disabled=review.disabled=restoreMapping.disabled=true;say('変更した原本・年度を読み込んでください。');};year.oninput=invalidateOriginal;file.onchange=()=>{selectedOriginal=null;originalState.textContent='端末の原本を選択中';invalidateOriginal();};
 addMapping.disabled=addManual.disabled=review.disabled=download.disabled=saveMapping.disabled=restoreMapping.disabled=true;const header=E('div');header.className='entry-heading';header.append(title,close);const advanced=E('details');advanced.open=!save;advanced.append(E('summary','詳細設定・原本の変更・入力位置の補正'),L('協会登録年度',year),L('Excel原本',file),...(save?[originalState,A(originalList,originalSave),originals]:[]),mapping,A(addMapping,addManual),A(restoreMapping,...(save?[sharedLoad]:[])),A(saveMapping,...(save?[sharedSave]:[])));const region=E('div');region.className='stage-message-region';region.append(status);root.append(header,region,E('p','承認済みの選手情報を申込書に入力します。内容を確認してダウンロードしてください。協会への提出は自動で行いません。'),A(refresh),advanced,A(review),preview,A(download,...(save?[archiveSave]:[])),...(save?[A(archiveList),copies]:[]));parent.querySelectorAll(':scope > .form').forEach(n=>n.remove());parent.append(root);root.scrollIntoView({block:'start'});
}
