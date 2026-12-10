"""Actual member candidate HTML, simulated transport only."""
from pathlib import Path
import json, re, hashlib
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
html=(root/'d1-staging/app-native/tournament-entry-candidate.html').read_text()
# Use the exact existing shared date formatter in the offline HTML fixture.
html=html.replace('<script src="date-format.js"></script>','<script>'+(root/'date-format.js').read_text()+'</script>')
html=html.replace('<!-- FIXTURE TOOLBAR -->','<select id="fixture-role"><option value="member">メンバー</option></select>')
# Keep the actual call()/jsonResponse() and binding checks. Replace only the fixture connect and transport.
html=html.replace('async function connect(){if(fixture)return;', 'async function connect(){if(fixture){sessionIdentity={memberId:"fixture",csrfToken:"fixture-token"};return;}')
html=html.replace('<script type="module">','<script>window.fetch=async (url,opts)=>{const r=await window.fixtureDispatch(url.split("/").at(-1),JSON.parse(opts.body));return {ok:r.ok,status:r.ok?200:400,redirected:false,json:async()=>r};};</script><script type="module">')
html=html.replace('<script src="https://static.line-scdn.net/liff/edge/2/sdk.js" async></script>','').replace('<script src="d1-ui-interaction.js"></script>','')
# Embed the real common CSS; the fixture does not access a live asset server.
for name,path in [('style.css',root/'style.css'),('stage-ui.css',root/'stage-ui.css'),('d1-sky-premium.css',root/'d1-staging/app-native/d1-sky-premium.css')]:
    anchor='<link rel="stylesheet" href="'+name+'">';assert html.count(anchor)==1
    html=html.replace(anchor,'<style>'+path.read_text()+'</style>')
html=html.replace('<script type="module">','<script>const store=new Map();Object.defineProperty(window,"sessionStorage",{value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}});if(!crypto.randomUUID)Object.defineProperty(crypto,"randomUUID",{value:()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("")});window.confirm=()=>true;</script><script type="module">')
requests=[];errors=[]
fields=[{'id':'entry-tka-role','label':'出場順（TKA）','scope':'player','type':'choice','required':True,'maxLength':1,'choices':['T','K','A']},{'id':'entry-age','label':'年齢','scope':'player','type':'number','required':False,'maxLength':3,'choices':[]}]
def cat(id,name,count,gender,fields,accept):
    return dict(id=id,name=name,playerCount=count,genderRule=gender,ranks=[],fields=fields,fee=None,options=[dict(rankKey='',eventDate='2099-01-10',venue='架空会場',accepting=accept)])
