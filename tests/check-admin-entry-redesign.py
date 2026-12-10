"""Actual administrator candidate and export module, fictional transport only."""
from pathlib import Path
from io import BytesIO
import json, re, zipfile, base64, xml.etree.ElementTree as ET
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
html=(root/'d1-staging/app-native/tournament-entry-candidate.html').read_text()
html=html.replace('<!-- FIXTURE TOOLBAR -->','<select id="fixture-role"><option value="admin">管理者</option></select>')
html=html.replace('async function connect(){if(fixture)return;', 'async function connect(){if(fixture){sessionIdentity={memberId:"fixture",csrfToken:"fixture-token"};return;}')
html=html.replace('<script type="module">','<script>window.fetch=async (url,opts)=>{const r=await window.fixtureDispatch(url.split("/").at(-1),JSON.parse(opts.body));return {ok:r.ok,status:r.ok?200:400,redirected:false,json:async()=>r};};window.confirm=()=>true;Object.defineProperty(navigator,"clipboard",{value:{writeText:async s=>{window.copied=s}}});const store=new Map();Object.defineProperty(window,"sessionStorage",{value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}});if(!crypto.randomUUID)Object.defineProperty(crypto,"randomUUID",{value:()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("")});</script><script type="module">')
html=html.replace('<script src="https://static.line-scdn.net/liff/edge/2/sdk.js" async></script>','').replace('<script src="d1-ui-interaction.js"></script>','')
html=re.sub(r'<link rel="stylesheet" href="[^"]+">','',html)
# Import exact export module bytes without opening a live server.
export_uri='data:text/javascript;base64,'+base64.b64encode((root/'d1-staging/app-native/d1-tournament-entry-export.js').read_bytes()).decode()
html=html.replace("import('./d1-tournament-entry-export.js')",'import('+json.dumps(export_uri)+')')
requests=[];errors=[]
fields=[dict(id='entry-age',label='年齢',scope='player',type='number',required=False,maxLength=3,choices=[]),dict(id='entry-note',label='備考',scope='team',type='text',required=False,maxLength=200,choices=[])]
def cat(id,name,count,gender,fields):
 return dict(id=id,name=name,playerCount=count,genderRule=gender,ranks=[],fields=fields,fee=None,rankKind='none',options=[dict(rankKey='',eventDate='2099-01-10',venue='架空会場',accepting=True,recruitmentDeadline='2099-01-01T00:00:00.000Z',associationDeadlineAt='2099-01-02T00:00:00.000Z')])
