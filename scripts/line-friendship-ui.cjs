function lineFriendshipLabel(f,formatDate,chip=false){
 const status=f?.status;
 const state=status==='following'?{label:'公式フォロー済',cls:'attend'}:status==='blocked'||status==='not_following_or_blocked'?{label:'公式未フォロー',cls:'absent'}:{label:'不明',cls:'undecided'};
 if(chip)return state;
 return 'LINE公式：'+state.label+(f?.checkedAt?'（確認：'+(formatDate?.(f.checkedAt,false)||f.checkedAt)+'）':'');
}
module.exports={lineFriendshipLabel};