md=cat('MD','男子ダブルス',2,'male',[],False);td=cat('TD-XM','混合トリダブ',3,'trio_2m1f',fields,True)
current=dict(tournamentId='current',name='現在大会',published=True,eventDate='2099-01-10',venue='架空会場',accepting=True,categories=[md,td],applications=[],recruitmentDeadline='2099-01-01T00:00:00.000Z')
people=[dict(memberId='fixture',name='架空男子',kana='カクウダンシ',maleEligible=True,femaleEligible=False),dict(memberId='female',name='架空女子',kana='カクウジョシ',maleEligible=False,femaleEligible=True),dict(memberId='unset',name='架空未設定',kana='カクウミセッテイ',maleEligible=True,femaleEligible=True)]
def dispatch(route,body):
    requests.append((route,body))
    if route=='list' and not body:return {'ok':True,'data':dict(isAdmin=False,actorMemberId='fixture',today='2026-12-10',availableMembers=people,tournaments=[current])}
    if route=='list' and body.get('mode')=='past-index':return {'ok':True,'data':dict(actorMemberId='fixture',events=[dict(tournamentId='past',name='過去大会',lastDate='2026-10-01')],next=None)}
    if route=='list' and body.get('mode')=='public-roster':
        past=body['tournamentId']=='past';return {'ok':True,'data':dict(actorMemberId='fixture',tournamentId=body['tournamentId'],name='過去大会' if past else '現在大会',past=past,recruitmentDeadline=current['recruitmentDeadline'],categories=[md,td] if not past else [{**md,'options':[dict(rankKey='',eventDate='2026-10-01',venue='架空会場',accepting=False)]}],approved=[dict(categoryId='MD',rank='3部',players=[dict(name='架空選手',kana='カクウセンシュ')])],pendingCounts={'MD':1},documents=[])}
    if route=='application':return {'ok':True,'data':{'version':1}}
    raise AssertionError((route,body))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,locale='ja-JP');page.route('**/*',lambda route:route.abort());page.on('pageerror',lambda err:errors.append(str(err)));page.set_default_timeout(5000);page.expose_function('fixtureDispatch',dispatch);page.set_content(html)
    expect(page.locator('.member-entry-panel')).to_be_visible();assert page.locator('.app-header').evaluate('(e)=>getComputedStyle(e).backgroundColor')=='rgb(11, 27, 48)';assert page.locator('.app-header h1').evaluate('(e)=>getComputedStyle(e).color')=='rgb(244, 226, 175)'
    panel=page.locator('.member-entry-panel');expect(panel.get_by_text('受付済エントリー（1件）')).to_be_visible();expect(panel.get_by_text('カクウセンシュ')).to_be_visible();expect(panel.get_by_role('button',name='参加申請')).to_be_disabled();expect(panel.get_by_label('大会',exact=True)).to_have_value('current');assert panel.get_by_label('大会',exact=True).evaluate('(e)=>getComputedStyle(e).color')=='rgb(255, 255, 255)';expect(panel.get_by_text('2099/01/10(土)',exact=False)).to_be_visible()
    panel.get_by_role('button',name='TD-XM',exact=True).click();expect(panel.get_by_role('button',name='参加申請')).to_be_enabled();panel.get_by_role('button',name='参加申請').click();form=panel.locator('.form');expect(form).to_be_visible();expect(form.get_by_text('名前 T',exact=True)).to_be_visible();selects=form.get_by_label('選手を選択');assert selects.count()==3;selects.nth(1).select_option('unset');selects.nth(2).select_option('external');expect(form.get_by_label('大会当日の年齢').filter(visible=True)).to_be_visible();assert form.get_by_label('大会当日の年齢').count()==3;assert form.get_by_label('大会当日の年齢').filter(visible=True).count()==1;assert form.get_by_label('性別',exact=True).count()==0;form.get_by_label('氏名',exact=True).filter(visible=True).fill('架空外部選手');form.get_by_label('フリガナ（任意）').filter(visible=True).fill('カクウガイブセンシュ');form.get_by_label('大会当日の年齢').filter(visible=True).fill('35');form.get_by_label('本人から大会申込・氏名共有の了承を得た').filter(visible=True).check();page.evaluate('window.discardPrompts=0;window.confirm=()=>{window.discardPrompts++;return false}');panel.get_by_role('button',name='MD',exact=True).click();panel.get_by_role('button',name='過去の大会').click();form.get_by_role('button',name='✕ 閉じる').click();expect(form.get_by_label('氏名',exact=True).filter(visible=True)).to_have_value('架空外部選手');assert page.evaluate('window.discardPrompts')>=3,page.evaluate('window.discardPrompts');page.evaluate('window.confirm=()=>true');form.get_by_role('button',name='申請する').click();expect(form).to_have_count(0);expect(panel.get_by_role('button',name='TD-XM',exact=True)).to_be_visible();panel.get_by_role('button',name='過去の大会').click();expect(panel.get_by_text('開催終了',exact=True)).to_be_visible();assert panel.get_by_role('button',name='参加申請').count()==0;assert panel.get_by_text('自分の申請状況').count()==0;assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');panel.get_by_role('button',name='現在の大会').click();expect(panel.get_by_role('button',name='参加申請')).to_be_disabled();browser.close()
assert not errors,errors
applications=[b for r,b in requests if r=='application'];assert len(applications)==1;body=applications[0];assert body['categoryId']=='TD-XM';assert body['players'][2]['gender'] is None;assert body['players'][2]['name']=='架空外部選手';assert body['players'][2]['kana']=='カクウガイブセンシュ';assert body['answers']['players']==[{'entry-tka-role':'T','entry-age':None},{'entry-tka-role':'K','entry-age':None},{'entry-tka-role':'A','entry-age':35}]
print('PASS member mobile UI: white dropdown, kana, closed species disabled, fixed TKA, external-only age, no external gender, past hides application and own status')
