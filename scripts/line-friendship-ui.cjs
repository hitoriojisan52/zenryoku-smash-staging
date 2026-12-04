function lineFriendshipLabel(f,formatDate,chip=false){
 const status=f?.status;
 const state=status==='following'?{label:'公式フォロー済',cls:'attend'}:status==='blocked'||status==='not_following_or_blocked'?{label:'公式未フォロー',cls:'absent'}:{label:'不明',cls:'undecided'};
 if(chip)return state;
 const reason=state.label==='不明'?({link_unverified:'公式アカウント連携未確認',link_mismatch:'連携設定不一致',not_observed:'確認記録なし',expired:'確認期限超過',identity_unverified:'本人情報照合不可',invalid_time:'確認日時不正',provider_unavailable:'LINE状態取得不可'}[f?.reason]||''):'';
 return 'LINE公式：'+state.label+(f?.checkedAt?'（確認：'+(formatDate?.(f.checkedAt,false)||f.checkedAt)+'）':'')+(reason?'（'+reason+'）':'');
}
module.exports={lineFriendshipLabel};
