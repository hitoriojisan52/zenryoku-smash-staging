'use strict';
// #1221 V4 renderer. The existing V14/V15 renderer and live synchronization
// remain unchanged. Same sprite, bounds and asset definitions as the catalog.
const fs=require('node:fs'),path=require('node:path');
const {skyMenuHtml}=require('./sky-premium-art.cjs');
const base=path.join(__dirname,'..','d1-staging/app-native');
function asset(name,type){return 'data:'+type+';base64,'+fs.readFileSync(path.join(base,name)).toString('base64')}
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function renderV4(tiles){
 if(tiles?.[0]?.kind!=='brand'||tiles[0].label!=='総合メニュー')throw Error('RICH_MENU_V4_RENDER_NO_GO');
 let out=skyMenuHtml(tiles);
 const logo=asset('miniapp-menu-logo.webp','image/webp'),profile=asset('miniapp-reward-profile.svg','image/svg+xml'),gacha=asset('miniapp-reward-gacha.svg','image/svg+xml');
 for(const t of tiles){if(!t.kind)continue;
  const b=t.bounds,style='style="left:'+b.x+'px;top:'+b.y+'px;width:'+b.width+'px;height:'+b.height+'px"';
  const from='class="tile wide" '+style;
  if(!out.includes(from))throw Error('RICH_MENU_V4_RENDER_NO_GO');
  out=out.replace(from,'class="tile wide v4-'+t.kind+'" '+style);
 }
 const replaceLabel=(label,replacement)=>{const from='<div class="label">'+esc(label)+'</div>';if(!out.includes(from))throw Error('RICH_MENU_V4_RENDER_NO_GO');out=out.replace(from,replacement)};
 replaceLabel('総合メニュー','<div class="brand-copy"><div class="brand-name"><span class="lead">全力</span><span class="star">☆</span>スマッシュ</div><div class="brand-sub">総合メニュー</div></div><span class="go">›</span>');
 if(tiles.some(t=>t.kind==='event'))replaceLabel('大会エントリー','<div class="event-copy"><div class="label">大会エントリー</div><small>募集中の大会を確認</small></div><span class="go">›</span>');
 if(tiles.some(t=>t.kind==='extra'))replaceLabel('その他管理機能','<div class="extra-copy">その他管理機能</div><span class="go">›</span>');
 for(const label of ['マイ☆スマッシュ','全力ガチャ'])if(tiles.some(t=>t.label===label))replaceLabel(label,'<div class="label">'+label+'</div><span class="go">›</span>');
 const css=`
 .panel{border:2px solid #a4d5ed;border-radius:22px;gap:6px;box-shadow:inset 0 2px 1px white,0 3px 7px #16497525}
 /* Set ordinary tile dimensions once; row selectors override a variable
    rather than competing width/height declarations with special bands. */
 .tile:not(.tab):not([class*="v4-"]){--ordinary-art:86px;--ordinary-label:34px}
 .tile.wide:not(.tab):not([class*="v4-"]){--ordinary-art:104px;--ordinary-label:39px}
 .tile:not(.tab):not([class*="v4-"])[style*="height:230px"],.tile.wide:not(.tab):not([class*="v4-"])[style*="height:230px"]{--ordinary-art:148px}
 .tile:not(.tab):not([class*="v4-"])[style*="top:490px"],.tile.wide:not(.tab):not([class*="v4-"])[style*="top:490px"]{--ordinary-art:116px}
 .tile:not(.tab):not([class*="v4-"])[style*="top:545px"],.tile.wide:not(.tab):not([class*="v4-"])[style*="top:545px"]{--ordinary-art:76px;--ordinary-label:36px}
 .tile:not(.tab):not([class*="v4-"]) .label{font-size:var(--ordinary-label);font-weight:800;line-height:1.18}
 .tile:not(.tab):not([class*="v4-"]) .art{width:var(--ordinary-art);height:var(--ordinary-art)}
 .tile.tab .label{font-size:37px}
 .tile.v4-brand .panel{flex-direction:row;justify-content:flex-start;gap:24px;padding:8px 28px;border-radius:24px;background:linear-gradient(115deg,#e8f8ff,#c9edff 65%,#9ddff3);color:#075f9c;border-bottom:7px solid #65cfe8}
 .tile.v4-brand .art{background:url(${logo}) center/contain no-repeat;width:122px;height:122px;border-radius:19px}
 .v4-brand .brand-copy{text-align:left;flex:1;z-index:1}
 .v4-brand .brand-name{font-size:61px;font-weight:900;font-style:italic;letter-spacing:-.075em;line-height:1.06;color:#075f9c;text-shadow:1px 0 #075f9c,0 2px #fff}
 .v4-brand .lead{color:#153e70}.v4-brand .star{color:#0b8cb6}
 .v4-brand .brand-sub{display:inline-block;background:#1866a0;color:#fff;font-weight:800;font-size:28px;padding:2px 24px 2px 14px;clip-path:polygon(0 0,100% 0,94% 100%,0 100%)}
 .v4-brand .go{font-size:64px;color:#1769aa;z-index:1}
 .tile.v4-event .panel,.tile.v4-extra .panel,.tile.v4-profile .panel,.tile.v4-gacha .panel{flex-direction:row;justify-content:flex-start;padding:5px 24px;gap:18px;border-radius:19px}
 .tile.v4-event .panel{background:linear-gradient(135deg,#2d8cc9,#11588e);border:2px solid #1675af;color:#fff}
 .v4-event .panel::after,.v4-extra .panel::after,.v4-profile .panel::after,.v4-gacha .panel::after{display:none}
 .tile.v4-event .art{width:76px;height:76px}
 .v4-event .event-copy,.v4-extra .extra-copy,.v4-profile .label,.v4-gacha .label{flex:1;text-align:left}
 .tile.v4-event .event-copy .label{font-size:34px;line-height:1.1}
 .v4-event small{font-size:24px;color:#e7f6ff}
 .v4-event .go{font-size:49px}
 .tile.v4-extra .art,.tile.v4-profile .art,.tile.v4-gacha .art{width:74px;height:74px}
 .v4-extra .extra-copy{font-size:35px;font-weight:800}
 .tile.v4-profile .art{background-image:url(${profile});background-size:contain;background-position:center}
 .tile.v4-gacha .art{background-image:url(${gacha});background-size:contain;background-position:center}
 .tile.v4-profile .label,.tile.v4-gacha .label{font-size:34px}
 .v4-extra .go,.v4-profile .go,.v4-gacha .go{font-size:43px;color:#1769aa}
 `;
 return out.replace('</style>',css+'</style>');
}
module.exports={renderV4};
