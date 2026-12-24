'use strict';
const {renderV4}=require('./app-native-rich-menu-v4.cjs');
function renderA48(tiles){
 let html=renderV4(tiles);
 html=html.replace('☆</span>スマッシュ</div>','☆</span>スマッシュ アプリ</div>').replace('<small>募集中の大会を確認</small>','');
 const rules=tiles.filter(t=>t.ordinaryArt).map(t=>{
  const b=t.bounds,sel='.tile:not(.tab):not([class*="v4-"])[style="left:'+b.x+'px;top:'+b.y+'px;width:'+b.width+'px;height:'+b.height+'px"]';
  return sel+'{--ordinary-art:'+t.ordinaryArt+'px!important;--ordinary-label:'+t.ordinaryLabel+'px!important}';
 }).join('\n');
 const css=`
 .tile.v4-brand .panel{gap:18px;padding:3px 28px;border-bottom:5px solid #65cfe8}
 .tile.v4-brand .art{width:70px;height:70px;border-radius:12px}
 .v4-brand .brand-copy{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:0;white-space:nowrap}
 .v4-brand .brand-name{font-size:48px;line-height:1.06}
 .v4-brand .brand-sub{font-size:22px;line-height:1.1;flex:none}
 .v4-brand .go{font-size:49px}
 .tile.v4-event .panel,.tile.v4-profile .panel,.tile.v4-gacha .panel,.tile.v4-extra .panel{padding:3px 24px}
 .tile.v4-event .art{width:74px;height:74px}
 `+rules;
 return html.replace('</style>',css+'</style>');
}
module.exports={renderA48};
