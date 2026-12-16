# 操作履歴の横断統合・連続操作集約 — #834
2026-12-03 ユーザー承認 / GEN1 / 基準 d7dbf3edb07cf64e4ededeb16cec3136bb65f915
候補。旧API・書込・認証・監査原本・既存本番ゲートを維持。D1/実データ/本番未操作。
## 候補
- operation_audit、マイ☆スマッシュ本人/管理、チケット自動増減、大会当番・エントリー（休止解除なし）、定時LINE通知・大会通知送信履歴を参照。既存履歴の複製を行わない。
- v2はsource + timestamp + rowid の固定順序、50件。旧v1と互換。利用者別/全利用者/自動処理、分類、5分間隔・同一JST日・同一実行者・必要な対象・連続操作のみ折畳み。既存重要操作を挟んだら分割。読み込み済み件数と表示。
- 取消/停止/LINE API受付と本人到達を区別。生JSON、hash、LINE ID、自由備考・画像を返さない。
## 状態
候補ソースと架空SQLite/JS回帰を保存。全API棚卸し、既存実スキーマとの完全対応、権限・エラー・ページ境界・SQL実行計画/rows_read、全導線/ブラウザ/UX/独立レビュー、CI、保全・検証配備は未完。とくに過去専用監査にない操作、カード既読扱い、通知個別明細、利用者一覧の横断最終日時、日程削除後の表示情報、失敗・結果不明の監査、その他分類の詳細は追加確認。実機は配備成功後。実測無料枠/本番初期化と共有排他を照合するまで統合禁止。
次：実スキーマでテスト実行、検出差分修正、必要最小限の回帰、独立保全と最新main競合確認。

## GEN1 自己レビュー追加
- 2026/12/03: auth-bff実ルートと主要writerを照合。member.apply は登録前の本人で actor NULL。全利用者に表示し、自動処理に混ぜない。自動初回チケットreceiptはjournalを優先、autoInitializedは自動カード作成として独立、managedUrAutoは自動作成と明示。match.changeのrestoreを復旧表示。未知抽選結果を成功とみなさない。
- Node相当のV8で実候補からimport以外を評価（認証/DBはstub）、ガチャ成功・停止・取消、秘密非表示、system、連続/重要操作挟み/JST境界8/8。SQLite・実権限・ブラウザは別。新規回帰を既存offline CIに追加（main push/実環境は未実施）。
- 未対応確認: my-smash/mark は既読UI状態のため業務監査対象外候補、認証/閲覧/検索も除外候補。失敗や結果不明の記録は元ソースのcommit/claim/cancel有無を確認、存在しない履歴を捏造しない。会員登録前と退会後の照合、通知詳細、集約のページ/フィルター境界、既存全テスト、D1 query plan/索引と無料枠を確認する。

## 初回CIとUX改善
- head b22ffa01: PR #835、SQLite/純JSの unified audit candidate regression PASS（run47000685435）。D1 schema 2件成功、continuity run47000685286はACTIVE_TASK/SESSION_HANDOFF同時変更不足で失敗。本索引追記で修正。
- 更新ボタンをタイトル右の閉じる左に配置、検索は読み込み済みと明示、日付区切り、折畳みサマリの対象日程、ページ追加時の開閉状態、エラー再試行、権限解除の画面消去を改善。新規Chromium回帰を既存CIへ結線。
- 索引確認: baseline migrations/0002とphase38、Smash/entry schemaを照合。多くの専用履歴に時刻＋actor索引がない。LIMITは返却件数制限で読取行数上限の証明ではない。D1 rows_read/rows_written、必要索引と既存本番スキーマの影響を別途評価し、無断DDL・大量計測は禁止。
- 業務操作棚卸し: auth-bff の memberWrites/collectionWrites/participationWrites/matchWrites/receiptManagementWrites/mySmashWrites、個別 schedule add/edit/confirm/delete、ledger/change、receipt/upload、tournament/change/cancel照合、entry writes document-save/profile/rank/notice/tournament/application、developer enrollment/PIN/passphrase/group config、setup、cron/notifications を確認。read-only・mark・認証セッションは対象外候補。追加調査の残: 自動申請/初期化の帰属、個別の失敗/結果不明・通知明細、未知新規API検出の機械化。旧47 GAS_ONLY・大会休止・本番不変。