md=cat('MD','男子ダブルス',2,'male',fields);ms=cat('MS','男子シングルス',1,'male',[])
people=[dict(memberId='fixture',name='架空管理者',kana='カクウカンリシャ',maleEligible=True,femaleEligible=False),dict(memberId='other',name='架空選手',kana='カクウセンシュ',maleEligible=True,femaleEligible=True)]
entry=dict(applicationId='pending',categoryId='MD',status='pending',version=1,ownerMemberId='other',players=[dict(memberId='other',name='架空選手',kana='カクウセンシュ',age=38),dict(memberId=None,name='架空外部',kana='カクウガイブ',age=35,affiliation='',gender=None,consent=True)],answers=dict(team={'entry-note':'架空備考'},players=[{'entry-age':None},{'entry-age':35}]),memo='',reasons=[],eventDate='2099-01-10',venue='架空会場',accepting=True)
approved={**entry,'applicationId':'approved','status':'approved'}
event=dict(tournamentId='event',name='架空大会',published=True,eventDate='2099-01-10',venue='架空会場',accepting=True,recruitmentOpen=True,version=1,simpleRegistration=True,canDelete=False,categories=[md,ms],applications=[entry,approved],recruitmentDeadline='2099-01-01T00:00:00.000Z',associationDeadline='2099-01-02',associationDeadlineAt='2099-01-02T00:00:00.000Z',multipleCategoriesAllowed=False,scheduleOverrides=[])
draft={**event,'tournamentId':'draft','name':'架空募集前','published':False,'accepting':False,'recruitmentOpen':False,'canDelete':True,'applications':[]}
snapshot=dict(tournamentId='event',name=event['name'],version=1,applications=[dict(categoryId='MD',eventDate='2099-01-10',venue='架空会場',rank=None,teamFields={'entry-note':'=1+1'},players=[dict(name='架空選手',kana='カクウセンシュ',age=38,fields={}),dict(name='架空外部',kana='カクウガイブ',age=35,fields={})])])
def dispatch(route,body):
 requests.append((route,body))
 if route=='list' and not body:return {'ok':True,'data':dict(isAdmin=True,actorMemberId='fixture',today='2026-12-10',availableMembers=people,tournaments=[event,draft])}
 if route=='list' and body.get('mode')=='public-roster':return {'ok':True,'data':dict(actorMemberId='fixture',tournamentId='event',name=event['name'],past=False,recruitmentDeadline=event['recruitmentDeadline'],categories=[md,ms],approved=[],pendingCounts={'MD':1},documents=[])}
 if route=='export':return {'ok':True,'data':snapshot}
 if route=='application':return {'ok':True,'data':{'version':1}}
 if route=='tournament':return {'ok':True,'data':{'version':2}}
 raise AssertionError((route,body))
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,locale='ja-JP',accept_downloads=True);page.on('pageerror',lambda err:errors.append(str(err)));page.set_default_timeout(5000);page.expose_function('fixtureDispatch',dispatch)
 page.route('**/*',lambda route:route.abort());page.set_content(html)
 panel=page.locator('.member-entry-panel');expect(panel).to_be_visible();expect(page.locator('#entryRegister')).to_be_hidden();panel.get_by_role('button',name='MS',exact=True).click();panel.get_by_role('button',name='参加申請').click();form=panel.locator('.form');expect(form.get_by_role('button',name='申請する')).to_be_visible();assert form.get_by_role('button',name='登録と同時承認').count()==0;assert form.get_by_label('代表申請者（通知先）').count()==0;form.get_by_role('button',name='申請する').click();expect(form).to_have_count(0)
 page.get_by_role('tab',name='大会管理').click();admin=page.locator('.entry-admin-panel');expect(admin).to_be_visible();expect(page.locator('#entryRegister')).to_be_visible();assert admin.get_by_role('button',name='募集案内をコピー').count()==0;expect(admin.get_by_text('大会当日の年齢：38歳')).to_be_visible();expect(admin.get_by_text('大会当日の年齢：35歳')).to_be_visible();expect(admin.get_by_role('button',name='大会削除')).to_be_disabled();expect(admin.get_by_role('button',name='募集終了')).to_be_enabled();admin.get_by_role('button',name='詳細・審査').click();form=admin.locator('.form');expect(form.get_by_role('button',name='承認',exact=True)).to_be_visible();assert form.get_by_label('性別',exact=True).count()==0;form.get_by_label('大会当日の年齢').filter(visible=True).fill('36');form.get_by_role('button',name='承認',exact=True).click();expect(form).to_have_count(0)
 admin.get_by_role('button',name='受付済（1）').click();expect(admin.get_by_role('button',name='修正',exact=True)).to_be_visible();admin.get_by_role('button',name='MS',exact=True).click();expect(admin.get_by_text('対象の申請はありません。')).to_be_visible();admin.get_by_role('button',name='申込情報出力').click();expect(admin.get_by_role('button',name='Excel出力')).to_be_visible();admin.get_by_role('button',name='一括コピー').click();assert "'=1+1" in page.evaluate('window.copied');
 with page.expect_download() as info:admin.get_by_role('button',name='Excel出力').click()
 data=Path(info.value.path()).read_bytes();z=zipfile.ZipFile(BytesIO(data));assert z.testzip() is None;xml=z.read('xl/worksheets/sheet1.xml');assert b'<f>' not in xml;ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'};rows=[[t.text or '' for t in row.findall('.//s:t',ns)] for row in ET.fromstring(xml).findall('.//s:row',ns)];assert rows[1][0]=='=1+1' and '38' in rows[1] and '35' in rows[1];from openpyxl import load_workbook;book=load_workbook(BytesIO(data));assert book.active['A2'].value=='=1+1' and book.active['A2'].data_type=='s';assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 admin.get_by_role('button',name='募集終了').click();expect(admin).to_be_visible();admin.get_by_label('管理対象大会').select_option('draft');expect(admin.get_by_role('button',name='大会削除')).to_be_enabled();admin.get_by_role('button',name='大会削除').click();browser.close()
assert not errors,errors
apps=[b for r,b in requests if r=='application'];assert apps[0]['action']=='submit' and apps[0]['selfService'] and apps[0]['ownerMemberId']=='fixture';assert apps[1]['action']=='approve' and apps[1]['answers']['players'][1]['entry-age']==36 and 'selfService' not in apps[1];ops=[b for r,b in requests if r=='tournament'];assert ops[0]['recruitmentOpen']==False and ops[0]['expectedVersion']==1 and ops[1]['action']=='delete' and ops[1]['tournamentId']=='draft';print('PASS admin mobile: self service, review, age, category/status, safe toggle/delete, literal XLSX readback, TSV formula guard')
