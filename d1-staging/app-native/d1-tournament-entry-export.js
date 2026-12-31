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

// Registration-time structural proposals, independent of approved applications.
// No writes, no implicit adoption; STEP 2/3 must confirm scope, source and position.
export function inspectEntryRegistrationLayout(template,categories){
 const norm=v=>String(v??'').normalize('NFKC').replace(/\s+/g,'').toUpperCase();
 const inside=(a,x,y)=>a.col>=x.col&&a.col<=y.col&&a.row>=x.row&&a.row<=y.row;
 const span=(s,ref)=>{const a=address(ref);return s.merges.find(([x,y])=>inside(a,x,y))??[a,a];};
 const blank=(s,ref)=>s.cells.get(ref)?.kind==='blank'&&!mergedInterior(ref,s.merges)&&s.cells.get(ref).node.hasAttribute('s');
 const aliases={rank:['ランク','参加ランク','出場ランク','希望ランク'],name:['氏名','正確フルネーム','フルネーム','選手名'],age:['大会当日年齢','大会当日年令','年齢','年令'],kana:['カナ','フリガナ','読み仮名'],affiliation:['所属','所属名'],birthDate:['生年月日'],note:['備考'],teamName:['トリオ名','チーム名','ペア名']};
 const keyFor=label=>Object.keys(aliases).find(k=>aliases[k].some(v=>norm(v)===norm(label)))??'unknown';
 const eligible=[...template.sheets.values()].filter(s=>!s.hidden&&!s.protected);
 const sheetCandidates=eligible.map(s=>({sheet:s.name,adultHint:/一般/.test(norm(s.name)),studentHint:/小中高|小中髙|学生|生徒/.test(norm(s.name))}));
 const results=[],warnings=[];
 for(const cat of categories){
  const slots=cat.playerCount;if(!Number.isSafeInteger(slots)||slots<1||slots>30){warnings.push(cat.name+'：選手数を確認してください。');continue;}
  const names=new Set([cat.name,...(cat.aliases??[])].map(norm));const hits=[];
  for(const s of eligible)for(const [ref,c] of s.cells){if(c.kind!=='fixed'||!names.has(norm(c.text))||cat.entryHeader&&cat.entryHeader!==ref)continue;const [a,b]=span(s,ref);if(a.col!==address(ref).col||a.row!==address(ref).row||a.row!==b.row||b.col-a.col>80||b.col===a.col)continue;hits.push({s,a,b,ref});}
  const adult=hits.filter(h=>sheetCandidates.find(x=>x.sheet===h.s.name)?.adultHint&&!sheetCandidates.find(x=>x.sheet===h.s.name)?.studentHint);
  const choices=adult.length?adult:hits.filter(h=>!sheetCandidates.find(x=>x.sheet===h.s.name)?.studentHint);
  if(choices.length!==1){warnings.push(cat.name+'：種目の入力領域を一意に特定できません。');continue;}
  const {s,a,b,ref}=choices[0],headerRow=a.row+1,firstRow=a.row+2,heads=[];
  for(let col=a.col;col<=b.col;col++){const h=letters(col)+headerRow,c=s.cells.get(h);if(c?.kind!=='fixed')continue;const [x,y]=span(s,h);if(x.col!==col||x.row!==headerRow||y.row!==headerRow||y.col>b.col)continue;heads.push({ref:h,label:c.text,key:keyFor(c.text),left:col,right:y.col});}
  const rolesOn=printedRoles(s),firstRoles=Array.from({length:slots},(_,i)=>(rolesOn.get(firstRow+i)??[]).filter(m=>m.col>=a.col&&m.col<=b.col));
  const fixedTka=slots===3&&firstRoles.every(x=>x.length===1)&&new Set(firstRoles.map(x=>x[0].role)).size===3&&new Set(firstRoles.map(x=>x[0].col)).size===1;
  const fields=[],issues=[];
  for(const h of heads){
   const group=h.key==='rank'||h.key==='teamName',positions=[];
   for(let i=0;i<(group?1:slots);i++){
    const row=firstRow+i,possible=[];for(let col=h.left;col<=h.right;col++){
     const cell=letters(col)+row;if(!blank(s,cell))continue;const [x,y]=span(s,cell);
     if(y.col>h.right||y.row!==row+(group?slots-1:0))continue;
     if(fixedTka&&!group&&col<=firstRoles[i][0].col)continue;
     possible.push({cell,mergeWidth:y.col-x.col+1,mergeHeight:y.row-x.row+1,offset:i,role:fixedTka&&!group?firstRoles[i][0].role:null});
    }
    if(possible.length!==1){issues.push(h.label+'：入力先が一意ではありません。');break;}positions.push(possible[0]);
   }
   if(positions.length===(group?1:slots))fields.push({key:h.key,label:h.label,header:h.ref,scope:group?'team':'player',positions,requiresReview:['unknown','note','teamName'].includes(h.key)});
  }
  // At least the name column must be identified. Ambiguous fields prevent a
  // structural certification; candidates remain available for manual review.
  const complete=fields.length===heads.length&&fields.filter(f=>f.key==='name').length===1;
  const fixedByRow=new Map();for(const [r,c] of s.cells){if(c.kind==='blank')continue;const p=address(r);if(!fixedByRow.has(p.row))fixedByRow.set(p.row,[]);fixedByRow.get(p.row).push([p,c]);}
  let capacity=0;
  if(complete)for(let block=0;block<1000;block++){
   const top=firstRow+block*slots,bottom=top+slots-1;
   // A fixed footer or unrelated annotation beginning on this row outside
   // the region stops automatic scanning; printed roles are permitted.
   let valid=true;
   for(let row=top;row<=bottom&&valid;row++)for(const [p,c] of fixedByRow.get(row)??[]){if(p.col>=a.col&&p.col<=b.col){if(!fixedTka||c.kind!=='fixed'||p.col!==firstRoles[0][0].col||roleLabel(c.text)!==firstRoles[p.row-top][0].role){valid=false;break;}}else if(c.kind==='fixed'&&p.col<a.col&&!roleLabel(c.text)){valid=false;break;}}
   if(!valid)break;
   for(const f of fields)for(const p of f.positions){const x=address(p.cell),r=x.letters+(x.row+block*slots);if(!blank(s,r)){valid=false;break;}const [lo,hi]=span(s,r);if(hi.col-lo.col+1!==p.mergeWidth||hi.row-lo.row+1!==p.mergeHeight){valid=false;break;}}
   if(!valid)break;capacity++;
  }
  if(!capacity)issues.push('入力枠の繰り返し構造を確認してください。');
  results.push({categoryId:cat.id,name:cat.name,sheet:s.name,header:ref,left:a.col,right:b.col,firstRow,step:slots,capacity,finalRow:capacity?firstRow+capacity*slots-1:null,fixedTka,fields,issues,requiresConfirmation:true});
 }
 // Common labels can occupy a merged label or visually overflow into
 // unmerged cells. Prefer a structurally distinct destination; when there
 // is only a continuous styled band, use column widths solely as a tentative
 // candidate and retain all alternatives for explicit human confirmation.
 const commonKeys=new Map([['本協会加盟済クラブ名','clubName'],['クラブ名','clubName'],['連絡責任者名','contactName'],['連絡責任者','contactName'],['電話','phone'],['電話番号','phone']]);
 const common=[];
 for(const sheet of eligible.filter(s=>results.some(r=>r.sheet===s.name))){
  const top=Math.min(...results.filter(r=>r.sheet===sheet.name).map(r=>r.firstRow)),columns=nodes(sheet.doc,'col').map(c=>({min:Number(c.getAttribute('min')),max:Number(c.getAttribute('max')),width:Number(c.getAttribute('width')),hidden:c.getAttribute('hidden')==='1'}));
  const width=col=>{const match=columns.filter(c=>col>=c.min&&col<=c.max);return match.length===1&&!match[0].hidden&&Number.isFinite(match[0].width)&&match[0].width>0?match[0].width:null;};
  for(const [ref,c] of sheet.cells){const a=address(ref),key=commonKeys.get(norm(c.text));if(a.row>=top||c.kind!=='fixed'||!key||mergedInterior(ref,sheet.merges))continue;
   const [lo,hi]=span(sheet,ref),candidates=[];
   // Never look beyond a fixed/unknown cell or past a bounded adjacent band.
   for(let col=hi.col+1;col<=hi.col+12;col++){const r=letters(col)+a.row,cell=sheet.cells.get(r);if(!cell||cell.kind!=='blank')break;if(blank(sheet,r))candidates.push(r);}
   let preferred=null,reason='入力先を一意に特定できません。';
   if(candidates.length===1){preferred=candidates[0];reason='隣接する入力可能セルが1か所です。';}
   else if(candidates.length>1){
    const first=candidates[0],firstSpan=span(sheet,first);if(firstSpan[1].col>firstSpan[0].col&&address(first).col===hi.col+1){preferred=first;reason='見出し直後の独立した結合セル候補です。';}
    else if(lo.col!==hi.col&&address(first).col===hi.col+1){preferred=first;reason='結合見出しの直後の空欄候補です。';}
    else if(lo.col===hi.col&&lo.row===hi.row){
     const required=[...String(c.text).trim()].reduce((n,ch)=>n+(/[^\u0020-\u007e\uff61-\uff9f]/.test(ch)?2:1),0);
     let available=width(a.col);if(available!==null)for(const r of candidates){const col=address(r).col;if(col!==a.col+1+candidates.indexOf(r))break;if(available>=required){preferred=r;reason='列幅から見出しの表示範囲を推定した候補です。実際の表示を確認してください。';break;}const w=width(col);if(w===null)break;available+=w;}
    }
   }
   common.push({sheet:sheet.name,key,label:c.text,header:ref,candidates,preferred,reason,requiresReview:true});
  }
 }
 // Repeated labels and competing destinations must not be auto-selected.
 const conflicts=common.filter(c=>common.some(x=>x!==c&&x.sheet===c.sheet&&(x.key===c.key||c.preferred&&x.preferred===c.preferred)));for(const c of conflicts){c.preferred=null;c.reason='同一項目または入力候補が重複しています。';}

 return {sheetCandidates,regions:results,common,warnings};
}

