"""Real browser modules, synthetic read-only API, no network or business writes."""
from pathlib import Path
import base64, hashlib, io, zipfile
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
raw=io.BytesIO()
with zipfile.ZipFile(raw,'w',compression=zipfile.ZIP_DEFLATED) as z:
    z.writestr('xl/workbook.xml',f'<workbook xmlns="{NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="架空種目" sheetId="1" r:id="rId1"/></sheets></workbook>')
    z.writestr('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
    z.writestr('xl/worksheets/sheet1.xml',f'<worksheet xmlns="{NS}"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>氏名</t></is></c></row><row r="2"><c r="A2" s="1"/></row></sheetData></worksheet>')
book=raw.getvalue()
pdf='【大会名称】 架空大会\n【日程】 2027年1月9日\n【会場】 架空体育館\n【申込締切】2026年12月25日'.encode()
def doc(kind,raw):return {'kind':kind,'sha256':hashlib.sha256(raw).hexdigest(),'base64':base64.b64encode(raw).decode()}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844},locale='ja-JP');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content('<main><input id="name" value="手入力の大会名"><input id="date" type="date"><input id="venue"><input id="deadline" type="date"><div id="guide"></div></main>');page.expose_function('fixtureDigest',lambda v:list(hashlib.sha256(bytes(v)).digest()));page.evaluate("Object.defineProperty(crypto,'subtle',{value:{digest:async(alg,bytes)=>Uint8Array.from(await fixtureDigest(Array.from(bytes))).buffer}})")
    events=[{'title':'架空大会','dates':['2027-01-09'],'venue':'架空体育館','token':'single','requiresReview':False,'excluded':False},{'title':'架空複数日','dates':['2027-01-10','2027-01-11'],'venue':'架空体育館','token':'multi','requiresReview':True,'excluded':False},{'title':'冬季団体戦','dates':['2026-12-06'],'token':'excluded','excluded':True}]
    page.evaluate('''async ({docs,xlsx,events,files})=>{const load=async s=>{const u=URL.createObjectURL(new Blob([s],{type:'text/javascript'}));try{return await import(u)}finally{URL.revokeObjectURL(u)}};const m=await load(docs),x=await load(xlsx),controls={name:document.querySelector('#name'),eventDate:document.querySelector('#date'),venue:document.querySelector('#venue'),associationDeadline:document.querySelector('#deadline')};window.calls=[];window.multi=false;const guide=m.mountEntryGuidance(document.querySelector('#guide'),controls,{readPdf:async blob=>{const t=await blob.text();if(t==='bad')throw Error();return t;}});m.mountAssociationPicker(document.querySelector('#guide'),controls,{guide,loadExcel:async()=>x,now:new Date('2026-11-30T00:00:00Z'),call:async (route,b)=>{calls.push([route,b]);if(route==='association-list')return {events,warnings:[]};if(route==='association-detail')return {event:events.find(e=>e.token===b.token),files:b.token==='single'?files:[],warnings:[]};throw Error('unexpected write')},onMultipleDates:()=>window.multi=true,onSingleDate:()=>window.multi=false});}''',{'docs':(ROOT/'d1-staging/app-native/d1-tournament-entry-documents.js').read_text(),'xlsx':(ROOT/'d1-staging/app-native/d1-tournament-entry-export.js').read_text(),'events':events,'files':[doc('guidance',pdf),doc('template',book)]})
    page.get_by_role('button',name='🔄 協会HPから大会一覧を取得').click();selector=page.get_by_label('協会掲載大会');expect(selector).to_be_enabled();assert selector.locator('option').count()==3;assert '土' in selector.locator('option').nth(1).text_content();assert page.evaluate('calls.length')==1
    selector.select_option('0');expect(page.get_by_text('申込用紙の構造を取得しました。',exact=False)).to_be_visible();assert page.locator('#name').input_value()=='手入力の大会名';assert page.locator('#date').input_value()=='2027-01-09';assert page.locator('#venue').input_value()=='架空体育館';assert page.evaluate('calls.map(x=>x[0])')==['association-list','association-detail'];assert page.get_by_role('button',name='PDFを読み込む',exact=True).count()==0
    page.get_by_text('申込用紙の項目・入力位置候補').click();expect(page.get_by_text('架空種目 A1 氏名 → A2')).to_be_visible()
    # Manual uploads remain accessible without selecting an additional read button.
    page.locator('input[accept=".pdf,application/pdf"]').set_input_files({'name':'manual.pdf','mimeType':'application/pdf','buffer':b'bad'});expect(page.get_by_text('PDFの文字を取得できませんでした。',exact=False)).to_be_visible();expect(page.locator('textarea')).to_be_visible();page.locator('textarea').fill('【大会名称】 手動補正大会\n【日程】 2027年1月9日');page.get_by_role('button',name='文字から候補を抽出').click();expect(page.get_by_text('大会名：手動補正大会')).to_be_visible()
    page.on('dialog',lambda d:d.accept());selector.select_option('1');expect(page.get_by_text('複数開催日：',exact=False)).to_be_visible();assert page.evaluate('window.multi');assert page.evaluate('calls.length')==3;assert not errors,errors
    browser.close()
print('PASS mobile picker: two-stage calls, excluded team event, weekday labels, existing field preserved, PDF/XLSX candidate analysis, manual correction and multi-date guard')
