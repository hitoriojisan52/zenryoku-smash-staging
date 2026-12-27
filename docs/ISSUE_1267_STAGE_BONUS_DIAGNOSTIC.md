# #1267 検証専用ボーナス移行診断・次段階設計

## 正本と承認
- 12/28 01:18 JST：ユーザーが検証専用経路整備・CI・独立レビュー1回・条件付き限定読み取り診断1回を承認。診断に必要な条件付きmain統合を含む。**実差額付与、3回式有効化、実書き込み、本番、LINE実通信は未承認**。追加課金なし。利用枠取得不能、厳格節約。
- #1268 main `e72a69b2923412c465cd8d76e5c05de298251af2` [検証配備・稼働照合](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1267#issuecomment-8124778317) 成功、CI6/6、独立評価0。本番V30。現時点の検証5回式。過去分の実行機能はまだAPI/Cron/workflowに接続しない。
- 既存の診断経路 `stage-parking-feedback-aggregate-once` と fresh quota / 70%・共有排他 queue:max・単回初回pushを再利用。別のDB・秘密・権限を追加しない。新しい診断ファイルは通常Worker配備のpaths外、既存資産は変更しない。

## 単回読み取り
1. 固定first parent e72a69b…、mainへの最初のpush、正確な先頭行 `#1267 approved stage bonus diagnosis once`、GITHUB_RUN_ATTEMPT=1、対象一致、既存環境。局所CI・独立レビュー・未統合他作業なしが統合条件。履歴により再実行を拒否。
2. 既存検証専用Account/DB/Worker、名前+UUID+バインディング、異なる既存トークン、latest main・固定済み報酬/無料枠実ソースを照合。fresh Analytics は特別診断70%（3,500,000 read/70,000 write）、500,000 readの診断余地を確保、NO_DATA・不明/レート・環境不一致はSELECT前STOP。D1 queryは固定1回、未知結果再送禁止。
3. SQL内の検証専用marker・setup ready/generation2・active運用、移行受領証未作成、入力件数の上限（100有資格、150会員、10000台帳等）＋相関読取の安全目安30万を満たさない場合は正当な結果を出さない。既存の `mySmashRewardPending` が返す実SELECTからソース照合を再利用。正規会計確定受領証を一回集計して件数1を要求。過去有効実績の正味練習・ボーナスを実計算し、旧5回式の厳密一致、不正値、対象外の正当残差を検証。
4. 出力は対象人数、正当差額のある人数/枚数/最大枚数、対象外人数/残差人数、未精算/不整合人数、D1 rows_read/written、直前のaccount集計値だけ。個人ID/LINE ID/氏名/履歴原文/認証情報は返却・出力しない。結果・件数・上限・型を厳密検証、rows_written=0必須。実測readが500,000超、日付境界、最新main変動、不明応答の場合STOP。診断だけで実行許可にはならない。D1 rows_readの事前厳密上界は不明なので余地とSQL入力境界を設け、実測と区別する。

## 次段階（実行未承認）
- 予定診断結果を見て、実行対象・差額、実測消費、元データ不整合の有無を確認。通常参加報酬が未精算なら移行実行では補完せず原因を解消して別判定。正当な対象外は現有残高維持。
- 実書込みを露出/実行する別PR・承認済み固定実行経路が必要。既存の verified LIFF 管理者/開発者セッションと `previewPracticeBonusMigration`/`applyPracticeBonusMigration`/`finishPracticeBonusMigration` の原子的権限・源泉証明を再利用。GitHub単回経路なら正当なPO許可・環境・実行者・対象の証明を別途設計し、LINEユーザーIDを推測・成りすまししない。既存の対象/排他/版/初回/無料枠/非再送の条件を守る。実行前には固定対象と事前診断結果との差異を確認し、台帳・不変受領証・集計を照合。1回最大5人、0差額書込なし、差額正のみ、結果不明は同一操作の受領証照会で確認。最後に対象者残差0・旧式の対象外残差スナップショットを厳密照合してグローバル切替。旧V30の無条件切戻し禁止、互換候補56e3f6e…を使用（実復旧は別承認）。本番経路はこの検証専用診断から触れない。
- 検証3回式への切替後、A1/A2/A3をまとめて実機確認。A1/A3の実書込みテストは対象・復元方法を明示して別承認。検証のみで本番承認とはしない。