// Expand only a structurally certified band of independent adjacent regions.
// Re-derive regions from the original, not from untrusted saved cell bounds.
// A new ZIP/worksheet is returned; the input template and its bytes are untouched.
// Unsupported references/row styles must be reviewed for split export instead.
export async function expandEntryRegistrationTemplate(template,categories,counts){
 const refuse=reason=>fail('申込枠を安全に拡張できません：'+reason+'。分割出力等を確認してください。');
 if(!Array.isArray(categories)||categories.length<1||categories.length>30||new Set(categories.map(c=>c.id)).size!==categories.length||!counts||typeof counts!=='object'||Array.isArray(counts)||Object.keys(counts).some(k=>!categories.some(c=>c.id===k)))refuse('種目・件数が不正です');
 for(const c of categories)if(!Object.hasOwn(counts,c.id)||!Number.isSafeInteger(counts[c.id])||counts[c.id]<0||counts[c.id]>1000)refuse('件数が範囲外です');
 const layout=inspectEntryRegistrationLayout(template,categories),regions=layout.regions;
 if(regions.length!==categories.length||regions.some(r=>!r.capacity||r.issues.length))refuse('入力領域が未確定です');
 const growth=new Map(regions.map(r=>[r.categoryId,Math.max(0,counts[r.categoryId]-r.capacity)*r.step]));
 if(![...growth.values()].some(Boolean))return {template,layout,expanded:false,capacities:Object.fromEntries(regions.map(r=>[r.categoryId,r.capacity]))};
 // No reference rewriting yet: refuse any potentially affected formula,
 // defined name (including print area), table, drawing, or unsupported XML.
 const book=await xml(template.zip,'xl/workbook.xml');
 if(nodes(book,'definedName').length||[...template.sheets.values()].some(s=>nodes(s.doc,'f').length)||[...template.zip.entries.keys()].some(p=>/^xl\/(?:tables|drawings|charts|pivotTables|pivotCache|comments|threadedComments|calcChain|externalLinks)\b/i.test(p)))refuse('数式・名前付き範囲・関連オブジェクトの参照を維持できません');
 const changes=new Map();
 for(const sheetName of new Set(regions.filter(r=>growth.get(r.categoryId)).map(r=>r.sheet))){
  const rs=regions.filter(r=>r.sheet===sheetName).sort((a,b)=>a.left-b.left),start=rs[0].firstRow,end=rs[0].finalRow,extra=Math.max(...rs.map(r=>growth.get(r.categoryId)));
  if(rs.some((r,i)=>r.firstRow!==start||r.finalRow!==end||i&&r.left<=rs[i-1].right||growth.get(r.categoryId)&&r.capacity<3)||extra>3000||end+extra>1048576)refuse('独立した連続枠または中間枠を確認できません');
  const source=template.sheets.get(sheetName),doc=await xml(template.zip,source.path),allowed=new Set(['sheetPr','dimension','sheetViews','sheetFormatPr','cols','sheetData','mergeCells','printOptions','pageMargins','pageSetup','headerFooter']);
  if([...doc.documentElement.children].some(n=>n.namespaceURI!==NS||!allowed.has(n.localName))||nodes(doc,'pageSetup').some(n=>n.hasAttributeNS(REL,'id')))refuse('シート固有の設定を維持できません');
  const data=nodes(doc,'sheetData')[0],rowNodes=kids(data,'row'),byRow=new Map();
  for(const row of rowNodes){const no=Number(row.getAttribute('r'));if(!Number.isSafeInteger(no)||no<1||no+extra>1048576||byRow.has(no)||[...row.children].some(n=>n.namespaceURI!==NS||n.localName!=='c'))refuse('行構造が未対応です');byRow.set(no,row);}
  const rowStyle=row=>JSON.stringify([...row.attributes].filter(a=>!['r','spans'].includes(a.name)).map(a=>[a.name,a.value]).sort((a,b)=>a[0].localeCompare(b[0])));
  const exemplar=byRow.get(start);if(!exemplar||Array.from({length:end-start+1},(_,i)=>byRow.get(start+i)).some(row=>!row||rowStyle(row)!==rowStyle(exemplar)))refuse('横並び種目で行高・行書式が異なります');
  const owner=(left,right)=>rs.find(r=>r.left<=left&&right<=r.right);
  const cellRef=(c)=>address(c.getAttribute('r'));
  const allowedRole=(r,ref,c)=>r.fixedTka&&c.kind==='fixed'&&roleLabel(c.text)!==null&&r.fields.some(f=>f.positions.some(p=>p.role===roleLabel(c.text)&&address(p.cell).col>address(ref).col));
  for(const [ref,c] of source.cells){const a=address(ref);if(a.row<start||a.row>end)continue;const r=owner(a.col,a.col);if(!r||c.kind!=='blank'&&!allowedRole(r,ref,c)||[...c.node.attributes].some(x=>!['r','s','t'].includes(x.name))||[...c.node.children].some(n=>n.namespaceURI!==NS||!['v','is'].includes(n.localName)))refuse('種目外のセル・固定情報・セル属性を保護できません');}
  const mergeNode=nodes(doc,'mergeCells')[0],mergeList=mergeNode?kids(mergeNode,'mergeCell'):[];
  const pairs=mergeList.map(n=>({n,range:n.getAttribute('ref').split(':').map(address)}));
  for(const {range:[a,b]} of pairs){if(!a||!b)refuse('結合セルが不正です');if(b.row<start||a.row>end)continue;const r=owner(a.col,b.col);if(a.row<start||b.row>end||!r||Math.floor((a.row-start)/r.step)!==Math.floor((b.row-start)/r.step))refuse('種目・枠をまたぐ結合セルがあります');}
  const rows=new Map(),addRow=(n,original)=>{if(rows.has(n))refuse('行が重複しています');const row=original.cloneNode(false);row.setAttribute('r',String(n));rows.set(n,row);return row;};
  const cloneCell=(c,n)=>{const a=cellRef(c),cl=c.cloneNode(true);cl.setAttribute('r',a.letters+n);rows.get(n).append(cl);};
  for(const [n,row] of byRow)if(n<start||n>end){const to=n>end?n+extra:n;addRow(to,row);for(const c of kids(row,'c'))cloneCell(c,to);}
  for(let n=start;n<=end+extra;n++)addRow(n,exemplar);
  const move=(r,n)=>n>=end-r.step+1?n+growth.get(r.categoryId):n;
  for(let n=start;n<=end;n++)for(const c of kids(byRow.get(n),'c')){const r=owner(cellRef(c).col,cellRef(c).col);cloneCell(c,move(r,n));}
  // Copy the immediately preceding complete middle block, not the first or
  // last block; its bottom border is an internal divider, not a table edge.
  for(const r of rs){const delta=growth.get(r.categoryId),middle=end-2*r.step+1,last=end-r.step+1;
   for(let d=0;d<delta;d++){const from=middle+d%r.step,to=last+d;for(const c of kids(byRow.get(from),'c')){const a=cellRef(c);if(a.col>=r.left&&a.col<=r.right)cloneCell(c,to);}}
  }
  for(const row of rows.values()){const cells=kids(row,'c').sort((a,b)=>cellRef(a).col-cellRef(b).col);if(new Set(cells.map(c=>c.getAttribute('r'))).size!==cells.length)refuse('入力セルが重複しています');row.replaceChildren(...cells);}
  data.replaceChildren(...[...rows.entries()].sort((a,b)=>a[0]-b[0]).map(([,row])=>row));
  if(mergeNode){const next=[],cloneMerge=(n,a,b,offset)=>{const m=n.cloneNode(true);m.setAttribute('ref',a.letters+(a.row+offset)+':'+b.letters+(b.row+offset));next.push(m);};
   for(const {n,range:[a,b]} of pairs){if(b.row<start){next.push(n.cloneNode(true));continue;}if(a.row>end){cloneMerge(n,a,b,extra);continue;}const r=owner(a.col,b.col),delta=growth.get(r.categoryId),middle=end-2*r.step+1,last=end-r.step+1;cloneMerge(n,a,b,a.row>=last?delta:0);if(a.row>=middle&&b.row<last)for(let d=0;d<delta;d+=r.step)cloneMerge(n,a,b,r.step+d);}
   if(new Set(next.map(n=>n.getAttribute('ref'))).size!==next.length)refuse('結合セルが重複しています');mergeNode.replaceChildren(...next);mergeNode.setAttribute('count',String(next.length));
  }
  const dimension=nodes(doc,'dimension')[0];if(dimension){const range=dimension.getAttribute('ref').split(':').map(address);if(range.length!==2||range.some(a=>!a)||range[1].row<end||range[1].row+extra>1048576)refuse('印刷対象のシート範囲を確認できません');const [a,b]=range;dimension.setAttribute('ref',a.letters+a.row+':'+b.letters+(b.row+extra));}
  changes.set(source.path,enc.encode(new XMLSerializer().serializeToString(doc)));
 }
 const expanded=await openTemplate(zipWrite(template.zip,changes));
 // Check every original field anchor (including merged interiors/printed TKA)
 // over the exact effective capacity; no writes are made during expansion.
 const capacities=Object.fromEntries(regions.map(r=>[r.categoryId,r.capacity+growth.get(r.categoryId)/r.step]));
 for(const r of regions){const s=expanded.sheets.get(r.sheet),markers=r.fixedTka?printedRoles(s):null;for(const f of r.fields)for(const p of f.positions)for(let i=0;i<capacities[r.categoryId];i++){const a=address(p.cell),ref=a.letters+(a.row+i*r.step);if(s.cells.get(ref)?.kind!=='blank'||mergedInterior(ref,s.merges)||p.role&&roleAt(markers,ref)?.role!==p.role)refuse('拡張後の入力位置を照合できません');}}
 return {template:expanded,layout,expanded:true,capacities};
}

