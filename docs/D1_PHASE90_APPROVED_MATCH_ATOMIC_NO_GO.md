# 第90工程：承認済み①B/②Bの架空SQLite単一トランザクション・監査全rollback（No-Go）

基準：2026/11/23 検証main `8ea936b49798fad8f0aa8c992777d06b83d49068`、[Issue #412](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/412)、[第89工程](D1_PHASE89_ACTUAL_GAS_MATCHCOMMIT_FAULT_NO_GO.md)、[確定仕様](D1_APPROVED_OPERATION_MATCH_ATOMIC_POLICY.md)（2026/11/21承認①B/②B）、[旧元データ非移行の最新確定](D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md)。

## 今回の範囲

[完全架空SQLiteモデル](../d1-staging/phase90/fictional_approved_match_atomic.py) は `sqlite3.connect(":memory:")` を**内部で生成**し、現候補20表DDLをそこだけに適用する。架空の`SYN-`日程・actor・revision・操作IDとJSONだけを挿入。**Cloudflare API/実D1/GAS/Sheets/LINE/Driveにはアクセスしない。** このコードは実Workerへのimport/route・本番マイグレーションの候補ではない。

承認済①Bでは、同じ`operation_id`の再送を`operation/actor_member_id/target_id`の3条件で照合し、さらに試合監査表のactor/practiceIdを照合する。3条件が同じかつ監査が完全なら以前の結果を**無書込再現**、別actor/対象/operationなら`OP_ID_REUSE`拒否、監査が欠落なら`INCOMPLETE_MATCH_AUDIT`拒否。操作IDの再利用を更新で上書きしない。

承認済②Bでは、`BEGIN IMMEDIATE`内で以下を**1つのSQLトランザクション**に保つ。

1. 同一操作IDの先行確定/不一致照合と、試合セッション版数の現値確認。
2. 新revisionの架空チャンクを`staging`挿入し、`ready`へ変更。
3. `UPDATE match_sessions ... WHERE practice_id=? AND session_version=? RETURNING practice_id`で**更新対象1行**を確認、有効ポインタと版数を切り替え。
4. `match_operation_audit`と`operation_audit`の両表に同じoperationId/actor/対象IDの履歴を追記。
5. 全条件成立ならCOMMIT。それ以前の人工障害・SQL制約異常・監査trigger失敗ではROLLBACKし、旧active、旧revision、両監査表を**全て不変**にする。レスポンス消失後の再照合では、同一操作IDで二重登録せず保存済み結果を返す。

[第90テスト](../tests/check-d1-phase90-approved-match-atomic-offline.py) で各5段階の例外、監査trigger RAISE(ABORT)、孤立した監査一意キー、既存`operation_audit`に対応試合監査なし、別actor/対象/operation、同一操作再送、期限外・更新版競合、COMMIT後ACK消失、架空以外のID拒否、UTF-16テキストエンコードの未解決ケースを検証する。

## 第89までのGAS実関数との対比

- GAS `matchCommit_` は段階的な複数Sheet操作で、後段の失敗で途中の`staging`/`ready`が残り、ポインタの新値と監査未追記が両立し得る。**GASコードは変更しない**。
- D1へは監査失敗`catch`と、クライアント側read/compute/writeの非原子的な成功判定を移植しない。本工程の架空SQLiteが成功しても実D1 native `batch()`やCloudflare WorkersのCAS/認可/リトライ・真正なSHA/履歴保護が証明されたわけではない。
- UTF-16サロゲート境界・JSON元コード単位とSQLiteのTEXT/Unicode文字列の同値は未実証。今回の原子候補は**ASCII架空fixtureだけに制限してfail-closed**する。実際の日本語の氏名や試合メモの保存可否を本候補で判定したり、日本語を禁止する正式仕様にしてはならない。第87/88のraw SHA診断とは別の未解決の設計事項。
- ユーザー確定の旧Sheets/Form→D1非移行に従うため、旧実SHA46件/旧日程データを読み出して再計算・移行せず、新D1への業務データは完成画面から**新規入力**する。旧データとの行順/値同値を本番データ移送の入口に再採用しない。

## 停止・承認境界

現47業務APIは`GAS_ONLY`のまま。元2実D1、業務Worker/GAS、LINE/LIFF、Google Drive、実本人・管理者・開始残高、Secrets、本番は**未変更**。未統合保護PR #42/#96/#100/#102、親Issues #219/#227、[未公開日程閲覧のユーザー判断 Issue #384](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/384)を保持する。

[第90専用CI](../.github/workflows/d1-phase90-match-atomic-offline.yml) はPhase89〜74、47 GAS_ONLY、収支確定順・退会も合わせて回帰。実Cloudflare D1/実LINE OIDC・実管理者/開始残高/実データ/本番の操作は**今回の承認範囲外**であり、次のユーザー判断が必要となる。実D1に仮パターンを流しただけで正式cutoverを承認済みと報告してはならない。

## 初回コード＋PR記録CI成功の証跡（2026/11/23）

[PR #413](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/413)、head `bb091981b2586a442ae3760f67ea9a53bf16c6b5` に対しGitHub commit check-runsで4/4 completed/successを確認：[Phase90＋89〜74/47 GAS_ONLY/会計順/退会 #45045918176](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45045918176)、[D1 schema #45045918188](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45045918188)、[continuity #45045918334](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45045918334)、[spec #45045918215](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45045918215)。Phase90専用ジョブの個別ステップもすべてsuccess。GitHub Actions実行一覧に反映遅延があったが確認済み。docs追記後の最終CI/main統合は別途確認。実D1/Worker/GAS/LINE/LIFF/Google/実機・本番は本工程では未実施。

## 第90工程・最終PR CIおよび検証main / Pages確定

[PR #413](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/413)最終head `c2ceb4274b1026ee0748c463e2ed39d9b446e0af` の4/4 completed/success：[Phase90〜74/47 GAS_ONLY/会計/退会 #45046071755](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45046071755)、[D1 schema #45046071766](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45046071766)、[continuity #45046072153](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45046072153)、[spec #45046071847](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45046071847)。検証main `fc7f92c7d50d3b2804caf961e9458f6ceb5ba249` にsquash統合、[Issue #412](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/412) closed。main [Pages #45046115868](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45046115868) completed/success。次の現行仕様との競合は[Issue #384](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/384)、実D1/本人・実初期設定・本番は別承認。実運用Worker/GAS/元2 D1/LINE/LIFF/Drive/実機/本番は未変更。
