# LINE自動通知（2026/11/26 承認）
- ユーザー承認：月25日12:00 JST、受付中日程＋参加連絡導線を指定グループ全体メンション。個別は開催3日前12:00 JST（曜日固定撤回）、未回答の有効会員のみ、未定/参加/欠席は回答済み、受付終了・ロック・退会/申請中/ビジター除外。同日複数の未回答は一人一通。遡及なし。
- 利用者一覧の会員単位フォローON/OFF（既定ON）、利用者一覧と退会履歴の間にグループON/OFF（既定OFF）。管理者/開発者のみ、即時保存、監査・版照合。設定OFFは他の業務通知に影響しない。
- 管理者メニュー「LINE通知履歴」、月別・種別、時刻/対象日程/対象名/人数/消費目安/受付成功・失敗・結果不明・見送り。受付成功≠到達/既読。自動通知以外の既存業務通知の履歴統合は将来拡張。
- 既存0時の日程公開・未定欠席化は維持。別の0 3 * * * UTC（正午JST）を追加候補とする。実行遅延10分まで、過去日の遡及不可。月次先行、30通予備、概算上限確認不能・未設定なら見送り。手動送信APIなし。LINEのリトライキー＋日単位永続claim、結果不明は自動再送しない。
- 技術候補：設定/個別設定/配信結果3表。配信許可フラグと承認済みgroup IDは別途隔離環境に安全設定するまで無効。グループ会話の保存なし。実際のグループ登録・招待・配信開始・本番別承認。既存47 GAS_ONLY・旧データ非移行。送信結果に関する名前と日程のみ管理者履歴へ、LINE ID/本文/トークン/グループ会話なし。
- LINE仕様: https://developers.line.biz/ja/reference/messaging-api/ （textV2 all mention / group count / quota / multicast）、https://developers.line.biz/ja/docs/messaging-api/retrying-api-request/ 。Cron UTC https://developers.cloudflare.com/workers/configuration/cron-triggers/ 。
