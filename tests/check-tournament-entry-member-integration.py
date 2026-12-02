"""Browser test of the exact generated member-card extension, with existing-card DOM fixture."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import subprocess
root=Path(__file__).resolve().parents[1]
js=subprocess.check_output(['node','-e',"process.stdout.write(require('./scripts/tournament-entry-member-ui.cjs').createEntryMemberUI.toString())"],cwd=root,text=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':844});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_default_timeout(3500)
 page.set_content('''<h2 id="memberAccessTitle">🔐 権限・通知設定</h2><dialog id="memberAccessDialog" open><div id="headerActions"><button id="memberAccessClose">閉じる</button></div><div><button id="memberAccessRefresh">🔄 更新</button></div><div id="members"></div><section id="d1AdminNoticeSettings"><h3>管理者通知設定</h3><div id="d1AdminNoticeControl"></div></section><section id="d1GroupNoticeSettings">グループ通知設定</section></dialog><script>'''+'''
 const store=new Map();Object.defineProperty(window,'sessionStorage',{value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}});
 Object.defineProperty(window.crypto,'randomUUID',{value:()=> '12345678-1234-1234-1234-123456789abc'});
 const ui=('''+js+''')();const basis={manualVersion:0,event:null};const rank={rank:null,source:'unset',basis};
 const profile={gender:null,birthDate:null,age:null,version:0,associationYears:[],ranks:{singles:rank,doubles:rank}};
 let snapshot={actorMemberId:'admin',readOnly:false,entryNotice:{enabled:true,version:0},members:[{memberId:'alice',name:'架空花子',nameKana:'カクウハナコ',role:'member',active:true,entryProfile:structuredClone(profile)},{memberId:'admin',name:'架空太郎',nameKana:'カクウタロウ',role:'admin',active:true,entryProfile:{...structuredClone(profile),entryNotice:{enabled:false,version:0}}}]};
 let writes=[],lookups=0;const members=document.getElementById('members');
 const mutate=async(path,body,title,verify)=>{writes.push({path,body});snapshot=structuredClone(snapshot);const p=snapshot.members.find(x=>x.memberId===body.memberId)?.entryProfile;if(path.endsWith('/profile'))Object.assign(p,{gender:body.gender,birthDate:body.birthDate,version:p.version+1});else if(path.endsWith('/rank'))p.ranks[body.rankKind]={rank:body.rank,source:'manual',reason:body.reason,basis:{manualVersion:body.basis.manualVersion+1,event:null}};else if(path.endsWith('/notice')){if(p)p.entryNotice={enabled:body.enabled,version:body.expectedVersion+1};else snapshot.entryNotice={enabled:body.enabled,version:body.expectedVersion+1}}if(!verify(snapshot))throw Error('verification');render()};
 const api=async(path,body)=>{lookups++;return {found:false}};
 function noticeRow(label){const r=document.createElement('div');r.className='native-notice-toggle';const t=document.createElement('span');t.textContent=label;r.append(t);return r}function render(){document.getElementById('d1AdminNoticeControl').replaceChildren(noticeRow('利用申請通知'),noticeRow('ビジター申請通知'));ui.start(snapshot,members,mutate,()=>{render()},api);members.replaceChildren();for(const m of snapshot.members){const card=document.createElement('div'),details=document.createElement('div'),actions=document.createElement('div');card.append(details,actions);const edit=document.createElement('button');edit.textContent='修正';edit.onclick=()=>window.edited=m.memberId;actions.append(edit);details.append(noticeRow('個別フォロー通知'));const legacy=document.createElement('button');legacy.textContent='既存権限変更';details.append(legacy);if(m.role==='admin')details.append(noticeRow('利用申請通知'),noticeRow('ビジター申請通知'));members.append(ui.card(m,{card,details,actions}))}ui.finish()}
 render();</script>''')
 page.evaluate("document.body.className='stage-ui';document.body.dataset.skyTheme='premium-sport'")
 for f in ['style.css','stage-ui.css','d1-staging/app-native/d1-management-extension.css','d1-staging/app-native/d1-sky-premium.css']:page.add_style_tag(content=(root/f).read_text())
 expect(page.get_by_role('heading',name='🔐 利用者情報')).to_be_visible()
 expect(page.locator('details[data-entry-member][open]')).to_have_count(0)
 assert page.locator('#d1AdminNoticeControl .native-notice-toggle span').all_text_contents()==['利用申請通知','ビジター申請通知','大会申請通知']
 assert page.locator('#members [data-entry-notice=global]').count()==0
 assert page.locator('#d1AdminNoticeControl button').evaluate('n=>getComputedStyle(n).borderRadius')=='18px'
 assert page.locator('#d1AdminNoticeControl button').evaluate('n=>getComputedStyle(n).backgroundImage')=='none'
 assert page.locator('#d1AdminNoticeControl button').evaluate('n=>getComputedStyle(n).width')=='64px'
 assert page.locator('[data-entry-section="admin:adminNotice"] .native-notice-toggle span').all_text_contents()==['利用申請通知','ビジター申請通知','大会申請通知']
 assert page.locator('[data-entry-section="admin:memberNotice"] .native-notice-toggle span').all_text_contents()==['個別フォロー通知']
 assert page.locator('#headerActions button').evaluate_all('ns=>ns.map(n=>n.id)')==['memberAccessRefresh','memberAccessClose']
 page.locator('[data-entry-member=admin]>summary button').click();assert page.evaluate('window.edited')=='admin';assert page.locator('[data-entry-member=admin]').get_attribute('open') is None
 expect(page.locator('#d1AdminNoticeControl [data-entry-notice=global] button')).to_have_attribute('aria-pressed','true')
 expect(page.locator('[data-entry-member=admin] [data-entry-notice=member] button')).to_have_attribute('aria-pressed','false')
 page.get_by_role('searchbox').fill('ﾊﾅｺ');expect(page.locator('[data-entry-member="admin"]')).to_be_hidden();expect(page.locator('[data-entry-member="alice"]')).to_be_visible()
 page.locator('[data-entry-member="alice"] > summary').click();expect(page.get_by_role('button',name='既存権限変更').first).to_be_visible()
 assert page.get_by_label('協会登録年度').count()==0 and page.get_by_label('協会登録状況').count()==0;page.locator('[data-entry-section="alice:profile"] > summary').click();page.get_by_label('性別',exact=True).first.select_option('female');page.get_by_label('生年月日',exact=True).first.fill('2000-01-01');assert page.locator('[data-entry-member=alice] .entry-member-actions').first.evaluate('n=>getComputedStyle(n).justifyContent')=='flex-end';page.get_by_role('button',name='大会用情報を保存').first.click()
 expect(page.get_by_role('searchbox')).to_have_value('ﾊﾅｺ');expect(page.locator('[data-entry-member="alice"]')).to_have_attribute('open','');assert page.evaluate('writes.length')==1;assert page.evaluate("!Object.hasOwn(writes[0].body,'associationYears')")
 page.locator('[data-entry-ranks="alice"] > summary').click();page.get_by_label('個人ランク（空欄で未設定）').first.fill('3部');page.get_by_label('変更理由（必須）').first.fill('架空の理由');page.get_by_role('button',name='シングルスランク保存').first.click();expect(page.locator('[data-entry-ranks="alice"]')).to_have_attribute('open','');assert page.evaluate('writes.length')==2
 page.locator('#d1AdminNoticeControl button').click();expect(page.locator('#d1AdminNoticeControl [data-entry-notice=global] button')).to_have_attribute('aria-pressed','false');assert page.evaluate('writes.length')==3
 page.get_by_role('searchbox').fill('ﾀﾛｳ');page.locator('[data-entry-member="admin"] > summary').click();page.locator('[data-entry-section="admin:adminNotice"] > summary').click();page.locator('[data-entry-member=admin] [data-entry-notice=member] button').click();expect(page.locator('[data-entry-member=admin] [data-entry-notice=member] button')).to_have_attribute('aria-pressed','true');assert page.evaluate('writes.length')==4
 page.get_by_role('searchbox').fill('ﾊﾅｺ');page.locator('[data-entry-member="alice"] > summary').click() if not page.locator('[data-entry-member="alice"]').get_attribute('open')=='' else None
 page.evaluate("sessionStorage.setItem('entry-candidate-admin',JSON.stringify({kind:'rank',operationId:'entry-123'}));render()")
 expect(page.get_by_role('button',name='大会用情報を保存').first).to_be_disabled();page.get_by_role('button',name='大会機能の結果照会').click();assert page.evaluate('lookups')==1;assert page.evaluate('writes.length')==4
 page.evaluate("delete snapshot.entryNotice;render()")
 expect(page.locator('details[data-entry-member]')).to_have_count(2);expect(page.locator('[data-entry-notice], [data-entry-section], [data-entry-ranks]')).to_have_count(0);expect(page.get_by_text('既存権限変更',exact=True)).to_have_count(2)
 page.get_by_role('button',name='クリア',exact=True).click()
 page.evaluate("""snapshot.members=Array.from({length:50},(_,i)=>({memberId:'test'+i,name:'架空'+i,nameKana:i===49?'':i%2?'サトウ'+i:'アオキ'+i,role:'member',active:true}));render()""")
 expect(page.locator('details[data-entry-member]')).to_have_count(50)
 expect(page.locator('.member-roster-count')).to_have_text('全50名')
 expect(page.locator('details[data-entry-member][open]')).to_have_count(0)
 page.get_by_role('button',name='さ行',exact=True).click()
 expect(page.locator('.member-roster-count')).to_have_text('24 / 50名')
 expect(page.get_by_role('button',name='さ行',exact=True)).to_have_attribute('aria-pressed','true')
 page.get_by_role('searchbox').fill('さとう１')
 expect(page.locator('[data-entry-member=test1]')).to_be_visible()
 expect(page.locator('[data-entry-member=test2]')).to_be_hidden()
 page.locator('[data-entry-member=test1]>summary').click()
 page.evaluate('render()')
 expect(page.get_by_role('searchbox')).to_have_value('さとう１')
 expect(page.get_by_role('button',name='さ行',exact=True)).to_have_attribute('aria-pressed','true')
 expect(page.locator('[data-entry-member=test1]')).to_have_attribute('open','')
 page.get_by_role('searchbox').fill('該当なし')
 expect(page.get_by_text('該当する利用者はいません。')).to_be_visible()
 page.get_by_role('button',name='クリア',exact=True).click()
 expect(page.locator('.member-roster-count')).to_have_text('全50名')
 page.get_by_role('button',name='カナ未登録・その他',exact=True).click()
 expect(page.locator('.member-roster-count')).to_have_text('1 / 50名')
 expect(page.locator('[data-entry-member=test49]')).to_be_visible()
 page.get_by_role('searchbox').fill('架空４９')
 expect(page.locator('[data-entry-member=test49]')).to_be_visible()
 page.evaluate("snapshot.actorMemberId='other-admin';render()")
 expect(page.get_by_role('searchbox')).to_have_value('')
 expect(page.locator('details[data-entry-member][open]')).to_have_count(0)
 assert page.evaluate('writes.length')==4 and page.evaluate('lookups')==1
 assert not errors,errors;b.close()
print('PASS member card fixture: initial collapse, kana search, profile/rank mutation, retained expansion, pending lookup, feature off roster, 50 users, kana/kanji/group, retained state, zero extra requests')
