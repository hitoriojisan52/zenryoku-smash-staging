function lineFriendshipLabel(f,formatDate){
 if(!f)return null;
 const labels={following:'フォロー済み',not_following_or_blocked:'未フォロー・ブロック',blocked:'ブロック（イベント確認）',unknown:'未確認'};
 const label=Object.hasOwn(labels,f.status)?labels[f.status]:labels.unknown;
 return 'LINE公式：'+label+(f.checkedAt?'（確認：'+(formatDate?.(f.checkedAt,false)||f.checkedAt)+'）':'');
}
module.exports={lineFriendshipLabel};