## 架空検証
- `tests/check-stage-bonus-migration-diagnostic-once.cjs`: 実DDLのSQLite・実精算と移行previewとの集計一致、過去8/5/3/0回、排出OFF、重複確定証跡、未精算、旧式不正、対象外残差、100人/101人境界、検証/対象/単回/無料枠/不明応答/書込検出、出力型/個人情報非出力を確認。
- 100人架空SQLite実行約50ms（実D1利用量ではない）。CI・独立評価は候補SHAごとに確認。実D1未実行。

## GEN3 — 検証のゼロ差額・一度だけの切替候補
- [前診断証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1267#issuecomment-8125902267)：#1269 main d979d8d53da582935976a6b2e17c18027ed5bf67、CI3/3、独立指摘0、run52141693750/job161232016833。ready1、有資格14・zero14・pending0・不整合0・対象外0・inactiveHistory6、差額0、D1 read5344/write0、事前account read425366/write3。単回診断消費、再診断を漫然と起動しない。
- [PO 02:22 JST承認記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1267#issuecomment-8126166896)：検証限定経路・品質評価1回・条件付き切替。今回は個別付与なしのため、既存の検証専用stage fixture同様のGitHub ownerの明示承認/既存Environment/固定親・正確題名/初回/共有排他によるシステム操作を採用する。LINEセッションを生成・捏造せず、ユーザーの権限や認証経路に手を加えない。実行主体は明示的な非会員システムID（SYSTEM-STAGE-BONUS-V3。現行/退会会員IDとの衝突を拒否）。既存不変admin receiptにPO承認記録、診断run、実行run、HMACを残す。ユーザー本人が操作したという虚偽の監査記録を作らない。
- `stage-bonus-activate-zero-once` 新規workflow: main固定親 d979d8d…/first push/run attempt1/owner login+ID/同じtriggering actor/正確先頭題名 `#1267 approved stage zero bonus activation once`/github-hosted/既存stage Environment/queue:max。CI・独立評価が合格した固定版だけを統合する。通常Worker配備対象のruntimeは変更せず、DB/UUID/Worker binding・fresh Analytics70%と実行余地を確認。既存stage fixtureで実証済みのD1 REST batchを一回だけ利用（公式 [D1 Query API](https://developers.cloudflare.com/api/d1/methods/query/) / [SQL transactions](https://developers.cloudflare.com/d1/sql-api/sql-statements/)）。差額付与や業務APIは接続しない。
- 診断と完全同じ集計・3回式受領証未作成・管理版と受領証数・actor衝突なしを**同一batch内で照合**し、不一致ならSQL失敗で停止。合格時のみ既存形式のグローバル切替受領証INSERT1件（excludedResiduals空配列、恒久ルールを参照）、管理版UPDATE1件（受領証版の一致を条件に1増分）。既存ジャーナル・会員・会計への変更なし。直後の同一batch内の読み戻しで現行14名の3回式・管理版・receipt/HMAC一致を検証。ACK・結果形状・rows_written（インデックスを含むD1計測と論理二変更を明確に区別）、無料枠・現在mainを照合して完了。通信/ACK/結果不明時は再送せず、別の安全な読み取り照合を判断。今回の許可を本番や差額がある場合に流用しない。
- 実DDLの架空SQLiteで14名・差額なし・6履歴、2論理書込みのみ、ジャーナル/会員不変、全体witness/3回式、再実行拒否、各処理中断で原子rollback、集計・対象・版・actor・marker差異拒否、owner固定初回・無料枠・結果不明時非再送のテスト合格。実際のD1実行はCI/独立評価後の承認条件合格時のみ。
