"""Real candidate HTML and actual connect/call handlers; no external requests."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json,re
root=Path(__file__).resolve().parents[1]
html=(root/'d1-staging/app-native/tournament-entry-candidate.html').read_text()
# Embed the real common CSS; the fixture does not access a live asset server.
for name,path in [('style.css',root/'style.css'),('stage-ui.css',root/'stage-ui.css'),('d1-sky-premium.css',root/'d1-staging/app-native/d1-sky-premium.css')]:
    anchor='<link rel="stylesheet" href="'+name+'">';assert html.count(anchor)==1
    html=html.replace(anchor,'<style>'+path.read_text()+'</style>')
html=re.sub(r'<script src="[^"]+"(?: async)?></script>','',html)
html=html.replace('<script type="module">','<script>'+(root/'date-format.js').read_text()+'</script><script type="module">')
shim='''<script>const store=new Map();Object.defineProperty(window,'sessionStorage',{value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}});window.fetch=async (url,opts)=>{const r=await window.dispatch(url,opts.body?JSON.parse(opts.body):{});return {ok:r.ok,status:r.ok?200:403,redirected:false,json:async()=>r};};</script>'''
html=html.replace('<script type="module">',shim+'<script type="module">')
category=dict(id='MS',name='男子シングルス',playerCount=1,genderRule='male',ranks=[],fields=[],fee=None,rankKind='singles',options=[dict(rankKey='',eventDate='2099-01-10',venue='架空会場',accepting=True,recruitmentDeadline='2099-01-01T00:00:00.000Z',associationDeadlineAt='2099-01-02T00:00:00.000Z')])
def event(id,name):return dict(tournamentId=id,name=name,published=True,eventDate='2099-01-10',venue='架空会場',accepting=True,recruitmentOpen=True,version=1,simpleRegistration=True,canDelete=False,categories=[category],applications=[],recruitmentDeadline='2099-01-01T00:00:00.000Z',associationDeadline='2099-01-02',associationDeadlineAt='2099-01-02T00:00:00.000Z',multipleCategoriesAllowed=False,scheduleOverrides=[])
alpha=event('alpha','別大会');beta=event('beta','対象大会');past=event('past','過去対象大会');past['categories']=[{**category,'options':[dict(rankKey='',eventDate='2020-01-10',venue='架空会場',accepting=False,recruitmentDeadline=None,associationDeadlineAt=None)]}]
scenarios=[(True,'beta','manage','manage'),(True,'beta','events','member'),(False,'beta','manage','member'),(False,'beta','events','member'),(True,'missing','manage','missing-admin'),(False,'missing','events','missing-member'),(True,'past','events','past'),(False,'past','events','past'),(True,'beta',None,'manage')]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for admin,id,view,expected in scenarios:
  page=b.new_page(viewport={'width':390,'height':844});errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_default_timeout(4000)
  def dispatch(url,body):
   requests.append((url,body))
   if url.endswith('/auth/session'):return {'ok':True,'data':dict(authenticated=True,active=True,admin=admin,memberId='fixture',csrfToken='fixture-csrf',tournamentEntryAvailable=True)}
   assert url.endswith('/list'),url
   if not body:return {'ok':True,'data':dict(isAdmin=admin,actorMemberId='fixture',today='2026-12-10',availableMembers=[],tournaments=[alpha,beta])}
   if body.get('mode')=='past-index':return {'ok':True,'data':dict(actorMemberId='fixture',events=[dict(tournamentId='past',name='過去対象大会')],next=None)}
   assert body['mode']=='public-roster',body
   item=next((t for t in [alpha,beta,past] if t['tournamentId']==body['tournamentId']),None)
   if not item:return {'ok':False,'error':'forbidden'}
   return {'ok':True,'data':dict(actorMemberId='fixture',tournamentId=item['tournamentId'],name=item['name'],past=item is past,recruitmentDeadline=item['recruitmentDeadline'],categories=item['categories'],approved=[],pendingCounts={},documents=[])}
  page.expose_function('dispatch',dispatch);page.route('**/*',lambda r:r.abort())
  q='?tournamentId='+id+('&view='+view if view else '')
  page.set_content(html.replace('new URLSearchParams(location.search)','new URLSearchParams('+json.dumps(q)+')'))
  if expected in ['manage','missing-admin']:
   expect(page.locator('.entry-admin-panel')).to_be_visible();expect(page.get_by_role('tab',name='大会管理')).to_have_attribute('aria-selected','true')
   if expected=='manage':expect(page.get_by_label('管理対象大会')).to_have_value('beta');expect(page.get_by_role('heading',name='申請一覧・審査')).to_be_visible()
   else:
    expect(page.get_by_text('対象大会は現在閲覧できません。')).to_be_visible();expect(page.get_by_label('管理対象大会')).to_have_value('');assert page.get_by_role('button',name='大会削除').count()==0
    page.get_by_label('管理対象大会').select_option('beta');expect(page.get_by_role('heading',name='対象大会')).to_be_visible()
  else:
   expect(page.locator('.member-entry-panel')).to_be_visible();expect(page.get_by_role('tab',name='大会エントリー')).to_have_attribute('aria-selected','true');assert page.locator('.entry-admin-panel').count()==0
   if not admin:assert page.get_by_role('tab',name='大会管理').count()==0
   if expected=='missing-member':
    expect(page.get_by_text('対象大会は現在閲覧できません。')).to_be_visible();assert not any(x[1].get('tournamentId')=='alpha' for x in requests);page.get_by_role('button',name='大会一覧へ戻る').click();expect(page.get_by_role('heading',name='別大会')).to_be_visible()
   elif expected=='past':
    expect(page.get_by_role('heading',name='過去対象大会')).to_be_visible();expect(page.get_by_role('button',name='過去の大会')).to_have_attribute('aria-pressed','true');assert page.get_by_role('button',name='参加申請').count()==0;assert page.get_by_text('自分の申請状況',exact=True).count()==0;page.locator('#entryRefresh').click();expect(page.get_by_role('heading',name='過去対象大会')).to_be_visible()
   else:
    expect(page.get_by_role('heading',name='対象大会')).to_be_visible();expect(page.get_by_label('大会',exact=True)).to_have_value('beta');expect(page.get_by_role('button',name='参加申請')).to_be_enabled()
  assert not errors,errors;assert all(u.startswith('/d1-app/v1/') for u,_ in requests);page.close()
 b.close()
print('PASS notification browser: 9 scenarios; admin/owner separation, old links, unknown target, past direct link, refresh and explicit return')
