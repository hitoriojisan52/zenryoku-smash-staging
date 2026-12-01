"""Fictional multi-block/rank workbook, manual corrections and explicit split ZIP."""
import base64, hashlib, io, os, zipfile
from pathlib import Path
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Border, Side
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
w=Workbook();w.remove(w.active)
for name in ['一般2部','一般3部']:
    sh=w.create_sheet(name);sh['A1']='大会架空様式';sh['B2']='氏名';sh['A3']='クラブ名'
    for row in range(4,12):
        for col in range(1,4):sh.cell(row,col).border=Border(bottom=Side(style='thin'))
    sh['C4']='固定';sh['C5']='=1+1';sh.merge_cells('B6:C6')
buf=io.BytesIO();w.save(buf);raw=buf.getvalue();digest=hashlib.sha256(raw).hexdigest()
source=(root/'d1-staging/app-native/d1-tournament-entry-export.js').read_text();ui=(root/'d1-staging/app-native/d1-ui-interaction.js').read_text()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);page=browser.new_page(accept_downloads=True,viewport={'width':390,'height':844});page.set_default_timeout(6000);page.route('**/*',lambda r:r.abort());page.set_content('<main><section id="editor"></section></main>');page.expose_function('fixtureDigest',lambda v:list(hashlib.sha256(base64.b64decode(v)).digest()));page.evaluate("Object.defineProperty(crypto,'subtle',{value:{digest:async(alg,bytes)=>{let raw='';const a=new Uint8Array(bytes);for(let i=0;i<a.length;i+=8192)raw+=String.fromCharCode(...a.subarray(i,i+8192));return Uint8Array.from(await fixtureDigest(btoa(raw))).buffer}}});");page.add_script_tag(content=ui)
    r=page.evaluate('''async ({source,raw,hash})=>{const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));window.x=await import(url);URL.revokeObjectURL(url);window.raw=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));const t=await x.openTemplate(window.raw),cs=[{id:'ms',name:'男子シングルス',playerCount:1,genderRule:'male',ranks:['2部','3部'],fields:[]}];const blocks=[{id:'block-manual-1',categoryId:'ms',rankKey:'2部',sheet:'一般2部',first:'A4',last:'A6',step:1},{id:'b2b',categoryId:'ms',rankKey:'2部',sheet:'一般2部',first:'A8',last:'A10',step:1},{id:'b3',categoryId:'ms',rankKey:'3部',sheet:'一般3部',first:'A4',last:'A6',step:1}],rows=blocks.map(b=>({blockId:b.id,categoryId:'ms',sheet:b.sheet,cell:b.first,step:1,capacity:3,required:true,source:'player|1|name'})),common=[],assert=(b,msg)=>{if(!b)throw Error(msg)};
    const v={version:2,templateHash:hash,categories:cs,blocks,rows,common};window.v=v;window.cs=cs;
    const errors=x.validateRegistrationMappings(t,cs,rows,common,blocks);assert(!errors.length,errors.join(' / '));for(const bad of [{...v,blocks:blocks.slice(0,2),rows:rows.slice(0,2)},{...v,blocks:blocks.map((b,i)=>i===1?{...b,first:'A5',last:'A7'}:b)},{...v,rows:rows.map((r,i)=>i===1?{...r,cell:'C4'}:r)},{...v,blocks:blocks.map((b,i)=>i===1?{...b,first:'B6',last:'B8'}:b),rows:rows.map((r,i)=>i===1?{...r,cell:'B6'}:r)}])assert(x.validateRegistrationMappings(t,cs,bad.rows,bad.common,bad.blocks).length,'invalid accepted');
    const editor=x.mountRegistrationMappingEditor(document.querySelector('#editor'),t,cs,v);window.editor=editor;assert(editor.read().version===2,'manual editor missing');document.querySelector('#editor label.check input').click();assert(editor.read().confirmed,JSON.stringify(editor.read().errors));
    const scenarios=x.registrationScenarios(cs,rows,blocks),samples=[];for(const [label,counts] of scenarios){const s=await x.previewRegistrationExport(t,cs,rows,common,counts,blocks);samples.push([label,s.count,s.parts?.length??(s.bytes?1:0)]);}
    const snapshot=x.registrationSample(cs,{ms:11});snapshot.applications.forEach((a,i)=>{a.rank=i<7?'2部':'3部';a.players[0].name='架空選手'+(i+1);});window.snapshot={...snapshot,associationYear:2027,generatedAt:'test',warnings:[]};const result=await x.prepareRegisteredEntryExport(t,window.raw,cs,window.snapshot,v);assert(result.parts?.length===2,'split count');assert(result.parts.flatMap(p=>p.snapshot.applications.map(a=>a.applicationId)).length===11,'coverage');assert(new Set(result.parts.flatMap(p=>p.snapshot.applications.map(a=>a.applicationId))).size===11,'duplicates');
    const single=await x.prepareRegisteredEntryExport(t,window.raw,cs,{applications:snapshot.applications.slice(0,5)},v);assert(single.snapshot.applications.map(a=>a.categoryId).includes('b2b'),'second block unused');assert(!x.planExport(single.template,single.snapshot,single.mappings).errors.length,'single plan');
    return samples;}''',dict(source=source,raw=base64.b64encode(raw).decode(),hash=digest))
    page.evaluate('''()=>{const original={version:1,contentHash:v.templateHash,sizeBytes:raw.length,fileBase64:btoa(String.fromCharCode(...raw))};const call=async (route,body)=>{if(route==='export')return snapshot;if(body.mode==='registration-layout')return {version:1,settings:v};if(body.mode==='original-list')return {originals:[original]};if(body.mode==='original')return original;throw Error('unexpected '+route+JSON.stringify(body))};document.querySelector('#editor').remove();x.openEntryExport({parent:document.querySelector('main'),tournament:{tournamentId:'fake',eventDate:'2027-01-10',categories:cs},call,save:()=>{throw Error('no writes permitted')}})}''')
    page.get_by_role('button',name='承認済み情報・原本を読み込む').click();page.get_by_text('登録済み転記設定を読み込みました。',exact=False).wait_for();page.get_by_role('button',name='入力先・不足項目を確認').click();assert page.get_by_role('button',name='提出用ファイルを保存').is_disabled();page.get_by_role('button',name='Excelをダウンロード').click();page.locator('#d1SharedConfirm button.btn-green').wait_for();assert not page.get_by_role('button',name='Excelをダウンロード').is_enabled()
    with page.expect_download() as d:page.locator('#d1SharedConfirm button.btn-green').click()
    assert d.value.suggested_filename.endswith('.zip');data=Path(d.value.path()).read_bytes()
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        assert z.testzip() is None and z.namelist()==['entry-1.xlsx','entry-2.xlsx'];names=[]
        for f in z.namelist():
            wb=load_workbook(io.BytesIO(z.read(f)));assert wb['一般2部']['C4'].value=='固定' and wb['一般2部']['C5'].value=='=1+1'
            for sh in wb:
                names.extend(v.value for row in sh.iter_rows(min_row=4,max_col=1) for v in row if isinstance(v.value,str) and v.value.startswith('架空選手'))
        assert sorted(names)==sorted('架空選手'+str(i) for i in range(1,12)),names
    browser.close()
print('PASS multi-block rank mapping + manual editor + explicit split ZIP with all 11 entries:',r)