// The explicit reusable settings contain layout only; no player, manual or
// submission values are retained. Browser storage is not a server backup.
// Application values and preview stay in the current page only. No PII
// in localStorage, no implicit export/upload, no arbitrary template download.
export function openEntryExport({parent,tournament,call,save=null,canWrite=()=>true}){
 const capacity=tournament.documentCapacityV2===true&&tournament.documentUploadV1===true?2:1,capacityLabel=capacity===2?'1MB':'512KB';
 const E=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 const B=(label,fn)=>{const b=E('button',label);b.type='button';b.className=label.includes('削除')?'btn-danger':/保存|提出済み|訂正/.test(label)?'btn-green':/ダウンロード|確認|読み込|更新|追加/.test(label)?'btn-blue':'btn-outline';b.onclick=fn;return b};const A=(...buttons)=>{const n=E('div');n.className='entry-actions';n.append(...buttons);return n};
 const I=(type,value)=>{const n=E('input');n.type=type;if(value!==undefined)n.value=value;return n};
 const L=(label,n)=>{const l=E('label',label);l.append(n);return l};
 const S=(choices)=>{const s=E('select');for(const [value,label] of choices){const o=E('option',label);o.value=value;s.append(o)}return s};
 const root=E('section');root.className='form';const title=E('h2','Excel申込書作成'),status=E('p'),year=I('number',Number(tournament.eventDate.slice(0,4))),file=I('file'),mapping=E('div'),preview=E('div');file.accept='.xlsx,.xls';year.min='1900';year.max='9999';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 let snapshot=null,template=null,rows=[],closed=false,loadEpoch=0,approvedPlan=null,exporting=false,originalBytes=null,originalRef=null,selectedOriginal=null,loadingOriginals=false,registeredPlan=null,registrationVersion=null;
 function say(text,error=false){status.className='stage-system-message stage-system-message--'+(error?'error':text.includes('読み込んでいます')?'processing':/保存しました|作成しました|読み込みました|訂正しました/.test(text)?'success':'neutral');status.textContent=text;status.dataset.skyTransient=status.classList.contains('stage-system-message--success')?'true':'false';}
 const ask=(title,message,action='実行する')=>window.SMD1UIConfirm?.ask({owner:root,inlineOwner:true,title,message,action})??Promise.resolve(false);
 function resetPreview(){approvedPlan=null;preview.replaceChildren();download.disabled=true;saveMapping.disabled=true;if(save){sharedSave.disabled=true;archiveSave.disabled=true;}}
 const close=B('✕ 閉じる',()=>{closed=true;loadEpoch++;root.remove();});
 const refresh=B('承認済み情報・原本を読み込む',async()=>{
  const epoch=++loadEpoch;refresh.disabled=true;sharedLoad.disabled=true;resetPreview();mapping.replaceChildren();rows=[];addMapping.disabled=addManual.disabled=review.disabled=restoreMapping.disabled=true;snapshot=template=originalBytes=originalRef=null;registeredPlan=null;registrationVersion=null;if(save)originalSave.disabled=true;
  try{if(!file.files?.[0]&&!selectedOriginal&&save){say('保存済み原本を読み込んでいます…');const r=await call('document-read',{mode:'original-list',tournamentId:tournament.tournamentId});if(closed||epoch!==loadEpoch||!root.isConnected)return;const c=r.originals?.[0];if(c){const bytes=await readArchiveBytes('original',c);if(closed||epoch!==loadEpoch||!root.isConnected)return;selectedOriginal={bytes,version:c.version,contentHash:c.contentHash};originalState.textContent='保存原本 第'+c.version+'版を選択中';}}if(!file.files?.[0]&&!selectedOriginal){advanced.open=true;throw Error('協会のExcel申込書を選択してください。');}const y=Number(year.value);if(!Number.isSafeInteger(y)||y<1900||y>9999)throw Error('協会登録年度を確認してください。');say('申込書を読み込んでいます…');const picked=selectedOriginal,bytes=picked?picked.bytes:new Uint8Array(await file.files[0].arrayBuffer()),t=await openTemplate(bytes),s=await call('export',{tournamentId:tournament.tournamentId,associationYear:y});if(closed||!root.isConnected||epoch!==loadEpoch)return;
   template=t;snapshot=s;originalBytes=bytes;originalRef=picked?{version:picked.version,contentHash:picked.contentHash}:null;if(save)originalSave.disabled=!!originalRef;const d=E('details'),sum=E('summary','原本のシート・セル位置を確認');d.append(sum);for(const sh of templateSummary(t)){d.append(E('h3',sh.name+(sh.hidden?'（非表示）':sh.protected?'（保護）':'')),E('p','空欄の候補：'+sh.blankCount+'セル'));for(const c of sh.cells)d.append(E('p',c.ref+'：'+c.text));}mapping.append(d);
   let restored=null,warning='',manualOrderRequired=false;
   if(save){const registration=await call('document-read',{mode:'registration-layout',tournamentId:tournament.tournamentId});if(closed||epoch!==loadEpoch||!root.isConnected)return;if(registration.settings){if(tournament.version!==undefined&&s.version!==tournament.version)throw Error('大会設定が更新されました。大会一覧を更新してから再読み込みしてください。');registrationVersion=registration.version;mapping.append(B('大会の転記設定を修正',()=>editRegistered(t,bytes,registration,s.version)));const prepared=await prepareRegisteredEntryExport(t,bytes,tournament.categories,s,registration.settings);if(closed||epoch!==loadEpoch||!root.isConnected)return;registeredPlan=prepared;template=prepared.template;restored=[...prepared.mappings,...prepared.common];if(registration.settings.order==='manual'){manualOrderRequired=true;const orderBox=E('section'),list=E('div'),saveOrder=B('記載順を反映',async()=>{if(closed||exporting||epoch!==loadEpoch)return;resetPreview();review.disabled=true;saveOrder.disabled=true;for(const b of list.querySelectorAll('button'))b.disabled=true;try{const next=await prepareRegisteredEntryExport(t,bytes,tournament.categories,s,registration.settings,ordered.map(a=>a.applicationId));if(closed||epoch!==loadEpoch)return;registeredPlan=next;template=next.template;say('記載順を反映しました。出力前に内容を確認してください。');review.disabled=false;}catch(e){say(e.message,true);}finally{saveOrder.disabled=false;renderOrder();}}),ordered=[...s.applications];const renderOrder=()=>{list.replaceChildren();for(const [i,a] of ordered.entries()){const row=E('div');row.className='row';const up=B('↑',()=>move(-1)),down=B('↓',()=>move(1));const move=delta=>{let j=i+delta;while(j>=0&&j<ordered.length&&ordered[j].categoryId!==a.categoryId)j+=delta;if(j<0||j>=ordered.length)return;[ordered[i],ordered[j]]=[ordered[j],ordered[i]];resetPreview();review.disabled=true;renderOrder();};up.disabled=!ordered.slice(0,i).some(x=>x.categoryId===a.categoryId);down.disabled=!ordered.slice(i+1).some(x=>x.categoryId===a.categoryId);row.append(E('p',a.category+' ／ '+(a.rank??'')+' '+a.players.map(p=>p.name).join('・')),A(up,down));list.append(row);}};orderBox.append(E('h3','記載順を確認・変更'),E('p','同じ種目の中で並べ替え、記載順を反映してください。'),list,saveOrder);renderOrder();mapping.append(orderBox);}mapping.append(E('p',prepared.parts?'⚠️ '+prepared.splitReason+'（'+prepared.parts.length+'ファイル）':prepared.expanded?'登録済みの転記設定に基づいて不足枠を拡張しました。':'大会登録時の転記設定を読み込みました。'));}}
   if(save&&!registeredPlan){try{const x=await call('document-read',{mode:'layout',templateHash:await sha(enc.encode(templateIdentity(t)))});if(closed||epoch!==loadEpoch||!root.isConnected)return;if(x.settings)restored=restoreMappings(t,s,x.settings);}catch{warning='共有設定を照合できません。手動で確認してください。';}}
   if(!restored&&!warning){try{const raw=localStorage.getItem(mappingKey(t));if(raw){if(raw.length>64000)throw Error();restored=restoreMappings(t,s,JSON.parse(raw));}}catch{ /* local storage may be unavailable; do not require it */ }}
   if(closed||epoch!==loadEpoch||!root.isConnected)return;
   const suggested=restored?null:suggestEntryMappings(t,s);const chosen=restored??suggested.mappings;
   for(const m of chosen)addRow(m.source==='manual',m);
   const candidates=registeredPlan?[]:nameCellCandidates(t);if(candidates.length){const detail=E('details');detail.append(E('summary','氏名入力先の候補（確認が必要）'));for(const c of candidates)detail.append(E('p',c.sheet+' '+c.header+'（'+c.label+'） → '+c.cell));mapping.append(detail);}
   if(suggested?.warnings.length)for(const w of suggested.warnings)mapping.append(E('p','⚠️ '+w));
   const check=registeredPlan?.parts?{errors:[]}:planExport(template,registeredPlan?.snapshot??s,rows.map(r=>r.read()));advanced.open=!!(registeredPlan?.parts||warning||check.errors.length||suggested?.warnings.length);if(warning)mapping.append(E('p',warning));
   restoreMapping.disabled=!!registeredPlan;if(save)sharedLoad.disabled=!!registeredPlan;addMapping.disabled=addManual.disabled=!!registeredPlan;review.disabled=manualOrderRequired;
   say('承認済み '+s.applications.length+'組。'+(registeredPlan?(registeredPlan.expanded?'登録済み設定で入力枠を拡張しました。':'登録済み転記設定を読み込みました。'):restored?'保存した入力設定を読み込みました。':chosen.length?'入力候補を設定しました。':'入力先を確認してください。')+' 出力前に内容・不足項目を確認してください。');if(s.warnings.length)mapping.append(E('p','⚠️ 退会済み・情報不足の選手がいます。申請内容を確認してください。'));
  }catch(e){if(!closed&&root.isConnected&&epoch===loadEpoch)say(e.code?'申請情報を取得できませんでした。':e.message||'原本を読み込めませんでした。',true)}finally{if(!closed&&root.isConnected&&epoch===loadEpoch)refresh.disabled=false;}
 });
 // Use the original, not the expanded export copy, and re-confirm all anchors.
 async function editRegistered(t,bytes,registration,tournamentVersion){
  if(!save||!canWrite()||closed||exporting||loadingOriginals||!bytes||!Number.isSafeInteger(tournamentVersion))return;
  const epoch=++loadEpoch;resetPreview();rows=[];registeredPlan=null;registrationVersion=null;mapping.replaceChildren();addMapping.disabled=addManual.disabled=review.disabled=restoreMapping.disabled=sharedLoad.disabled=true;advanced.open=true;
  const edit=E('section');edit.append(E('h3','大会の転記設定を修正'),E('p','過去版は保持します。現在の原本・種目の入力位置を確認してください。'));mapping.append(edit);
  const hash=await sha(bytes);if(closed||epoch!==loadEpoch||!edit.isConnected)return;const settings=registration.settings,seed=settings.templateHash===hash?settings:null;
  const editor=mountRegistrationMappingEditor(edit,t,tournament.categories,seed),note=E('p');note.setAttribute('role','status');const check=B('架空Excelを検証',async()=>{try{const v=editor.read();if(v.errors.length||!v.confirmed)throw Error('転記設定を確認してください。');const sig=JSON.stringify([v.rows,v.common,v.blocks??null,v.order]);for(const [,counts] of registrationScenarios(tournament.categories,v.rows,v.blocks??null))await previewRegistrationExport(t,tournament.categories,v.rows,v.common,counts,v.blocks??null);if(closed||epoch!==loadEpoch||!edit.isConnected)return;confirmed=sig;note.textContent='架空Excelの転記を検証しました。';}catch(e){confirmed=null;note.textContent=e.message;}});let confirmed=null;
  const apply=B('転記設定を保存',async()=>{if(exporting||!canWrite()||closed||epoch!==loadEpoch||!edit.isConnected)return;const v=editor.read(),sig=JSON.stringify([v.rows,v.common,v.blocks??null,v.order]);if(v.errors.length||!v.confirmed||confirmed!==sig){note.textContent='変更後の転記設定を確認し、架空Excelを検証してください。';return;}if(!await ask('大会の転記設定を保存','大会の転記設定を新しい版として保存しますか？ 過去の提出用ファイルは変更しません。','保存')||closed||epoch!==loadEpoch||!canWrite())return;const after=editor.read();if(!after.confirmed||after.errors.length||JSON.stringify([after.rows,after.common,after.blocks??null,after.order])!==sig)return;exporting=true;apply.disabled=true;try{await save({mode:'registration-layout',expectedVersion:registration.version,tournamentId:tournament.tournamentId,tournamentVersion,reviewed:true,layout:{version:v.version??1,templateHash:hash,rows:v.rows,common:v.common,order:v.order??'application',...(v.blocks?{blocks:v.blocks}:{})},...(tournament.documentUploadV1===true?{templateBlob:new Blob([bytes])}:{templateBase64:encode(bytes)})},async()=>{if(closed||epoch!==loadEpoch)return;await refresh.onclick();});}catch(e){if(!closed)note.textContent='転記設定を保存できませんでした。大会一覧・原本・設定版を更新して確認してください。';}finally{exporting=false;apply.disabled=false;}});edit.append(note,A(check,apply));
 }
 const workingSnapshot=()=>registeredPlan?.snapshot??snapshot;
 function addRow(manual,initial=null){if(!template||!snapshot)return;resetPreview();const box=E('fieldset'),sheet=S([...template.sheets.values()].filter(s=>!s.hidden&&!s.protected).map(s=>[s.name,s.name])),cell=I('text',''),cat=S([...new Map(workingSnapshot().applications.map(a=>[a.categoryId,a.category]))]),source=S([]),step=I('number',1),capacity=I('number',1),required=I('checkbox'),value=I('text','');required.checked=true;cell.placeholder='例：F17';cell.maxLength=10;step.min=capacity.min='1';capacity.value=String(workingSnapshot().applications.filter(a=>a.categoryId===cat.value).length||1);
  function setSources(){source.replaceChildren(...sourceOptions(workingSnapshot(),cat.value).map(([k,label])=>{const o=E('option',label);o.value=k;return o}));const name=sourceOptions(workingSnapshot(),cat.value).find(([k])=>k==='player|1|name');if(name)source.value=name[0];resetPreview()}
  cat.onchange=setSources;if(initial?.categoryId)cat.value=initial.categoryId;setSources();if(initial){sheet.value=initial.sheet;cell.value=initial.cell;if(manual)value.value=registeredPlan?initial.value??'':'';else{source.value=initial.source;step.value=initial.step;capacity.value=initial.capacity;required.checked=initial.required;}}const row={box,read:()=>manual?{sheet:sheet.value,cell:cell.value.trim().toUpperCase(),source:'manual',value:value.value}:{categoryId:cat.value,source:source.value,sheet:sheet.value,cell:cell.value.trim().toUpperCase(),step:Number(step.value),capacity:Number(capacity.value),required:required.checked}};rows.push(row);
  box.append(E('legend',manual?'共通・手入力項目':'繰り返し入力項目'),...(manual?[L('入力する値（例：クラブ名・連絡先）',value)]:[L('種目',cat),L('入力する情報',source)]),L('入力先シート',sheet),L('最初のセル',cell),...(manual?[]:[L('1組ごとの行間隔（トリダブは例：3）',step),L('用紙の入力枠数',capacity),L('必須項目',required)]),B('この設定を削除',()=>{rows=rows.filter(r=>r!==row);box.remove();resetPreview()}));if(registeredPlan){for(const control of box.querySelectorAll('input,select,button'))if(!manual||control!==value)control.disabled=true;if(manual)value.placeholder={clubName:'クラブ名',contactName:'連絡責任者名',phone:'電話番号'}[initial?.key]??'入力値';}box.addEventListener('input',resetPreview);box.addEventListener('change',resetPreview);mapping.append(box);
 }
 const addMapping=B('＋ 入力項目追加',()=>addRow(false)),addManual=B('＋ 共通項目追加',()=>addRow(true)),review=B('入力先・不足項目を確認',()=>{resetPreview();try{const settings=rows.map(r=>r.read()),p=registeredPlan?.parts?combinePartPlans(template,registeredPlan.parts,settings):planExport(template,workingSnapshot(),settings);preview.append(E('h3',p.errors.length?'確認が必要な項目':'出力プレビュー'));if(registeredPlan?.parts)preview.append(E('p','⚠️ '+registeredPlan.splitReason+' 全'+registeredPlan.parts.length+'ファイル。分割ZIPは全ファイルを1版として一括保存できます。')); for(const error of p.errors.slice(0,100))preview.append(E('p','⚠️ '+error));if(!p.errors.length){for(const a of (registeredPlan?.parts?registeredPlan.parts.flatMap(p=>p.snapshot.applications):workingSnapshot().applications)){const row=E('article');row.append(E('h3',a.category+(a.rank?'・'+a.rank:'')),E('p',a.players.map(x=>x.name??'氏名未設定').join('、')));preview.append(row);}preview.append(E('p','Excelを開いて必要項目・印刷内容を確認してください。'));}const cells=E('details');cells.append(E('summary','入力位置と入力値の詳細（'+p.writes.length+'セル）'));for(const w of p.writes.slice(0,300))cells.append(E('p',w.sheet+'!'+w.ref+'：'+w.value));if(p.writes.length>300)cells.append(E('p','全'+p.writes.length+'セル（先頭300セルを表示）'));preview.append(cells);if(!p.errors.length){approvedPlan=settings;download.disabled=false;saveMapping.disabled=!!registeredPlan;if(save){sharedSave.disabled=!!registeredPlan;archiveSave.disabled=false;}say('入力位置と値を確認し、原本コピーを作成してください。');}else say('不足や重複を修正してください。',true);}catch(e){say(e.message,true)}});
 const saveMapping=B('入力設定をこの端末に保存',()=>{if(registeredPlan||!approvedPlan||!template||!snapshot)return;try{const settings=reusableMappings(template,snapshot,approvedPlan),raw=JSON.stringify(settings);if(raw.length>64000)throw Error('保存設定が大きすぎます。');localStorage.setItem(mappingKey(template),raw);say('入力位置だけを保存しました。選手・手入力の値は保存していません。')}catch(e){say(e.message||'設定を保存できませんでした。',true)}});
 const restoreMapping=B('保存した入力設定を読み込む',async()=>{if(registeredPlan||!template||!snapshot)return;try{const raw=localStorage.getItem(mappingKey(template));if(!raw||raw.length>64000)throw Error('この原本の保存設定がありません。');const t=template,s=snapshot,epoch=loadEpoch,settings=restoreMappings(t,s,JSON.parse(raw));if(rows.length&&!await ask('入力設定の置き換え','現在の入力設定を置き換えますか？','置き換える'))return;if(closed||!root.isConnected||t!==template||s!==snapshot||epoch!==loadEpoch)return;for(const r of rows)r.box.remove();rows=[];resetPreview();for(const m of settings)addRow(m.source==='manual',m);say('設定を読み込みました。共通項目は再入力し、入力先・年度を確認してください。')}catch(e){say(e.message||'設定を読み込めませんでした。',true)}});
 const stable=s=>JSON.stringify({...s,generatedAt:null});
 const checkRegistrationVersion=async()=>{if(registrationVersion===null)return;const r=await call('document-read',{mode:'registration-layout',tournamentId:tournament.tournamentId});if(r.version!==registrationVersion){resetPreview();throw Error('大会の転記設定が更新されました。再読み込みしてください。');}};
 const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 async function readArchiveBytes(mode,c){
  if(tournament.documentUploadV1===true){const blob=await globalThis.SMD1TournamentEntryTransfer.download(call,{mode,tournamentId:tournament.tournamentId,version:c.version},{expectedHash:c.contentHash,expectedSize:c.sizeBytes,...(mode==='copy'?{expectedSplitCount:c.splitCount??null}:{})});return new Uint8Array(await blob.arrayBuffer());}
  const x=await call('document-read',{mode,tournamentId:tournament.tournamentId,version:c.version});const bytes=Uint8Array.from(atob(x.fileBase64),v=>v.charCodeAt(0));if(bytes.length!==x.sizeBytes||await sha(bytes)!==x.contentHash||x.contentHash!==c.contentHash||mode==='copy'&&x.splitCount!==c.splitCount)throw Error('保存済み原本を照合できませんでした。');return bytes;
 }
 const encode=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)};
 const retrieve=(bytes,name)=>{const url=URL.createObjectURL(new Blob([bytes],{type:name.endsWith('.zip')?'application/zip':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=E('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);};
 const originals=E('div'),originalState=E('p','端末の原本を選択するか、保存済み原本を読み込んでください。');
 const originalList=B('保存済み原本',async()=>{
  if(!save||closed||loadingOriginals||exporting)return;loadingOriginals=true;originalList.disabled=true;originals.replaceChildren();
  try{const r=await call('document-read',{mode:'original-list',tournamentId:tournament.tournamentId});if(closed||!root.isConnected)return;originals.append(E('h3','保存済みExcel原本'));if(!r.originals.length)originals.append(E('p','保存済み原本はありません。'));for(const c of r.originals){const row=E('div'),load=B('原本 第'+c.version+'版を読み込む',async()=>{
   if(closed||exporting||loadingOriginals)return;const epoch=++loadEpoch;loadingOriginals=true;load.disabled=originalList.disabled=true;
   try{const bytes=await readArchiveBytes('original',c);if(closed||!root.isConnected||epoch!==loadEpoch)return;
    if(rows.length&&!await ask('原本の変更','現在の入力設定を閉じ、保存済み原本を読み込みますか？','読み込む'))return;if(closed||epoch!==loadEpoch||!root.isConnected)return;file.value='';selectedOriginal={bytes,version:c.version,contentHash:c.contentHash};originalState.textContent='保存原本 第'+c.version+'版を選択中';await refresh.onclick();
   }catch(e){if(!closed)say(e.code?'保存済み原本を取得できませんでした。':e.message,true)}finally{loadingOriginals=false;load.disabled=originalList.disabled=false;}});row.append(E('p','原本 第'+c.version+'版 ／ '+c.createdAt),load);originals.append(row)}}catch{say('保存済み原本の一覧を取得できませんでした。',true)}finally{loadingOriginals=false;originalList.disabled=false;}
 });
 const originalSave=B('選択した原本を保存',async()=>{
  if(!save||!canWrite()||!originalBytes||!template||exporting||loadingOriginals)return;const bytes=originalBytes,epoch=loadEpoch,valid=()=>!closed&&root.isConnected&&epoch===loadEpoch&&originalBytes===bytes&&canWrite();exporting=true;originalSave.disabled=true;
  try{if(bytes.length>524288*capacity)throw Error('原本の保存上限'+capacityLabel+'を超えました。端末の原本を使用してください。');const h=await sha(bytes),r=await call('document-read',{mode:'original-list',tournamentId:tournament.tournamentId});if(!valid())return;const prior=r.originals[0];if(prior?.contentHash===h){originalRef={version:prior.version,contentHash:h};originalState.textContent='保存原本 第'+prior.version+'版と一致';say('同じ原本は保存済みです。');return;}
   const version=(prior?.version??0)+1;if(!await ask('Excel原本の保存','Excel原本を第'+version+'版として管理者専用領域に保存しますか？ 過去版は上書きしません。','保存')||!valid())return;
   await save({mode:'original',expectedVersion:version-1,tournamentId:tournament.tournamentId,...(tournament.documentUploadV1===true?{fileBlob:new Blob([bytes])}:{fileBase64:encode(bytes)})},async()=>{if(closed||epoch!==loadEpoch||originalBytes!==bytes)return;originalRef={version,contentHash:h};originalState.textContent='保存原本 第'+version+'版';say('Excel原本を保存しました。');});
  }catch(e){if(!closed)say(e.code?'原本を保存できませんでした。':e.message,true)}finally{exporting=false;originalSave.disabled=!originalBytes||!!originalRef;}
 });originalSave.disabled=true;
 const copies=E('div');let loadingCopies=false;
 async function refreshCopies(){if(!save||closed||loadingCopies)return;loadingCopies=true;archiveList.disabled=true;copies.replaceChildren();try{
  const r=await call('document-read',{mode:'list',tournamentId:tournament.tournamentId});if(closed||!root.isConnected)return;copies.append(E('h3','保存済みの提出用ファイル'));if(!r.copies.length)copies.append(E('p','保存済みのファイルはありません。'));
  const latest=r.copies[0],sent=r.copies.find(c=>c.version===r.latestSubmittedVersion);if(latest){const label=!sent?'協会への提出記録なし':sent.comparison==='changed'?'⚠️ 提出後に承認情報・原本・転記設定のいずれかが変更されました。再出力・再提出を確認してください。':sent.comparison==='unknown'?'⚠️ 提出版と現在の情報を照合できません。確認してください。':latest.version>sent.version?'新しい出力版があります。再提出の要否を確認してください。':'最新の提出記録：第'+sent.version+'版';copies.append(E('p',label));if(latest.comparison==='changed')copies.append(E('p','⚠️ 最新出力版と現在の情報が異なります。再出力してください。'));else if(latest.comparison==='unknown')copies.append(E('p','⚠️ 最新出力版と現在の情報を照合できません。確認してください。'));}
  for(const c of r.copies){const row=E('div');row.append(E('p','第'+c.version+'版 ／ '+c.createdAt+' ／ '+c.applicationCount+'組'+(c.splitCount?' ／ 分割'+c.splitCount+'ファイル（ZIP）':'')+' ／ '+(c.submittedAt?'提出記録：'+c.submittedAt:c.correctedAt?'提出記録を訂正済み':'提出記録なし')+' ／ '+(c.originalVersion?'原本 第'+c.originalVersion+'版':'原本版未記録')),B('第'+c.version+'版をダウンロード',async()=>{try{const bytes=await readArchiveBytes('copy',c);if(closed||!root.isConnected)return;retrieve(bytes,'大会申込書-'+tournament.eventDate+'-v'+c.version+(c.splitCount?'-分割.zip':'.xlsx'));}catch{say('保存したファイルを確認できませんでした。',true)}}));
   if(!c.submittedAt&&c.version>r.latestSubmittedVersion){const mark=B('第'+c.version+'版を提出済みとして記録',async()=>{if(!canWrite()||exporting||loadingCopies||closed||!row.isConnected)return;if(!await ask('提出済みの記録','協会へ実際に提出したファイルが第'+c.version+'版であることを確認してください。'+(c.splitCount?' ZIP内の全'+c.splitCount+'ファイルを提出済みの場合だけ記録してください。':'')+(c.comparison==='changed'?' 現在の情報とは異なる版です。':'')+' この操作で協会へ送信することはありません。','記録する')||!canWrite()||exporting||loadingCopies||closed||!row.isConnected)return;exporting=true;mark.disabled=true;try{await save({mode:'submitted',expectedVersion:r.submissionRevision,tournamentId:tournament.tournamentId,copyVersion:c.version,contentHash:c.contentHash,...(c.splitCount?{allPartsSubmitted:c.splitCount}:{})},async()=>{if(closed)return;say('提出済みとして保存しました。');await refreshCopies();});}catch{if(!closed)say('提出記録を保存できませんでした。',true)}finally{exporting=false;mark.disabled=false;}});row.append(mark);}
   if(c.submittedAt){const detail=E('details'),reason=E('input');reason.type='text';reason.maxLength=300;reason.placeholder='例：提出した版を誤って記録';const correct=B('提出記録を訂正',async()=>{if(!canWrite()||exporting||loadingCopies||closed||!row.isConnected)return;if(!reason.value.trim()){say('訂正理由を入力してください。',true);return;}if(!await ask('提出記録の訂正','第'+c.version+'版の提出済み記録を訂正します。ファイルや過去の記録は削除せず、協会への連絡も行いません。よろしいですか？','訂正する')||!canWrite()||exporting||loadingCopies||closed||!row.isConnected||!reason.value.trim())return;exporting=true;correct.disabled=true;try{await save({mode:'submission-correction',expectedVersion:r.submissionRevision,tournamentId:tournament.tournamentId,copyVersion:c.version,contentHash:c.contentHash,reason:reason.value.trim()},async()=>{if(closed)return;say('提出記録を訂正しました。');await refreshCopies();});}catch{if(!closed)say('提出記録を訂正できませんでした。更新して確認してください。',true)}finally{exporting=false;correct.disabled=false;}});detail.append(E('summary','第'+c.version+'版の提出記録を訂正'),L('訂正理由',reason),correct);row.append(detail);}
   copies.append(row)}
  if(r.submissionHistory?.length){const d=E('details');d.append(E('summary','提出・訂正履歴'));for(const h of r.submissionHistory)d.append(E('p','第'+h.copyVersion+'版 ／ '+(h.action==='submitted'?'提出記録':'訂正：'+h.reason)+' ／ '+h.at));copies.append(d);}

 }catch{say('保存済みファイルの一覧を取得できませんでした。',true)}finally{loadingCopies=false;archiveList.disabled=false;}}
 const archiveList=B('保存済み提出用ファイル',refreshCopies);
 const sharedLoad=B('共有設定を読み込む',async()=>{if(registeredPlan||!template||!snapshot||exporting)return;const t=template,s=snapshot,epoch=loadEpoch;sharedLoad.disabled=true;try{const x=await call('document-read',{mode:'layout',templateHash:await sha(enc.encode(templateIdentity(t)))});if(closed||epoch!==loadEpoch||t!==template||s!==snapshot)return;if(!x.settings)throw Error('この原本の共有設定はありません。');const settings=restoreMappings(t,s,x.settings);if(rows.length&&!await ask('入力設定の置き換え','現在の入力設定を置き換えますか？','置き換える'))return;if(closed||epoch!==loadEpoch||t!==template||s!==snapshot)return;for(const r of rows)r.box.remove();rows=[];resetPreview();for(const m of settings)addRow(m.source==='manual',m);say('共有設定を読み込みました。共通項目は再入力し、入力先・年度を確認してください。')}catch(e){say(e.code?'共有設定を取得できませんでした。':e.message,true)}finally{sharedLoad.disabled=!template;}});
 const sharedSave=B('共有設定に保存',async()=>{if(registeredPlan||!save||!canWrite()||!approvedPlan||exporting)return;const t=template,s=snapshot,plan=approvedPlan;exporting=true;sharedSave.disabled=true;try{const settings=reusableMappings(t,s,plan),key=await sha(enc.encode(settings.identity)),prior=await call('document-read',{mode:'layout',templateHash:key});if(closed||!root.isConnected||plan!==approvedPlan||!canWrite())return;if(!await ask('入力設定の共有','入力位置のみを共有設定の第'+(prior.version+1)+'版として保存しますか？','保存')||closed||!root.isConnected||plan!==approvedPlan||!canWrite())return;await save({mode:'layout',expectedVersion:prior.version,settings},()=>{say('共有設定を保存しました。選手・手入力値は保存していません。')});}catch{say('共有設定を保存できませんでした。',true)}finally{exporting=false;sharedSave.disabled=!approvedPlan;}});
 async function createPreparedBytes(t,s,plan,parts){if(!parts)return createSubmission(t,s,plan);const files=[];for(let i=0;i<parts.length;i++){const p=parts[i];files.push({name:'entry-'+(i+1)+'.xlsx',data:await createSubmission(t,p.snapshot,[...p.mappings,...plan])});}return packSubmissionParts(files);}
 const archiveSave=B('提出用ファイルを保存',async()=>{if(!save||!canWrite()||!approvedPlan||exporting)return;const t=template,s=snapshot,plan=approvedPlan,ref=originalRef,valid=()=>!closed&&root.isConnected&&plan===approvedPlan&&t===template&&s===snapshot&&canWrite();exporting=true;archiveSave.disabled=true;try{const fresh=await call('export',{tournamentId:tournament.tournamentId,associationYear:s.associationYear});if(!valid())return;if(stable(fresh)!==stable(s)){resetPreview();throw Error('申請・利用者情報が更新されました。再読み込みしてください。')}await checkRegistrationVersion();if(!valid())return;const parts=registeredPlan?.parts,bytes=await createPreparedBytes(t,workingSnapshot(),plan,parts);if(!valid())return;if(bytes.length>524288*capacity)throw Error('保存上限'+capacityLabel+'を超えました。端末へのダウンロードは可能です。');const prior=await call('document-read',{mode:'list',tournamentId:tournament.tournamentId}),version=prior.copies[0]?.version??0,snapshotHash=await sha(enc.encode(stable(Object.fromEntries(Object.entries(s).filter(([k])=>k!=='applicationOrder'))))),splitTemplateHash=parts?await sha(originalBytes):null;if(!valid())return;if(!await ask('提出用ファイルの保存','個人情報を含む提出用ファイルを第'+(version+1)+'版として管理者専用領域に保存しますか？'+(parts?' 分割ZIP内の全'+parts.length+'ファイルを一括保存します。':'')+(ref?'':' 原本の保存版は未記録です。')+' 協会には送信しません。','保存')||!valid())return;await save({mode:'copy',expectedVersion:version,tournamentId:tournament.tournamentId,associationYear:s.associationYear,snapshotHash,...(tournament.documentUploadV1===true?{fileBlob:new Blob([bytes])}:{fileBase64:encode(bytes)}),...(parts?{splitCount:parts.length,splitTemplateHash}:{}),...(registrationVersion!==null?{registrationVersion}:{}),...(ref?{originalVersion:ref.version,originalHash:ref.contentHash}:{})},async()=>{say('提出用ファイルを保存しました。協会への提出は管理者が行ってください。');await refreshCopies();});}catch(e){if(!closed)say(e.code?'保存用の情報を確認できませんでした。':e.message,true)}finally{exporting=false;archiveSave.disabled=!approvedPlan;}});
 sharedLoad.disabled=sharedSave.disabled=archiveSave.disabled=true;

 const download=B('Excelをダウンロード',async()=>{if(!approvedPlan||exporting)return;const plan=approvedPlan,original=template,source=snapshot,valid=()=>!closed&&root.isConnected&&plan===approvedPlan&&original===template&&source===snapshot;exporting=true;download.disabled=true;try{const fresh=await call('export',{tournamentId:tournament.tournamentId,associationYear:source.associationYear});if(!valid())return;if(stable(fresh)!==stable(source)){resetPreview();throw Error('申請・利用者情報が更新されました。再読み込みしてください。')}await checkRegistrationVersion();if(!valid())return;const split=registeredPlan?.parts;if(split&&!await ask('分割出力の確認',registeredPlan.splitReason+' 全'+split.length+'ファイルをZIPで出力します。全ファイルを確認し、管理者が提出してください。提出済み記録は更新されません。','分割出力'))return;if(!valid())return;const bytes=await createPreparedBytes(original,workingSnapshot(),plan,split);if(!valid())return;if(split){const after=await call('export',{tournamentId:tournament.tournamentId,associationYear:source.associationYear});if(!valid())return;if(stable(after)!==stable(source)){resetPreview();throw Error('申請情報が更新されました。再読み込みしてください。');}await checkRegistrationVersion();}if(!valid())return;const blob=new Blob([bytes],{type:split?'application/zip':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),a=E('a');a.href=url;a.download='大会申込書-'+tournament.eventDate+(split?'-分割.zip':'.xlsx');a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);say(split?'分割ZIPを作成しました。全ファイルを確認して提出してください。提出済み記録は変更していません。':'原本コピーを作成しました。Excelで内容・印刷を確認後、管理者が提出してください。');}catch(e){if(!closed)say(e.code?'最新の申請情報を確認できませんでした。':e.message,true)}finally{exporting=false;download.disabled=!approvedPlan;}});
 const invalidateOriginal=()=>{sharedLoad.disabled=true;loadEpoch++;snapshot=template=originalBytes=originalRef=null;registeredPlan=null;registrationVersion=null;originalSave.disabled=true;rows=[];mapping.replaceChildren();resetPreview();refresh.disabled=false;addMapping.disabled=addManual.disabled=review.disabled=restoreMapping.disabled=true;say('変更した原本・年度を読み込んでください。');};year.oninput=invalidateOriginal;file.onchange=()=>{selectedOriginal=null;originalState.textContent='端末の原本を選択中';invalidateOriginal();};
 addMapping.disabled=addManual.disabled=review.disabled=download.disabled=saveMapping.disabled=restoreMapping.disabled=true;const header=E('div');header.className='entry-heading';header.append(title,close);const advanced=E('details');advanced.open=!save;advanced.append(E('summary','詳細設定・原本の変更・入力位置の補正'),L('協会登録年度',year),L('Excel原本',file),...(save?[originalState,A(originalList,originalSave),originals]:[]),mapping,A(addMapping,addManual),A(restoreMapping,...(save?[sharedLoad]:[])),A(saveMapping,...(save?[sharedSave]:[])));const region=E('div');region.className='stage-message-region';region.append(status);root.append(header,region,E('p','承認済みの選手情報を申込書に入力します。内容を確認してダウンロードしてください。協会への提出は自動で行いません。'),A(refresh),advanced,A(review),preview,A(download,...(save?[archiveSave]:[])),...(save?[A(archiveList),copies]:[]));parent.querySelectorAll(':scope > .form').forEach(n=>n.remove());parent.append(root);root.scrollIntoView({block:'start'});
}
// Registration uses category definitions, not actual approved applicants. The
// synthetic data below is never sent to an API or used in the live export.
export function registrationSample(categories,counts={}){
 const sample=f=>f.type==='choice'?f.choices?.[0]??null:f.type==='number'?30:f.type==='date'?'2000-01-01':'架空';
 return {applications:categories.flatMap(c=>Array.from({length:counts[c.id]??1},(_,i)=>({applicationId:`sample-${c.id}-${i}`,categoryId:c.id,category:c.name,rank:c.ranks?.[0]??null,eventDate:'2027-01-01',venue:'架空会場',teamFields:Object.fromEntries((c.fields??[]).filter(f=>f.scope==='team').map(f=>[f.id,sample(f)])),teamLabels:Object.fromEntries((c.fields??[]).filter(f=>f.scope==='team').map(f=>[f.id,f.label])),playerLabels:Object.fromEntries((c.fields??[]).filter(f=>f.scope==='player').map(f=>[f.id,f.label])),players:Array.from({length:c.playerCount},(_,j)=>({slot:j+1,name:`架空選手${i+1}-${j+1}`,kana:'カクウ',affiliation:'架空クラブ',age:30+j,birthDate:'2000-01-01',gender:c.genderRule==='female'?'female':c.genderRule==='mixed_pair'?j===0?'male':'female':c.genderRule==='trio_2m1f'?j<2?'male':'female':c.genderRule==='trio_1m2f'?j===0?'male':'female':'male',associationStatus:'registered',fields:Object.fromEntries((c.fields??[]).filter(f=>f.scope==='player').map(f=>[f.id,f.id===tkaId?['A','T','K'][j]:sample(f)]))}))})))};
}
export function registrationMappingCandidates(template,categories){
 const layout=inspectEntryRegistrationLayout(template,categories),snapshot=registrationSample(categories),norm=v=>String(v??'').normalize('NFKC').replace(/\s+/g,'');
 const rows=layout.regions.flatMap(r=>{const c=categories.find(c=>c.id===r.categoryId),available=sourceOptions(snapshot,c.id);return r.fields.flatMap(f=>f.positions.map(p=>{
  let source=null,required=false;const builtin=['name','kana','age','affiliation','birthDate'].includes(f.key);
  if(f.key==='rank'){source='entry|rank';required=true;}else if(builtin){source=(p.role?'role|'+p.role:'player|'+(p.offset+1))+'|'+f.key;required=f.key==='name';}
  else{const matching=(c.fields??[]).filter(d=>norm(d.label)===norm(f.label)&&d.scope===f.scope);if(matching.length===1){const d=matching[0];source=f.scope==='team'?'team|'+d.id:(p.role?'role-field|'+p.role:'field|'+(p.offset+1))+'|'+d.id;required=d.required;}}
  if(!available.some(([key])=>key===source))source=null;
  return {sheet:r.sheet,cell:p.cell,categoryId:c.id,source:source??'',step:r.step,capacity:r.capacity,required,label:f.label,needsReview:f.requiresReview||!source};
 }));});return {layout,rows,snapshot};
}
// Validate every repeated destination, even with zero actual applications. A
// cell correction must be within the same recognized category region. No
// unrecognized/fixed/formula/merged-interior destination is accepted.
// Explicit regions are used for forms whose headings cannot be uniquely
// certified. Rank-specific and common-rank regions cannot be mixed for one
// category. The declared rectangle is a bound, not a permission to overwrite.
function blockGeometry(b){const lo=address(b.first),hi=address(b.last);if(!lo||!hi||hi.col<lo.col||hi.row<lo.row||hi.col-lo.col>199||!Number.isSafeInteger(b.step)||b.step<1||b.step>200)return null;const height=hi.row-lo.row+1;if(height%b.step||height/b.step>1000)return null;return {lo,hi,capacity:height/b.step};}
function overlaps(a,b){return a.lo.col<=b.hi.col&&a.hi.col>=b.lo.col&&a.lo.row<=b.hi.row&&a.hi.row>=b.lo.row;}
function blockValidation(template,categories,rows,common,blocks){
 const errors=[],known=new Map(),used=new Set(),sample=registrationSample(categories),names=new Map(categories.map(c=>[c.id,c]));
 if(!Array.isArray(blocks)||!blocks.length||blocks.length>60||!Array.isArray(rows)||!rows.length||rows.length>300||!Array.isArray(common)||common.length>50)return ['入力領域・設定数を確認してください。'];
 const reserve=(sheet,ref)=>{const sh=template.sheets.get(sheet),key=sheet+'!'+ref;if(!address(ref)||!sh||sh.hidden||sh.protected||sh.cells.get(ref)?.kind!=='blank'||mergedInterior(ref,sh.merges)||used.has(key)||used.size>=10000){errors.push(key+'：入力先の重複または保護セルです。');return false;}used.add(key);return true;};
 for(const b of blocks){const g=blockGeometry(b),c=names.get(b.categoryId),sh=template.sheets.get(b.sheet);if(!g||!c||!sh||sh.hidden||sh.protected||!/^[A-Za-z0-9_-]{1,100}$/.test(b.id??'')||known.has(b.id)||typeof b.rankKey!=='string'||b.rankKey&&!c.ranks?.includes(b.rankKey)){errors.push('入力領域・シート・ランク・繰り返し規則を確認してください。');continue;}if([...known.values()].some(x=>x.sheet===b.sheet&&overlaps(x,g)))errors.push('種目またはランクの入力領域が重複しています。');known.set(b.id,{...b,...g});}
 for(const c of categories){const bs=[...known.values()].filter(b=>b.categoryId===c.id);if(!bs.length||bs.some(b=>!b.rankKey)&&bs.some(b=>b.rankKey)||!bs.some(b=>!b.rankKey)&&(c.ranks??[]).some(r=>!bs.some(b=>b.rankKey===r)))errors.push(c.name+'：全ランクの入力領域を確認してください。');}
 const roleCache=new Map(),one=[];
 for(const m of rows){const b=known.get(m.blockId),a=address(m.cell),c=names.get(m.categoryId);if(!b||!a||!c||b.categoryId!==c.id||b.sheet!==m.sheet||b.step!==m.step||b.capacity!==m.capacity||a.col<b.lo.col||a.col>b.hi.col||a.row<b.lo.row||a.row>=b.lo.row+b.step||!sourceOptions(sample,c.id).some(([k])=>k===m.source)||typeof m.required!=='boolean'){errors.push('転記項目・1組目の入力位置・入力領域を確認してください。');continue;}
  const sh=template.sheets.get(b.sheet),[scope,slot]=m.source.split('|');if(!roleCache.has(sh)){const markers=printedRoles(sh);roleCache.set(sh,{markers,cols:fixedRoleColumns(markers)});}const {markers,cols}=roleCache.get(sh),tka=c.fields?.some(f=>f.id===tkaId);
  for(let i=0;i<b.capacity;i++){const ref=a.letters+(a.row+i*b.step);if(!reserve(b.sheet,ref))continue;const p=address(ref),merge=sh.merges.find(([lo])=>lo.col===p.col&&lo.row===p.row);if(merge&&(merge[1].col>b.hi.col||merge[1].row>b.lo.row+(i+1)*b.step-1))errors.push(b.sheet+'!'+ref+'：結合セルが入力領域・繰り返し枠を越えています。');if(roleSource(scope)&&roleAt(markers,ref)?.role!==slot||tka&&['player','field'].includes(scope)&&(markers.get(p.row)??[]).some(x=>x.col<p.col&&cols.has(x.col)))errors.push(b.sheet+'!'+ref+'：TKA固定行の役割を確認してください。');}
  one.push({...m,categoryId:b.id});
 }
 const commonKeys=new Set();for(const m of common){const a=address(m.cell),key=m.sheet+'|'+m.key;if(!['clubName','contactName','phone'].includes(m.key)||commonKeys.has(key)||!a||[...known.values()].some(b=>b.sheet===m.sheet&&a.col>=b.lo.col&&a.col<=b.hi.col&&a.row>=b.lo.row&&a.row<=b.hi.row)){errors.push('共通項目の重複または種目領域との重複を確認してください。');continue;}commonKeys.add(key);if(reserve(m.sheet,m.cell)){const merge=template.sheets.get(m.sheet).merges.find(([lo])=>lo.col===a.col&&lo.row===a.row);if(merge&&[...known.values()].some(b=>b.sheet===m.sheet&&overlaps(b,{lo:merge[0],hi:merge[1]})))errors.push('共通項目の結合セルが種目領域と重複しています。');}}
 if(!errors.length){const virtual=[...known.values()].map(b=>({...names.get(b.categoryId),id:b.id,...(b.rankKey?{ranks:[b.rankKey]}:{})}));const plan=planExport(template,registrationSample(virtual),one);errors.push(...plan.errors);}
 return [...new Set(errors)];
}
const commonSample={clubName:'架空クラブ',contactName:'架空責任者',phone:'000-0000-0000'};
function blockSample(categories,blocks,counts){return {applications:blocks.flatMap(b=>{const c=categories.find(c=>c.id===b.categoryId),v={...c,id:b.id,...(b.rankKey?{ranks:[b.rankKey]}:{})};return registrationSample([v],{[v.id]:counts[b.id]??0}).applications.map(a=>({...a,categoryId:c.id}));})};}
export function registrationScenarios(categories,rows,blocks=null){
 const cap=blocks?Object.fromEntries(blocks.map(b=>[b.id,blockGeometry(b).capacity])):Object.fromEntries(rows.map(r=>[r.categoryId,r.capacity]));const ids=Object.keys(cap),values=f=>Object.fromEntries(ids.map(id=>[id,f(id)]));return [['0件',values(()=>0)],['1件',values(()=>1)],['複数件',values(()=>2)],['枠数ちょうど',cap],['各種目枠数超過',values(id=>cap[id]+1)]];
}
// A split is explicit and operates on independent copies of the original.
// Every approved application is assigned exactly once; each part uses only
// existing writable anchors. Never manufacture a partial submission receipt.
function partitionRegistrationBlocks(categories,rows,common,blocks,snapshot){
 const groups=new Map(),known=new Map(blocks.map(b=>[b.id,{...b,...blockGeometry(b)}]));
 for(const b of known.values()){const k=JSON.stringify([b.categoryId,b.rankKey]);if(!groups.has(k))groups.set(k,{categoryId:b.categoryId,rankKey:b.rankKey,blocks:[],apps:[],capacity:0});const g=groups.get(k);g.blocks.push(b);g.capacity+=b.capacity;}
 for(const a of snapshot.applications){const c=categories.find(c=>c.id===a.categoryId),g=groups.get(JSON.stringify([a.categoryId,a.rank??'']))??groups.get(JSON.stringify([a.categoryId,'']));if(!c||!g||!Array.isArray(a.players)||a.players.length!==c.playerCount)fail('承認済み申請の種目・ランク・選手数が登録済み設定と一致しません。');g.apps.push(a);}
 const count=Math.max(0,...[...groups.values()].map(g=>Math.ceil(g.apps.length/g.capacity)));if(count>20||snapshot.applications.length>1000)fail('分割数または申請数が上限を超えます。管理者が出力方法を確認してください。');
 const parts=[],seen=new Set();for(let i=0;i<count;i++){const apps=[],ids=new Set();for(const g of groups.values()){let start=i*g.capacity;for(const b of g.blocks){for(const a of g.apps.slice(start,start+b.capacity)){if(seen.has(a.applicationId))fail('申請の割当が重複しています。');seen.add(a.applicationId);apps.push({...a,categoryId:b.id});ids.add(b.id);}start+=b.capacity;}}
  const mappings=rows.filter(m=>ids.has(m.blockId)).map(({blockId,...m})=>({...m,categoryId:blockId}));parts.push({snapshot:{...snapshot,applications:apps},mappings});}
 if(seen.size!==snapshot.applications.length)fail('すべての承認済み申請を割り当てられません。');return parts;
}
function combinePartPlans(template,parts,common){const writes=[],errors=[];for(const [i,p] of parts.entries()){const result=planExport(template,p.snapshot,[...p.mappings,...common]);writes.push(...result.writes.map(w=>({...w,sheet:'第'+(i+1)+'部 '+w.sheet})));errors.push(...result.errors);}return {writes,errors:[...new Set(errors)]};}
export function packSubmissionParts(files){if(!Array.isArray(files)||files.length<2||files.length>20)fail('分割数が未対応です。');const entries=new Map(),changes=new Map();for(const {name,data} of files){if(!/^entry-[1-9][0-9]*\.xlsx$/.test(name)||entries.has(name)||!(data instanceof Uint8Array))fail('分割ファイルを確認してください。');const n=enc.encode(name),local=new Uint8Array(30+n.length),central=new Uint8Array(46+n.length),lv=view(local),cv=view(central);lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(26,n.length,true);local.set(n,30);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(28,n.length,true);central.set(n,46);entries.set(name,{name,local,central,flags:0,method:0,size:data.length,checksum:0,data});changes.set(name,data);}return zipWrite({entries,comment:new Uint8Array()},changes);}
function recognizedBlocks(template,categories,rows){const regions=inspectEntryRegistrationLayout(template,categories).regions;return {blocks:regions.map(r=>({id:r.categoryId,categoryId:r.categoryId,rankKey:'',sheet:r.sheet,first:letters(r.left)+r.firstRow,last:letters(r.right)+r.finalRow,step:r.step})),rows:rows.map(m=>({...m,blockId:m.categoryId}))};}

export function validateRegistrationMappings(template,categories,rows,common=[],blocks=null){
 if(blocks)return blockValidation(template,categories,rows,common,blocks);
 const layout=inspectEntryRegistrationLayout(template,categories),sample=registrationSample(categories),errors=[],used=new Set();
 const reserve=(sheet,ref)=>{const s=template.sheets.get(sheet),key=sheet+'!'+ref;if(!address(ref)||!s||s.hidden||s.protected||s.cells.get(ref)?.kind!=='blank'||mergedInterior(ref,s.merges)||used.has(key)){errors.push(key+'：入力先の重複または保護セルです。');return false;}used.add(key);return true;};
 if(layout.regions.length!==categories.length||layout.regions.some(r=>!r.capacity||r.issues.length))errors.push('種目の入力領域・繰り返し規則を確認してください。');
 if(!Array.isArray(rows)||rows.length>300||!Array.isArray(common)||common.length>50)return ['入力設定数を確認してください。'];
 for(const m of rows){const r=layout.regions.find(r=>r.categoryId===m.categoryId),a=address(m.cell);if(!r||!a||m.sheet!==r.sheet||m.step!==r.step||m.capacity!==r.capacity||a.col<r.left||a.col>r.right||a.row<r.firstRow||a.row>=r.firstRow+r.step||!sourceOptions(sample,m.categoryId).some(([k])=>k===m.source)||typeof m.required!=='boolean'){errors.push('転記項目・入力先・繰り返し設定を確認してください。');continue;}for(let i=0;i<m.capacity;i++)reserve(m.sheet,a.letters+(a.row+i*m.step));}
 for(const m of common){if(!layout.common.some(c=>c.key===m.key&&c.sheet===m.sheet&&c.candidates.includes(m.cell))){errors.push('共通項目の入力位置を確認してください。');continue;}reserve(m.sheet,m.cell);}
 const plan=planExport(template,sample,rows.map(({sheet,cell,categoryId,source,step,capacity,required})=>({sheet,cell,categoryId,source,step,capacity,required})));return [...new Set([...errors,...plan.errors])];
}
export async function previewRegistrationExport(template,categories,rows,common,counts,blocks=null){
 const errors=validateRegistrationMappings(template,categories,rows,common,blocks);if(errors.length)fail(errors.join(' ／ '));
 if(Object.values(counts).some(n=>!Number.isSafeInteger(n)||n<0)||Object.values(counts).reduce((a,b)=>a+b,0)>1000)fail('架空申請の検証件数が上限を超えます。');
 const snapshot=blocks?blockSample(categories,blocks,counts):registrationSample(categories,counts),commonMaps=common.map(m=>({sheet:m.sheet,cell:m.cell,source:'manual',value:commonSample[m.key]}));
 if(!snapshot.applications.length)return {count:0,writes:[],expanded:false,bytes:null};
 let prepared;if(blocks)prepared=partitionRegistrationBlocks(categories,rows,common,blocks,snapshot);else{let expanded;try{expanded=await expandEntryRegistrationTemplate(template,categories,counts);}catch(e){const x=recognizedBlocks(template,categories,rows);prepared=partitionRegistrationBlocks(categories,x.rows,common,x.blocks,snapshot);if(prepared.length<=1)throw e;}if(expanded){const maps=rows.filter(m=>counts[m.categoryId]>0).map(m=>({...m,capacity:expanded.capacities[m.categoryId]})),all=[...maps,...commonMaps],plan=planExport(expanded.template,snapshot,all);if(plan.errors.length)fail(plan.errors.join(' ／ '));return {count:snapshot.applications.length,writes:plan.writes,expanded:expanded.expanded,bytes:await createSubmission(expanded.template,snapshot,all)};}}
 const parts=[],writes=[];let total=0;for(const p of prepared){const maps=[...p.mappings,...commonMaps],plan=planExport(template,p.snapshot,maps);if(plan.errors.length)fail(plan.errors.join(' ／ '));const bytes=await createSubmission(template,p.snapshot,maps);if((total+=bytes.length)>MAX)fail('分割出力サイズが上限を超えます。');parts.push({count:p.snapshot.applications.length,bytes});writes.push(...plan.writes);}return {count:snapshot.applications.length,writes,expanded:false,bytes:parts.length===1?parts[0].bytes:null,...(parts.length>1?{parts}: {})};
}

// Registered layout is authoritative for the exact original and category
// definitions. Revalidate all repeated anchors before using approved data.
export async function prepareRegisteredEntryExport(template,originalBytes,categories,snapshot,settings,manualOrder=null){
 const refusal=reason=>fail('大会登録時の転記設定を使用できません：'+reason+'。管理者が設定を確認してください。');
 if(!settings||![1,2].includes(settings.version)||settings.version===2&&!Array.isArray(settings.blocks)||!Array.isArray(settings.categories)||!Array.isArray(categories)||!Array.isArray(snapshot?.applications))refusal('設定形式が不明です');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',originalBytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(digest!==settings.templateHash)refusal('登録時のExcel原本と一致しません');
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 const signature=cs=>JSON.stringify(canonical(cs.map(({id,name,playerCount,genderRule,ranks,fields})=>({id,name,playerCount,genderRule,ranks,fields})).sort((a,b)=>a.id.localeCompare(b.id))));
 if(signature(categories)!==signature(settings.categories))refusal('種目または申請項目が登録時から変更されています');
 const errors=validateRegistrationMappings(template,categories,settings.rows,settings.common,settings.blocks??null);if(errors.length)refusal(errors[0]);
 const ordered=[...snapshot.applications],positions=snapshot.applicationOrder??{};if(manualOrder){if(manualOrder.length!==ordered.length||new Set(manualOrder).size!==ordered.length||ordered.some(a=>!manualOrder.includes(a.applicationId)))refusal('記載順が現在の申請と一致しません');const order=new Map(manualOrder.map((id,i)=>[id,i]));ordered.sort((a,b)=>order.get(a.applicationId)-order.get(b.applicationId));}else if(settings.order){const byApplication=(a,b)=>(positions[a.applicationId]??Number.MAX_SAFE_INTEGER)-(positions[b.applicationId]??Number.MAX_SAFE_INTEGER)||String(a.applicationId).localeCompare(String(b.applicationId));ordered.sort((a,b)=>{if(settings.order==='rank'&&a.categoryId===b.categoryId){const ranks=categories.find(c=>c.id===a.categoryId)?.ranks??[],rank=x=>ranks.includes(x)?ranks.indexOf(x):ranks.length;return rank(a.rank)-rank(b.rank)||byApplication(a,b);}return a.categoryId===b.categoryId?byApplication(a,b):String(a.categoryId).localeCompare(String(b.categoryId));});}snapshot={...snapshot,applications:ordered};const counts=Object.fromEntries(categories.map(c=>[c.id,0]));
 for(const a of snapshot.applications){if(!Object.hasOwn(counts,a.categoryId)||a.players.length!==categories.find(c=>c.id===a.categoryId).playerCount)refusal('承認済み申請と種目が一致しません');counts[a.categoryId]++;}
 const common=settings.common.map(m=>({...m,source:'manual',value:m.value??''}));
 const split=(blocks,rows,reason)=>{const parts=partitionRegistrationBlocks(categories,rows,settings.common,blocks,snapshot);if(parts.length<=1)return {template,mappings:parts[0]?.mappings??[],snapshot:parts[0]?.snapshot??snapshot,common,expanded:false};return {template,mappings:[],common,expanded:false,parts,splitReason:reason};};
 if(settings.version===2)return split(settings.blocks,settings.rows,'手動設定した入力領域は原本の参照・書式を安全に自動拡張できないため、原本を分割して使用します。');
 let expanded;try{expanded=await expandEntryRegistrationTemplate(template,categories,counts);}catch(e){const x=recognizedBlocks(template,categories,settings.rows);const result=split(x.blocks,x.rows,e.message);if(!result.parts)throw e;return result;}
 const mappings=settings.rows.filter(m=>counts[m.categoryId]>0).map(m=>({...m,capacity:expanded.capacities[m.categoryId]}));return {template:expanded.template,mappings,common,snapshot,expanded:expanded.expanded,capacities:expanded.capacities};
}

// Select a mapping row and tap a real worksheet cell. Only known blank anchors
// in the first group can be selected; invalid corrections never become ready.
// Focused sheet view: use the real workbook's coordinates, merged cells and
// dimensions. Never include the unrelated instruction region in a category
// preview. Render text only (no workbook HTML, macros or external resources).
function registrationSheetView(parent,sheet,bounds,{labels=new Map(),active=null,selectable=()=>false,onCell=null}={}){
 const E=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
 const {top,bottom,left,right}=bounds,wrap=E('div');wrap.className='wizard-sheet';wrap.tabIndex=0;wrap.setAttribute('aria-label',sheet.name+' 入力領域のプレビュー');
 const table=E('table');table.style.cssText='border-collapse:collapse;min-width:max-content;font-size:12px;table-layout:fixed';const header=E('tr');header.append(E('th','行'));for(let col=left;col<=right;col++)header.append(E('th',letters(col)));table.append(header);
 const widths=nodes(sheet.doc,'col'),rowNodes=new Map(nodes(sheet.doc,'row').map(r=>[Number(r.getAttribute('r')),r]));
 for(let row=top;row<=bottom;row++){const tr=E('tr'),height=Number(rowNodes.get(row)?.getAttribute('ht'));if(height>0&&height<100)tr.style.height=Math.max(26,height*1.33)+'px';tr.append(E('th',String(row)));
  for(let col=left;col<=right;col++){const ref=letters(col)+row;if(mergedInterior(ref,sheet.merges))continue;const c=sheet.cells.get(ref),td=E('td');td.style.cssText='border:1px solid #b8c8d8;padding:3px;vertical-align:middle;min-width:30px';const merge=sheet.merges.find(([a])=>a.col===col&&a.row===row);if(merge){td.colSpan=Math.min(merge[1].col,right)-col+1;td.rowSpan=Math.min(merge[1].row,bottom)-row+1;}
   const width=Number(widths.find(x=>Number(x.getAttribute('min'))<=col&&Number(x.getAttribute('max'))>=col)?.getAttribute('width'));if(width>0&&width<100)td.style.minWidth=Math.min(160,Math.max(30,width*6))+'px';
   const label=labels.get(ref),allowed=selectable(ref,c);if(label)td.dataset.mapped='true';if(label?.review)td.dataset.review='true';if(active===ref)td.dataset.active='true';if(allowed)td.dataset.selectable='true';if(bounds.first&&row>=bounds.first&&Math.floor((row-bounds.first)/bounds.step)%2===1)td.dataset.groupEven='true';
   if(onCell&&(allowed||label?.mapping)){const button=E('button',label?.text??ref);button.type='button';button.setAttribute('aria-label',sheet.name+' '+ref);button.onclick=()=>onCell(ref,label);if(label&&active===ref){const detail=E('small',ref);button.append(detail);}td.append(button);}else td.textContent=label?.text??c?.text??'';tr.append(td);
  }table.append(tr);
 }wrap.append(table);parent.append(wrap);return wrap;
}
function mountAutomaticRegistrationEditor(parent,template,categories,seed=null){
 const {layout,rows,snapshot}=registrationMappingCandidates(template,categories),E=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;},B=(label,fn)=>{const b=E('button',label);b.type='button';b.className='btn-outline';b.onclick=fn;return b;},S=(choices,value)=>{const s=E('select');for(const [v,l] of choices){const o=E('option',l);o.value=v;s.append(o);}s.value=value;return s;};
 const common=layout.common.map(c=>({key:c.key,sheet:c.sheet,cell:c.preferred??'',label:c.label,reason:c.reason,value:seed?.common?.find(m=>m.key===c.key&&m.sheet===c.sheet)?.value??''})),status=E('p'),confirm=E('input'),check=E('label','転記位置・入力枠・共通項目を確認しました');confirm.type='checkbox';check.className='check';check.prepend(confirm);status.setAttribute('role','status');status.className='stage-system-message stage-system-message--warning';
 if(seed&&Array.isArray(seed.rows)&&Array.isArray(seed.common)){if(!validateRegistrationMappings(template,categories,seed.rows,seed.common).length){rows.splice(0,rows.length,...seed.rows.map(m=>({...m,label:sourceOptions(snapshot,m.categoryId).find(([k])=>k===m.source)?.[1]??m.source,needsReview:true})));common.splice(0,common.length,...seed.common.map(m=>({...m,label:layout.common.find(c=>c.key===m.key&&c.sheet===m.sheet)?.label??m.key,reason:'登録済みの位置を再確認してください。'})));}else{for(const m of rows){const prior=seed.rows.filter(r=>r.categoryId===m.categoryId&&r.source===m.source&&r.sheet===m.sheet&&r.step===m.step&&r.capacity===m.capacity);if(prior.length===1)m.cell=prior[0].cell;}for(const m of common){const prior=seed.common.find(r=>r.key===m.key&&r.sheet===m.sheet);if(prior)m.cell=prior.cell;}}}
 const labelOf=m=>sourceOptions(snapshot,m.categoryId).find(([k])=>k===m.source)?.[1]??(m.label+'（未設定）');
 function invalidate(){confirm.checked=false;status.textContent='設定を変更しました。確認し直してください。';}
 const intro=E('p','青：転記先　タップで変更');intro.className='muted';parent.append(intro);
 for(const w of layout.warnings)parent.append(E('p','⚠️ '+w));
 for(const r of layout.regions){
  const section=E('section');section.className='wizard-card';const heading=E('h3',r.name),summary=E('p',r.step+'行 × '+r.capacity+'枠'),hint=E('p',''),grid=E('div'),details=E('details'),controls=E('div'),editLabel=E('p');summary.className='muted';hint.className='wizard-pick-hint';details.append(E('summary','転記項目の詳細・セル番号'),controls);section.append(heading,summary);for(const w of r.issues)section.append(E('p','⚠️ '+w));const cancel=B('選択取消',()=>{chosen=null;for(const b of buttons.values())b.setAttribute('aria-pressed','false');hint.textContent='';cancel.hidden=true;render();});cancel.hidden=true;section.append(hint,cancel,grid,details);parent.append(section);
  const mapped=rows.filter(m=>m.categoryId===r.categoryId),sheet=template.sheets.get(r.sheet);let chosen=null;const buttons=new Map();
  const first=r.firstRow,top=Math.max(1,first-2),bottom=Math.min(r.finalRow,first+Math.min(3,r.capacity)*r.step-1);
  function render(){grid.replaceChildren();const labels=new Map();for(const m of mapped){const a=address(m.cell);if(!a)continue;for(let i=0;i<Math.min(3,m.capacity);i++)labels.set(a.letters+(a.row+i*m.step),{text:labelOf(m),mapping:i===0?m:null,review:!m.source});}registrationSheetView(grid,sheet,{top,bottom,left:r.left,right:r.right,first,step:r.step},{labels,active:chosen?.cell,selectable:(ref,c)=>{const a=address(ref);return !!chosen&&a.row>=first&&a.row<first+r.step&&c?.kind==='blank'&&!mergedInterior(ref,sheet.merges)&&!mapped.some(m=>m!==chosen&&m.cell===ref);},onCell:(ref,label)=>{if(!chosen&&label?.mapping){select(label.mapping);return;}if(chosen){const a=address(ref);if(a.row<first||a.row>=first+r.step||sheet.cells.get(ref)?.kind!=='blank'||mergedInterior(ref,sheet.merges)||mapped.some(m=>m!==chosen&&m.cell===ref)){hint.textContent='⚠️ 固定文字・他の項目・結合内部は選択できません。';return;}const m=chosen;m.cell=ref;buttons.get(m).textContent=ref;chosen=null;for(const b of buttons.values())b.setAttribute('aria-pressed','false');invalidate();hint.textContent='';cancel.hidden=true;render();}}});}
  function select(m){chosen=m;cancel.hidden=false;hint.textContent=labelOf(m)+' → 黄色のセルを選択';for(const [row,b] of buttons)b.setAttribute('aria-pressed',String(row===m));render();const active=grid.querySelector('[data-active=true]')??grid.querySelector('[data-selectable=true]');if(active){active.scrollIntoView({block:'center',inline:'center'});active.querySelector('button')?.focus({preventScroll:true});}else hint.scrollIntoView({block:'center'});}
  for(const m of mapped){const line=E('div');line.className='wizard-info';const name=E('label',String(m.label).replace(/\s+/g,'')),selectSource=S([['','項目を選択'],...sourceOptions(snapshot,m.categoryId)],m.source),button=B(m.cell||'未設定',()=>select(m));buttons.set(m,button);selectSource.onchange=()=>{m.source=selectSource.value;invalidate();render();};name.append(selectSource);line.append(name,button);if(!m.source){details.open=true;line.append(E('span','⚠️ 転記する情報を選択してください。'));}controls.append(line);}render();
 }
 if(common.length){const section=E('section');section.className='wizard-card';section.append(E('h3','クラブ情報'));for(const m of common){const label=E('div'),hint=E('p',''),grid=E('div'),candidate=layout.common.find(c=>c.key===m.key&&c.sheet===m.sheet),sheet=template.sheets.get(m.sheet),button=B(m.cell||'未設定',()=>{grid.hidden=!grid.hidden;button.setAttribute('aria-pressed',String(!grid.hidden));if(!grid.hidden){hint.textContent='黄色のセルを選択';grid.scrollIntoView({block:'center'});}else hint.textContent='';});label.className='wizard-info';label.append(E('strong',m.label),button);const value=E('input'),valueLabel=E('label','値（空欄可）');value.type='text';value.maxLength=200;value.value=m.value??'';valueLabel.append(value);value.oninput=()=>{m.value=value.value;invalidate();};section.append(label,valueLabel,hint,grid);const refs=[candidate.header,...candidate.candidates].map(address),top=Math.min(...refs.map(a=>a.row)),bottom=Math.max(...refs.map(a=>a.row)),left=Math.min(...refs.map(a=>a.col)),right=Math.max(...refs.map(a=>a.col));function render(){grid.replaceChildren();registrationSheetView(grid,sheet,{top,bottom,left,right},{labels:new Map([[m.cell,{text:m.label}]]),active:m.cell,selectable:ref=>candidate.candidates.includes(ref),onCell:ref=>{m.cell=ref;button.textContent=ref;invalidate();grid.hidden=true;button.setAttribute('aria-pressed','false');hint.textContent='';render();}});}render();grid.hidden=true;}parent.append(section);}
 parent.append(status,check);const read=()=>({rows:rows.map(({sheet,cell,categoryId,source,step,capacity,required})=>({sheet,cell,categoryId,source,step,capacity,required})),common:common.map(({sheet,cell,key,value})=>({sheet,cell,key,...(value?{value}:{})})),errors:validateRegistrationMappings(template,categories,rows,common),confirmed:confirm.checked});
 confirm.onchange=()=>{const r=read();if(r.errors.length){confirm.checked=false;status.textContent=r.errors.join(' ／ ');}else status.textContent=confirm.checked?'転記設定を確認しました。':'転記設定を確認してください。';};return {read};
}
// Actual generated XLSX contents, never a fabricated success illustration.
export async function mountRegistrationResultPreview(parent,bytes,categories,original=null,settings=null,counts=null,expanded=false){
 const template=await openTemplate(bytes);parent.replaceChildren();const E=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const layout=original?inspectEntryRegistrationLayout(original,categories):null;
 let regions=settings?.blocks?.map(b=>{const g=blockGeometry(b);return {name:categories.find(c=>c.id===b.categoryId)?.name??'',sheet:b.sheet,left:g.lo.col,right:g.hi.col,firstRow:g.lo.row,step:b.step,capacity:g.capacity,finalRow:g.hi.row};})??layout?.regions??[];
 if(!regions.length){parent.append(E('p','対象領域を確認できません。サンプルExcelを開いてください。'));return;}
 parent.append(E('p','印刷はExcelで確認'));
 if(settings?.common?.length){const shared=E('section');shared.className='wizard-card';shared.append(E('h3','共通項目'));for(const m of settings.common){const sh=template.sheets.get(m.sheet);shared.append(E('p',({clubName:'クラブ名',contactName:'連絡責任者',phone:'電話番号'})[m.key]+'：'+(sh?.cells.get(m.cell)?.text??'')));}parent.append(shared);}
 for(const r of regions){const sh=template.sheets.get(r.sheet);if(!sh)continue;const section=E('section');section.className='wizard-card';section.append(E('h3',r.name+'（'+r.sheet+'）'));const capacity=expanded&&!settings?.blocks?Math.max(r.capacity,counts?.[r.categoryId]??0):r.capacity;let offset=0;const host=E('div'),nav=E('div'),prev=E('button','前の枠'),next=E('button','次の枠'),position=E('span');for(const b of [prev,next]){b.type='button';b.className='btn-outline';}nav.className='entry-actions';nav.append(prev,position,next);const render=()=>{host.replaceChildren();const first=r.firstRow+offset*r.step,last=r.firstRow+Math.min(capacity,offset+3)*r.step-1;registrationSheetView(host,sh,{top:offset?first:Math.max(1,first-2),bottom:last,left:r.left,right:r.right,first:r.firstRow,step:r.step});position.textContent=(offset+1)+'〜'+Math.min(capacity,offset+3)+' / '+capacity+'枠';prev.disabled=!offset;next.disabled=offset+3>=capacity;};prev.onclick=()=>{offset=Math.max(0,offset-3);render();};next.onclick=()=>{offset=Math.min(capacity-1,offset+3);render();};section.append(host,nav);render();parent.append(section);}
}
// Explicit block candidates reuse the existing exact heading/structure parser.
// Combined category+rank headers and multiple uniquely bounded headings can
// propose independent regions; ambiguous or incomplete ones stay editable.
export function suggestRegistrationBlocks(template,categories){
 const norm=v=>String(v??'').normalize('NFKC').replace(/[\s()（）・:：]/g,'').toUpperCase(),blocks=[],rows=[],common=new Map();let seq=0;
 const visible=[...template.sheets.values()].filter(s=>!s.hidden&&!s.protected&&!/小中高|小中髙|学生|生徒/.test(s.name));
 for(const c of categories){const names=[c.name,...(c.aliases??[])],hits=[];for(const sh of visible)for(const [ref,cell] of sh.cells){if(cell.kind!=='fixed')continue;const label=norm(cell.text);let rankKey=null;if(names.some(n=>norm(n)===label))rankKey='';else for(const r of c.ranks??[])if(names.some(n=>[norm(n+r),norm(r+n)].includes(label))){rankKey=r;break;}if(rankKey===null)continue;hits.push({sh,ref,label:cell.text,rankKey});}
  const adults=hits.filter(h=>/一般/.test(h.sh.name));for(const h of adults.length?adults:hits){const probe={...c,aliases:[h.label],entryHeader:h.ref},single={...template,sheets:new Map([[h.sh.name,h.sh]])},candidate=registrationMappingCandidates(single,[probe]),r=candidate.layout.regions[0];if(!r?.capacity||r.issues.length)continue;const id='block-'+(++seq);blocks.push({id,categoryId:c.id,rankKey:h.rankKey,sheet:r.sheet,first:letters(r.left)+r.firstRow,last:letters(r.right)+r.finalRow,step:r.step});rows.push(...candidate.rows.map(m=>({...m,blockId:id})));for(const x of candidate.layout.common){const k=x.sheet+'|'+x.key;if(!common.has(k))common.set(k,{key:x.key,sheet:x.sheet,cell:x.preferred??''});}}
 }
 return {blocks,rows,common:[...common.values()]};
}
function mountExplicitRegistrationEditor(parent,template,categories,seed=null){
 const E=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;},B=(label,fn)=>{const b=E('button',label);b.type='button';b.className='btn-outline';b.onclick=fn;return b;},S=(choices,value)=>{const s=E('select');for(const [v,l] of choices){const o=E('option',l);o.value=v;s.append(o);}s.value=value;return s;},I=(value='',type='text')=>{const n=E('input');n.type=type;n.value=value;return n;},L=(name,node)=>{const l=E('label',name);l.append(node);return l;};
 const sheets=[...template.sheets.values()].filter(s=>!s.hidden&&!s.protected),sample=registrationSample(categories),sheetOptions=sheets.map(s=>[s.name,s.name]),defaultSheet=sheets.find(s=>/一般/.test(s.name))?.name??sheets[0]?.name??'';
 const blockList=E('div'),commonList=E('div'),grid=E('div'),picker=E('section'),status=E('p'),confirm=I('','checkbox'),check=L('転記位置・入力枠・共通項目を確認しました',confirm);check.className='check';status.setAttribute('role','status');status.className='stage-system-message stage-system-message--warning';grid.style.overflowX='auto';picker.hidden=true;
 let seq=0,active=null;const entries=[],commonEntries=[],start=I('A1'),hint=E('p');start.maxLength=10;picker.append(E('h3','Excelセルの選択'),hint,L('表示開始セル',start),B('表示',renderGrid),B('セル選択を閉じる',()=>{picker.hidden=true;active=null;}),grid);
 const invalidate=()=>{confirm.checked=false;status.textContent='設定を変更しました。確認し直してください。';};
 function pickerFor(sheet,control,kind,getBlock){active={sheet,control,kind,getBlock};hint.textContent=sheet+'：'+(kind==='bound'?'入力領域の端のセル':'転記先の空欄')+'を選択してください。';const a=address(control.value.trim().toUpperCase())??address(getBlock?.().first);start.value=a?letters(Math.max(1,a.col-2))+Math.max(1,a.row-2):'A1';picker.hidden=false;renderGrid();picker.scrollIntoView({block:'nearest'});}
 function renderGrid(){grid.replaceChildren();if(!active)return;const sh=template.sheets.get(active.sheet),a=address(start.value.trim().toUpperCase());if(!sh||!a){hint.textContent='シートと表示開始セルを確認してください。';return;}const table=E('table');table.style.cssText='border-collapse:collapse;min-width:max-content;font-size:12px';const endCol=Math.min(a.col+11,16384),endRow=Math.min(a.row+17,1048576),top=E('tr');top.append(E('th','行'));for(let col=a.col;col<=endCol;col++)top.append(E('th',letters(col)));table.append(top);const geometry=active.getBlock?blockGeometry(active.getBlock()):null;
  for(let row=a.row;row<=endRow;row++){const tr=E('tr');tr.append(E('th',String(row)));for(let col=a.col;col<=endCol;col++){const ref=letters(col)+row,c=sh.cells.get(ref),td=E('td');td.style.cssText='border:1px solid #b8c8d8;padding:3px;min-width:30px';const allowed=active.kind==='bound'||c?.kind==='blank'&&!mergedInterior(ref,sh.merges)&&(active.kind==='common'||geometry&&col>=geometry.lo.col&&col<=geometry.hi.col&&row>=geometry.lo.row&&row<geometry.lo.row+active.getBlock().step);if(allowed){const b=B(ref,()=>{active.control.value=ref;active.control.dispatchEvent(new Event('input',{bubbles:true}));active=null;picker.hidden=true;});b.setAttribute('aria-label',active.sheet+' '+ref);td.append(b);if(c?.text)td.append(E('span',c.text));}else td.textContent=c?.text||ref;tr.append(td);}table.append(tr);}grid.append(table);
 }
 function nextBlockId(){let id;do{id='block-manual-'+(++seq);}while(entries.some(e=>e.readBlock().id===id));return id;}
 function addBlock(def={},maps=[]){const box=E('fieldset'),cat=S(categories.map(c=>[c.id,c.name]),def.categoryId??categories[0]?.id),rank=S([],''),sheet=S(sheetOptions,def.sheet??defaultSheet),first=I(def.first??''),last=I(def.last??''),step=I(def.step??categories.find(c=>c.id===cat.value)?.playerCount??1,'number'),capacity=E('p'),rowList=E('div'),id=def.id??nextBlockId();let items=[];step.min='1';step.max='200';first.placeholder='例：A24';last.placeholder='例：F35';first.maxLength=last.maxLength=10;
  const readBlock=()=>({id,categoryId:cat.value,rankKey:rank.value,sheet:sheet.value,first:first.value.trim().toUpperCase(),last:last.value.trim().toUpperCase(),step:Number(step.value)});
  function updateRank(v){const c=categories.find(c=>c.id===cat.value);rank.replaceChildren(...[['','全ランク共通'],...(c?.ranks??[]).map(r=>[r,r])].map(([x,l])=>{const o=E('option',l);o.value=x;return o;}));rank.value=v??'';}
  function updateCap(){const g=blockGeometry(readBlock());capacity.textContent=g?g.capacity+'枠 ／ '+step.value+'行ごと':'⚠️ 入力領域の端と行間隔を設定してください。';}
  function addMapping(m={}){const wrapper=E('div'),source=S([['','項目を選択'],...sourceOptions(sample,cat.value)],m.source??''),cell=I(m.cell??''),required=I('','checkbox');required.checked=m.required??true;cell.placeholder='セル番号';cell.maxLength=10;const row={wrapper,source,cell,read:()=>{const b=readBlock(),g=blockGeometry(b);return {blockId:id,categoryId:b.categoryId,sheet:b.sheet,cell:cell.value.trim().toUpperCase(),source:source.value,step:b.step,capacity:g?.capacity??0,required:required.checked};}};items.push(row);wrapper.append(L('転記する情報',source),L('1組目の入力セル',cell),B('セルを選択',()=>pickerFor(sheet.value,cell,'mapping',readBlock)),L('必須項目',required),B('この項目を削除',()=>{items=items.filter(x=>x!==row);wrapper.remove();invalidate();}));rowList.append(wrapper);}
  function defaultMaps(){const c=categories.find(c=>c.id===cat.value);for(let i=1;i<=c.playerCount;i++){addMapping({source:'player|'+i+'|name'});if(c.fields?.some(f=>f.id===tkaId))addMapping({source:'field|'+i+'|'+tkaId});}}
  cat.onchange=()=>{updateRank('');for(const row of items){const value=row.source.value;row.source.replaceChildren(...[['','項目を選択'],...sourceOptions(sample,cat.value)].map(([v,l])=>{const o=E('option',l);o.value=v;return o;}));row.source.value=value;}invalidate();};updateRank(def.rankKey);for(const m of maps)addMapping(m);if(!maps.length)defaultMaps();const entry={box,readBlock,readRows:()=>items.map(r=>r.read())};entries.push(entry);box.append(E('legend','入力領域'),L('種目',cat),L('対象ランク',rank),L('入力先シート',sheet),L('領域左上セル',first),B('左上セルを選択',()=>pickerFor(sheet.value,first,'bound',readBlock)),L('領域右下セル',last),B('右下セルを選択',()=>pickerFor(sheet.value,last,'bound',readBlock)),L('1組ごとの行数',step),capacity,rowList,B('＋ 転記項目追加',()=>{addMapping();invalidate();}),B('この領域を削除',()=>{const i=entries.indexOf(entry);entries.splice(i,1);box.remove();invalidate();}));box.addEventListener('input',()=>{updateCap();invalidate();});box.addEventListener('change',()=>{updateCap();invalidate();});updateCap();blockList.append(box);
 }
 function addCommon(m={}){const box=E('div'),key=S([['clubName','クラブ名'],['contactName','連絡責任者名'],['phone','電話番号']],m.key??'clubName'),sheet=S(sheetOptions,m.sheet??defaultSheet),cell=I(m.cell??''),value=I(m.value??'');cell.maxLength=10;value.maxLength=200;const entry={read:()=>({key:key.value,sheet:sheet.value,cell:cell.value.trim().toUpperCase(),...(value.value?{value:value.value}:{})})};commonEntries.push(entry);box.append(L('共通項目',key),L('入力先シート',sheet),L('入力セル',cell),L('転記する値（未入力は提出時入力）',value),B('セルを選択',()=>pickerFor(sheet.value,cell,'common')),B('この共通項目を削除',()=>{commonEntries.splice(commonEntries.indexOf(entry),1);box.remove();invalidate();}));box.addEventListener('input',invalidate);box.addEventListener('change',invalidate);commonList.append(box);}
 const candidate=seed?.blocks?seed:suggestRegistrationBlocks(template,categories),validIds=new Set(categories.map(c=>c.id));for(const b of candidate.blocks.filter(b=>validIds.has(b.categoryId)&&sheets.some(s=>s.name===b.sheet)))addBlock(b,candidate.rows.filter(m=>m.blockId===b.id));for(const c of categories)if(!entries.some(e=>e.readBlock().categoryId===c.id))addBlock({categoryId:c.id});for(const m of candidate.common??[])if(sheets.some(s=>s.name===m.sheet))addCommon(m);
 parent.append(E('p','⚠️ 入力領域を選択してください。'),blockList,B('＋ 入力領域追加',()=>{if(entries.length>=60)return;addBlock();invalidate();}),E('h3','共通項目'),commonList,B('＋ 共通項目追加',()=>{if(commonEntries.length>=50)return;addCommon();invalidate();}),picker,status,check);
 const read=()=>{const blocks=entries.map(e=>e.readBlock()),rows=entries.flatMap(e=>e.readRows()),common=commonEntries.map(e=>e.read());return {version:2,blocks,rows,common,errors:blockValidation(template,categories,rows,common,blocks),confirmed:confirm.checked};};confirm.onchange=()=>{const v=read();if(v.errors.length){confirm.checked=false;status.textContent=v.errors.join(' ／ ');}else status.textContent=confirm.checked?'転記設定を確認しました。':'転記設定を確認してください。';};return {read};
}
export function mountRegistrationMappingEditor(parent,template,categories,seed=null){
 const order=document.createElement('select'),orderLabel=document.createElement('label');orderLabel.textContent='申込書の記載順';for(const [value,label] of [['application','申請順'],['rank','ランク順（種目ごとの設定順）'],['manual','提出時に管理者が指定']]){const o=document.createElement('option');o.value=value;o.textContent=label;order.append(o);}order.value=seed?.order??'application';orderLabel.append(order);parent.append(orderLabel);
 const host=document.createElement('div');parent.append(host);const candidate=registrationMappingCandidates(template,categories),complete=candidate.layout.regions.length===categories.length&&candidate.layout.regions.every(r=>r.capacity>0&&!r.issues.length);let editor;
 if(seed?.blocks||!complete)editor=mountExplicitRegistrationEditor(host,template,categories,seed?.blocks?seed:null);else{const manual=document.createElement('button');manual.type='button';manual.className='btn-outline';manual.textContent='複数領域・ランク別の手動設定';parent.append(manual);editor=mountAutomaticRegistrationEditor(host,template,categories,seed);manual.onclick=()=>{const prior=editor.read(),known=recognizedBlocks(template,categories,prior.rows);host.replaceChildren();editor=mountExplicitRegistrationEditor(host,template,categories,{...known,common:prior.common});manual.remove();};}
 order.onchange=()=>{const check=[...host.querySelectorAll('input[type=checkbox]')].find(x=>x.closest('label')?.textContent.includes('転記位置・入力枠・共通項目を確認しました'));if(check){check.checked=false;check.dispatchEvent(new Event('change'));}};
 return {read:()=>({...editor.read(),order:order.value})};
}

// #731 simple export. A fresh workbook, not a write into an association original.
// All cells are literal inline strings; no formula, macro, external link or upload.
const simpleSpeciesName=c=>c.id==='TEAM'?'チーム':/^TD-(AM|AL|XM|XL|AF)$/.test(c.id)?'トリダブ('+c.id.slice(3)+')':({MD:'男子ダブルス',LD:'女子ダブルス',MS:'男子シングルス',LS:'女子シングルス',XD:'混合ダブルス'}[c.id]??c.name);
export function simpleEntryRows(snapshot,category){
 if(!category||!Array.isArray(snapshot?.applications)||snapshot.applications.length>1000)fail('申込情報を確認してください。');
 const fields=category.fields??[],has=id=>fields.some(f=>f.id===id),team=has('entry-team-name'),age=has('entry-age'),memo=has('entry-note'),role=has(TKA_FIELD_ID_FOR_SIMPLE),ranks=category.ranks?.length>0,count=category.playerCount;
 if(!Number.isInteger(count)||count<1||count>30||role&&count!==3)fail('選手数を確認してください。');
 const labels=Array.from({length:count},(_,i)=>role?['T','K','A'][i]:String(i+1));
 const head=['種目',...(ranks?['ランク']:[]),...(team?['チーム名']:[]),...labels.map(x=>'名前'+x),...(age?labels.map(x=>'年齢'+x):[]),...(memo?['備考']:[])];
 const rows=snapshot.applications.filter(a=>a.categoryId===category.id).map(a=>{
  if(a.players?.length!==count||role&&!hasRoles(a))fail('選手数または出場順を確認してください。更新してください。');
  const p=role?['T','K','A'].map(r=>a.players.find(p=>p.fields?.[TKA_FIELD_ID_FOR_SIMPLE]===r)):a.players;
  if(p.some(x=>!x||typeof x.name!=='string'||!x.name))fail('選手名を確認してください。');
  return [simpleSpeciesName(category),...(ranks?[a.rank]:[]),...(team?[a.teamFields?.['entry-team-name']]:[]),...p.map(x=>x.name),...(age?p.map(x=>x.age):[]),...(memo?[a.teamFields?.['entry-note']]:[])].map(x=>x==null?'':String(x));
 });return [head,...rows];
}
const TKA_FIELD_ID_FOR_SIMPLE='entry-tka-role';
export function simpleEntryTsv(rows){return rows.map(r=>r.map(v=>{const s=String(v??'').replace(/[\t\r\n]/g,' ');return /^[\s\u0000-\u001f]*[=+\-@]/.test(s)?"'"+s:s;}).join('\t')).join('\n')}
// CSV quoting preserves literal commas, double quotes and line breaks.
export function simpleEntryCsv(rows){return rows.map(r=>r.map(v=>{let s=String(v??'');if(/^[\s\u0000-\u001f]*[=+\-@]/.test(s))s="'"+s;return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;}).join(',')).join('\r\n')}
export function simpleEntryWorkbook(rows){
 if(!Array.isArray(rows)||rows.length<1||rows.length>1001||rows.some(r=>!Array.isArray(r)||r.length>1000))fail('出力件数が上限を超えています。');
 const esc=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 const files=new Map([
  ['[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
  ['_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
  ['xl/workbook.xml','<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><sheets><sheet name="受付済エントリー" sheetId="1" r:id="rId1"/></sheets></workbook>'],
  ['xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+REL+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
  ['xl/worksheets/sheet1.xml','<worksheet xmlns="'+NS+'"><sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>'<c r="'+letters(j+1)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>']
 ]);const entries=new Map(),changes=new Map();for(const [name,xml] of files){const data=enc.encode(xml),n=enc.encode(name),local=new Uint8Array(30+n.length),central=new Uint8Array(46+n.length),lv=view(local),cv=view(central);lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(26,n.length,true);local.set(n,30);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(28,n.length,true);central.set(n,46);entries.set(name,{name,local,central,flags:0,method:0,size:data.length,checksum:0,data});changes.set(name,data)}return zipWrite({entries,comment:new Uint8Array()},changes);
}
export function openSimpleEntryExport({parent,tournament,snapshot,note}){
 if(snapshot.tournamentId!==tournament.tournamentId||snapshot.version!==tournament.version)fail('大会設定が変更されました。更新してください。');
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n},button=(label,fn,cls='btn-outline')=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;return b};parent.replaceChildren(el('h3','申込情報出力'));const tabs=el('div',undefined,'entry-tabs equal-species'),body=el('div',undefined,'stack');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','申請出力の種目');if(tournament.categories.length>1)parent.append(tabs);parent.append(body);let category=tournament.categories[0];function paint(){tabs.replaceChildren();body.replaceChildren();for(const c of tournament.categories.length>1?tournament.categories:[]){const b=button(simpleSpeciesName(c),()=>{category=c;paint()},c.id===category?.id?'btn-blue':'btn-outline');b.setAttribute('role','tab');b.setAttribute('aria-selected',String(c.id===category?.id));b.setAttribute('aria-pressed',String(c.id===category?.id));tabs.append(b)}if(!category)return;const rows=simpleEntryRows(snapshot,category);body.append(el('h3',simpleSpeciesName(category)+'（'+(rows.length-1)+'件）'));if(rows.length===1){body.append(el('p','受付済エントリーはありません。'));return}const table=el('table'),head=el('thead'),hr=el('tr'),tb=el('tbody'),sc=el('div',undefined,'admin-export-table');for(const value of rows[0])hr.append(el('th',value));head.append(hr);for(const r of rows.slice(1)){const tr=el('tr');for(const value of r)tr.append(el('td',value));tb.append(tr)}table.append(head,tb);sc.append(table);body.append(sc);const controls=el('div',undefined,'entry-export-copy');controls.append(button('一括コピー',async()=>{try{await navigator.clipboard.writeText(simpleEntryCsv(rows));note('コピーしました。','ok')}catch{note('コピーできませんでした。','error')}}));body.append(controls,el('p','受付済み情報の取得時点の一覧です。協会指定の申込書への提出前に内容を確認してください。','muted'))}paint();
}
