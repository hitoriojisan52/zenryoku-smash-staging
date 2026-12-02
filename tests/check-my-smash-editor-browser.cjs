'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(root);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'smash-editor-style-'));
try{
 const html=assets['my-smash-gacha.html'].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
 for(const [,name] of html.matchAll(/href="([^"]+\.css)"/g)){assert.equal(typeof assets[name],'string');fs.writeFileSync(path.join(dir,name),assets[name]);}
 const js=String.raw`(()=>{const $=id=>document.getElementById(id),check=(v,m)=>{if(!v)throw Error(m);};try{
 const admin=$('smashAdmin');admin.hidden=false;$('smashGacha').hidden=false;$('smashManagedUr').hidden=false;$('smashManagedFixedDetails').hidden=false;
 for(const d of document.querySelectorAll('details'))d.open=true;
 for(const prefix of ['smashManagedUr','smashManagedFixed']){
  $(prefix+'Samples').hidden=false;$(prefix+'Name').disabled=false;$(prefix+'Name').value='架空カード';$(prefix+'PreviewName').textContent='架空カード';
  const gallery=$(prefix+'Gallery');for(let i=0;i<24;i++){const b=document.createElement('button');b.type='button';b.className='smash-sample-choice';b.setAttribute('aria-pressed',String(i===0));const im=document.createElement('img');im.alt='';im.src='data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%22200%22%20height=%22200%22%3E%3Crect%20width=%22200%22%20height=%22200%22%20fill=%22blue%22/%3E%3C/svg%3E';b.append(im);gallery.append(b);}
  const preview=$(prefix+'Preview');const pic=gallery.querySelector('img').cloneNode();$(prefix+'Art').append(pic);preview.setAttribute('data-effect','gold');
 }
 const rgb=s=>(s.match(/\d+(?:\.\d+)?/g)||[]).slice(0,3).map(Number);
 const luminance=s=>rgb(s).reduce((a,v,i)=>{const n=v/255;return a+[.2126,.7152,.0722][i]*(n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4));},0);
 const ratio=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
 for(const prefix of ['smashManagedUr','smashManagedFixed']){
  const panel=prefix==='smashManagedFixed'?$(prefix+'Details'):$(prefix),p=getComputedStyle(prefix==='smashManagedFixed'?admin:panel),label=getComputedStyle(panel.querySelector('label')),field=getComputedStyle($(prefix+'Name')),gallery=$(prefix+'Gallery'),g=getComputedStyle(gallery),button=gallery.querySelector('button'),pic=button.querySelector('img'),image=pic.getBoundingClientRect(),rect=button.getBoundingClientRect(),card=$(prefix+'Preview'),c=getComputedStyle(card);
  check(ratio(p.backgroundColor,label.color)>=4.5,'panel text contrast '+prefix+' '+p.backgroundColor+' '+label.color);
  check(ratio(field.backgroundColor,field.color)>=4.5,'input contrast '+prefix);
  check(g.display==='grid','gallery grid '+prefix);
  check(image.width<=43&&image.height<=43&&image.width>=38,'thumbnail size '+prefix+' '+image.width+'x'+image.height);
  check(rect.height>=47&&rect.width>=46,'touch target '+prefix+' '+rect.width+'x'+rect.height);
  check(gallery.scrollHeight>=gallery.clientHeight&&gallery.clientHeight<=230,'gallery height '+prefix);
  check(c.backgroundImage.includes('gradient')&&c.borderRadius==='14px','premium frame '+prefix);
  check(card.getBoundingClientRect().width<=213&&card.getBoundingClientRect().height>=250,'preview dimensions '+prefix);
  check(getComputedStyle(card,'::before').content.includes('ZENRYOKU SMASH'),'preview brand '+prefix);
  check(getComputedStyle($(prefix+'Art').querySelector('img')).filter!=='none','preview effect '+prefix);
 }
 const exchangeRow=document.createElement('div');exchangeRow.className='smash-exchange-row';const exchangeName=document.createElement('span');exchangeName.textContent='SR '+('長いカード名'.repeat(6))+'（7枚）';const exchangeButton=document.createElement('button');exchangeButton.type='button';exchangeButton.className='btn-blue';exchangeButton.textContent='交換する';exchangeRow.append(exchangeName,exchangeButton);$('smashExchangeCards').append(exchangeRow);
 const exchangeRect=exchangeRow.getBoundingClientRect(),buttonRect=exchangeButton.getBoundingClientRect();check(exchangeRect.width>0&&buttonRect.width>=46&&buttonRect.height>=32&&buttonRect.right<=exchangeRect.right+1&&exchangeName.getBoundingClientRect().right<=buttonRect.left,'exchange button fits long names');check(!$('smashExchange'),'old global exchange removed');
 const unified=$('smashManagedFixedDetails'),ur=$('smashManagedUr'),gacha=$('smashGacha'),other=$('smashAuditDetails');
 check(unified.parentElement===other.parentElement,'editor must be a sibling, not an inset card');
 const su=getComputedStyle(unified.querySelector('summary')),so=getComputedStyle(other.querySelector('summary'));
 check(su.fontSize===so.fontSize&&su.fontWeight===so.fontWeight&&su.paddingTop===so.paddingTop&&su.paddingBottom===so.paddingBottom,'summary typography/spacing');
 check(Math.abs(unified.getBoundingClientRect().width-other.getBoundingClientRect().width)<=1,'accordion width');
 check(getComputedStyle(ur).backgroundColor===getComputedStyle(admin).backgroundColor&&getComputedStyle(ur).backgroundColor===getComputedStyle(gacha).backgroundColor,'admin menu backgrounds');
 check(!document.getElementById('smashManagedAllUr')&&!document.getElementById('smashAdminEditPanel'),'obsolete menus removed');
 check(document.documentElement.scrollWidth<=innerWidth+3,'horizontal overflow '+document.documentElement.scrollWidth+' '+innerWidth);
 $('editorTest').textContent='EDITOR_STYLE_PASS';
 }catch(e){$('editorTest').textContent='EDITOR_STYLE_FAIL '+e.message;}})();`;
 fs.writeFileSync(path.join(dir,'index.html'),html.replace('</body>','<pre id="editorTest">PENDING</pre><script>'+js+'</script></body>'));
 for(const width of [390,400,900]){
  let res;for(const bin of [process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean)){res=cp.spawnSync(bin,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--window-size='+width+',1000','--user-data-dir='+path.join(dir,'profile-'+width),'--dump-dom','file://'+path.join(dir,'index.html')],{encoding:'utf8',timeout:45000,maxBuffer:4*1024*1024});if(!res.error||res.error.code!=='ENOENT')break;}
  assert.equal(res?.status,0,res?.error?.message||res?.stderr?.slice(-2000));const status=/<pre id="editorTest">([^<]*)<\/pre>/.exec(res.stdout)?.[1];assert.equal(status,'EDITOR_STYLE_PASS','width '+width+' '+status);
 }
 console.log('My Smash Chromium actual generated editor CSS: text contrast, compact thumbnails, touch targets, rarity preview/effects and 390/400/900px layout PASS');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
