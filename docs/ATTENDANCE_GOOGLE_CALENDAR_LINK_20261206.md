# 日程確認 Googleカレンダー連携 #963

CALENDAR-LINK-20261206 GEN1／ユーザー承認済。基準 ca139eefffd46684d16ec16eea7ea3161577e142、本番移行 #517 優先。専用 feat/calendar-link-20261206 のみ。main統合・PR CI・検証配備・本番配備は保留。実データ・権限・API・DB・本番用設定不変更。

## 仕様・実装
- 日程確認 renderCalendar のみ。備考ありは既存備考行、なしは既存場所行を2列gridにし右下にリンク型ボタン。終了日程は従来表示のまま。長文折返し、専用行なし。通常ブラウザ別タブ/noopener/noreferrer、LINE内では公式 liff.openWindow external:true。画面遷移・書込はなし。期限をクリック時再確認。
- Google公式の予定追加テンプレート https://developers.google.com/workspace/calendar/api/concepts/inviting-attendees-to-events を使用。固定タイトル、開始終了JSTをUTCへ、stz/etz=Asia/Tokyo、会場、日程マスタ備考のみ。空備考は空欄、改行/特殊文字はURLエンコード。利用者が保存。同期・重複防止は対象外。
- テストは既存 check-native-attendance-ui.cjs に架空JST、備考あり/なし/特殊文字、終了、LINE/外部ブラウザ分岐、起動失敗、画面切替後の古い操作拒否、追加API呼出なしを追加。全回帰、実ブラウザ、独立評価、実機は未実施。候補を別ブランチで保存後、同一差分のローカルテストと独立保全を進める。
- 次工程：本番移行の終結・最新main・他PR・無料枠・排他を照合し、候補を再基準化、CI/Chromium（360/400px/長文/終了）、独立品質・UX評価、検証配備。Android/iPhoneでGoogle予定入力・元画面維持を実機確認。本番反映別承認。