### 第3改善：画面終了競合（2026-12-03）
- 2回目head 22401a76: schema/継続性3/4成功、業務CI 47001445736のChromium timeout。ローカルChromiumの架空データ・最小DOMで同じシナリオを再現（stage 11）。前の詳細dialogの遅延closeイベントが次の詳細をクリアする競合。修正: 一覧と詳細の読取世代分離、明示的終了時の同期クリア、再表示時の遅延close無視、切断されたdetailsのtoggle無視。架空データのローカルChromium14段階成功。CI本体・実機とは区別。
- 最新main c6bbdad7 (#836) の新30%注意・既存NO_DATA/通常配備90%/排他等を維持。未統合。UTC日次境界後の現枠・読取量の予測未確認、追加配備/実DB操作なし。3回目CIと対象版・並行作業の照合、実枠、読取計画が統合/配備前の条件。ユーザー再承認不要（本番は別承認）。

## GEN2 続行（2026-12-03）
第3候補 d36fb53 CI4/4成功。main c6bbdad7/#836、#840通常配備復旧と#839領収書候補を確認。productionSchemaPartsはoptional entry schemaを意図的に含まない。既存の本番DDL fingerprint・休止設定を変更せず、許可済み名前だけのpragma_table_listで全欠落と完全存在を区別し、部分欠落は失敗扱い。既存記録が残る休止環境でも閲覧可能。取得対象分類以外のテーブルを検索しない、ページcursorの時刻条件を単純化、利用者一覧のactor別MAXを1回の集約へ変更。新規テーブル/索引/履歴二重記録なし。架空DBの既存回帰に正本の空本番schemaとentry候補schemaでの読取検査、schema部分欠落拒否を追加。通知処理状態を分類・成功/失敗/結果不明に分け、receipt claimを完了とみなさない。実D1のrows_read/索引必要性・既存配備復旧、全機能の過去未記録イベントの網羅性は別判定。実配備/本番操作なし。

### GEN2 性能モデル・CI修正
- ローカルSQLite 3.46.1、50名・週1回52回・1人月25回ガチャ仮定。core 5,200 / draw 15,000 / ticket 2,600。簡略同形SQL（全結合・他source省略）のVM命令100刻み比較: member一覧 1,056,300→95,400（結果同値、約91%削減）。all/all 146,200、all/smash 108,900、member/all 35,700、member/smash 2,800。仮想時刻・actor時刻索引では各5,000/2,800/3,600/1,200（全結果同値）。現行索引なし全件scanが残るため、実D1 rows_readとは区別。通常操作の索引書込増加・既存本番schema固定/検証DDL手順を踏まえ、索引は自動導入しない。利用者一覧単回集計・不要分類scan排除は実候補。
- 58893169 CI3/4。業務47003547718は新テストがentry schedule migrationを省略したため失敗。既存tournament-entry-deployment-witness.migrationSql()の順序を再利用するよう修正。空本番schemaの読取検査までは通過。修正後CI未確認。別タスク#840の復旧ゲート・実枠・並行本番を確認するまではDraft維持。実環境操作なし。

## GEN3 現行main追従・網羅性ガード
- 基準 main f82ea979、前候補8ff12a60 CI4/4成功。別作業の配備workflow・ACTIVE_TASKを最新mainから再構成し、既存変更を保持。原本・本番・実データ・スキーマ不変。
- 追加投影：managedUrAll/managedFixed、管理取消対象、実際の大会書類mode、エントリー申請、ガチャ停止理由、収支確定等の明示。領収書claimと完了を返却page内で既存rowid/terminalId/claimId/target/typeにより照合し、未完了・照合不一致を成功扱いしない（領収書復旧の書込は別タスク）。自動付与は既存journalの同一付与契機・同一時刻・kindのみ表示集約、正本/残高不変。生ID/ハッシュ/理由自由記述は返さない。全専用source投影・秘匿・領収書claim3状態・自動付与集約回帰を追加。
- 現行native業務操作を棚卸し: member apply/decide/edit/role/withdraw/manual registration→core、schedule add/edit/confirm/delete/auto→core、attendance/participant/visitor→core、payment/category/adjustment/expense/cash/ledger→core、receipt upload/trash/reconcile→core claim/terminal、match create/change/delete/restore/share/revoke→core、developer enrollment/PIN/passphrase/self role→core、notification settings/group config/bind/business claim/result→core、定時通知→runs、smash profile/draw/exchange/cancel→operations、admin change/lookup cancel/managed save/lookup cancel→admin operations、settle/entry rewards→journal、tournament change/lookup cancel→tournament operations、entry document/profile/rank/notice/tournament/application→専用operations、entry delivery→専用delivery。初期設定→core。read/検索/表示/認証セッション/未稼働mark/取消指定なしlookupは監査追加対象外。実操作確定前の入力拒否や通信断は記録が存在しない場合に履歴を捏造しない。既存claim/result_unknownを優先。旧47 GAS_ONLYおよび休止機能を変更しない。
- 実ソースの明示writer set 6+entry 1、route literal 109種類を固定レビュー基準として既存回帰に追加。新規経路やwrite set変更時に分類・記録方針の見直しを要求する静的検査であり、全実行時操作の証明ではない。動的追加や新しいwriterは別途レビュー。実際の失敗/結果不明の未記録操作は遡及不能。独立AI評価/実機/実D1実測は未実施。

## GEN4 実機NG復旧（2026-12-03）
- 全利用者／直近30日／すべての操作の取得失敗。配信成功と実機成功を区別、実エラー詳細なしで根因断定しない。
- catalog単回sqlite_master、正規空/legacy/currentのみ許容、曖昧JOIN解消、履歴専用氏名参照、固定理由だけを公開。従来権限、会計、receipt.abort、DB/本番維持。
- 架空SQLiteのhandler/権限/legacy/集約回帰。既存通常配備の対象/排他/当日quota後・upload前に全利用者SELECTの集約検査を追加、名前・ID・生JSON返さず、匿名v2拒否も追加。実LINE本人確認とは別判定。

## GEN5 D1式制限の恒久対策（2026-12-03）
- #848 main ac325c6f、実配備47028459525はupload前に停止。catalog 8件正常、続く9,324byte統合SELECTでD1 EXPRESSION_LIMIT（CLI診断分類はexpression tree/too many terms/parser stack）。当日890606 read/277 write、既存読取49件59037/0、配備なし。巨大SQLは実環境で成立しないことを確認、ただし元の実機エラー詳細未取得のため同一根因は有力と区別。
- 1source/1SELECT・必要JOINのみ、各51件、全sourceを単一認証fence batchで取得。SQLite BINARYと同じ時刻/source/rowid降順のWorker mergeで厳密global top51。全10・自動6、空scopeも権限確認、失敗/権限失効時にpartial pageなし。既存カーソル、集約、履歴/機密投影、会計/領収書V2/DDL不変。別sourceのSQLをUNIONしない。
- 架空SQLiteで120件追加・時刻同値・複数ページを独立UNION oracleと比較、旧/現/空schema、個別失敗/権限失効、全source statement長とクエリ数、実配備前の16以下source別aggregate witnessを追加。実データ行のログ出力なし。既存fresh quota/共有排他/最新mainでのみ配備、旧run再送禁止。本人認証後の実機受入は別。

## GEN6 最終操作・期間追加（2026-12-03 承認済）
- #852 7a161bbd、Worker47030905491/Pages47030903922成功、実D1 16 source witness、ユーザー実機「実装機能に問題はありません」で既存機能受入。追加2点の提案をユーザー承認。
- 利用者一覧の「最終操作」は本人操作履歴の全10 source（大会記録領域なし時4）の全期間MAXを個別SQLで一括fence読取し、Workerで利用者ごとに統合。自動初期化・付与・通知受信・管理者操作の対象者は本人の操作としない。退会者含む既存一覧・未記録表記維持。DB書込/DDLなし、追加の集計読取は実配備で計測。1/7/30日間=24/168/720h、初期30日、全期間維持、選択変更時カーソル初期化。旧v1は不変。
- 既存実SQLite/Chromium回帰へ境界・全source集計・未操作/自動/退会/失権/部分失敗、期間選択を追加。通常配備の既存fresh quota/対象/排他内でMAX source別aggregate witness追加。実機・独立評価は別判定、本番別承認。

## #838 任意領収書の監査分類（候補・未配備）
新規 receipt/optional-stage は receipt.optional.stage と receipt.optional.ready を core/finance へ投影する。準備・保存済み準備を添付完了とみなさない。receipt/optional-attach の確定は既存 receipt.claim + receipt.attach を同一batchに記録する。準備失敗・期限切れ・応答消失を成功と表示しない。ファイルID、ticket、hash、原本JSONは返さない。ルート棚卸しと架空投影回帰を更新。実配備witnessと旧pending整理は別判定。

## #1144 権限切替画面の監査分類（候補・未配備）
`developer/role-switch` の status は本人の現在権限読取、begin は期限付き確認の準備、confirm は既存 `developer.self_role` の確定操作。LINEと同じpin state/試行イベント/操作監査の原子batchを使用し、別の履歴や成功扱いを追加しない。成功時だけ既存 `developer.self_role` をcoreへ投影し、開始/失敗/期限切れ/ロック/結果不明は成功として投影しない。パスフレーズ・セッション・ticket・event hashは既存の非公開扱い、履歴にはfrom/to/versionの既存投影のみ。ルート静的棚卸しを更新する。実配備・本番は別判定。
