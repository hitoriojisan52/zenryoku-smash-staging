# #914 操作ログ全幅・最終アクセス GEN1
承認: ユーザー「OKです。進めて下さい。」2026-12-04。基準 1e4bc7f2391968cb51cce25026c225d52418c4e4。#834 既存受入済み。
- 一覧/詳細を既存の幅 calc(100% - 16px), max-width 920px グループへ。Sky/title/ボタン/履歴検索・ページ・権限を維持。
- 既存 session window は idle security の記録であり閲覧に転用しない。別の member_id/UTC秒の最新値のみ。active と本人 binding、5分 SQL guard、逆順/同時競合、退会時は既存行保持し新IDに転用しない。元履歴は不変、最後の本人操作と MAX を取り、由来を区別。
- 既存 transport の auth/session と Tall view-fast に可視初回/本人gestureのヘッダ候補、60秒以内、成功後5分 client抑制。新規通信/heartbeat/保存なし。サーバー時刻・既存セッション fence・waitUntil 非阻害。LINE署名/宛先/単回・新鮮eventの既存経路から本人のみ。自動・受信・代理対象を記録しない。
- flag APP_NATIVE_LAST_ACCESS_ENABLED + 検証専用origin + 既存 business/member/stage 条件。未有効時既存応答/ラベルを維持。新規候補DDL未適用。実本番/旧API/実データ/旧監査変更なし。
- 残: 既存CI、実ブラウザ幅・foreground fixture、LINE auth/再送/非阻害とD1 fence回帰、純ローカル画面だけの閲覧・全導線棚卸し（休止大会は起動しない）、本番生成器の保護、配備用の限定 schema preflight/witness/flag 有効化・fresh quota/排他・最新main/並行#910/#906照合、独立差分保存。未適用の表があるため flag を先にONにしない。過去閲覧遡及不能、記録がないときは操作由来を明示。ネット通信のない画面閲覧は現候補では記録されない。完成判定は配備成功と実機後。
