> **【第35工程で繰越基準日Aは正式承認済み・本書のA/B回答待ちは終了】** 元2行目のopeningは**最初の実収支日と同じ日を技術基準日**とし、同日ではkind=openingを最初に並べる。元繰越発生日の史実を捏造しない。実データ移送/本番反映未承認。[最新確定仕様](D1_APPROVED_TECHNICAL_OPENING_ANCHOR_POLICY.md)／[Phase35設計/次に確認する元B/I保存方式](D1_PHASE35_OPENING_AND_LEGACY_EXTRA_FIELDS_PREFLIGHT.md)。以下のA/Bは当時の検討履歴。

# 第34工程：旧G保持・全日程非公開移送・管理者明示公開の設計と次の繰越日付判断

作成日：2026/11/22。開始時main `7ac8ab3b5e13e83a33fba3c36de52682c590e56b`。参照：[README](../README.md)、[ACTIVE_TASK](ACTIVE_TASK.md)、[DEVELOPMENT_CONTINUITY_POLICY](DEVELOPMENT_CONTINUITY_POLICY.md)、[SPEC_PRIORITY_POLICY](SPEC_PRIORITY_POLICY.md)、[SESSION_HANDOFF](SESSION_HANDOFF.md)第135–136節、[DEPLOYMENT_AND_USER_ACTIONS](DEPLOYMENT_AND_USER_ACTIONS.md)、[2シート正本](D1_APPROVED_TWO_SHEET_CUTOVER_POLICY.md)、[第33工程の元G実測](D1_PHASE33_EFFECTIVE_ROWS_AND_SCHEDULE_FLAG_PREFLIGHT.md)。GitHub main・未統合PR #42/#96/#100/#102・Issue #205・最新Actions/Pagesを確認。

## 今回確定した選択A（第33工程Bは不採用）

- **元G=`練習日程マスタ`の「参加者一覧作成」**は移行時の出典証拠としてboolのまま保持。日程が公開されても元値は変えない。別保持の案は`phase34_source_schedule_trace`で、**実D1の正式migrationにはまだ追加していない**。
- D1 `practices.enabled`は、**元G=trueであっても必ず0**として初期移送する。過去練習・当日/未来の日程、G=true/falseの区別なく、移行そのもので日程公開/参加受付をしない。0を既存本番日程に無断適用するものでもない。
- **正式稼働開始を別途ユーザー承認した後**に、本人認証・有効会員・現在のadmin権限・二段階の明示確認をした管理者だけが対象1日程ずつ公開できる設計とする。未確定の公開条件/日程への参照・集金/会計連動・操作重複には**拒否/保留**。成功表示は実保存・会計整合・監査の終了を確認してから。
- 新しい管理者公開フローは**検証用の架空権限ゲート/SQL監査構造の提案**であり、今は実Google Sheets、Cloudflare D1、GAS、Worker、LINE/LIFF、公開APIや本番を書き換えない。旧3シートサンプル、架空21タブの実データ取り込み、個人別旧出欠/支払/会員の移行は不可。保存期限を定めず、容量等の問題時に改めて管理者・ユーザー判断する。自動削除しない。

## 旧G列は公開権限ではない — 収支連携が実装上の重要制約

実`gas-staging/コード.gs`の`scheduleChange_(...action==='confirm')`では、同一開催日重複、期待version、現在公開済みや過去日の変更禁止、公開対象より後にある確定会計行、収支P-IDの重複/日付/種類の整合性を確認。公開前に必要なら`P-<practiceId>`収支行を作り、`balanceRecalc_`で後続の確定済み残高を保護してから日程公開する。今回既存2シート`全体収支管理表`を独立に移送する設計なので、対象行がすでに移送されていれば重複させない。**公開と必要な収支作成・監査の同値性と原子性が完了するまで実公開は禁止**。

架空JSゲートは未ログイン・期限切れ/なりすまし・退会/降格・client role偽装、本人未確認の切替、対象不一致、既公開・Version競合・過去日、複数/欠落する収支行・公開日/種類/P-ID不一致・先行会計危険・後続確定済残高への影響、2回目確認不足、operation再利用を**保留/拒否**する。収支行なしの場合は`LEDGER_CREATION_NEEDS_ATOMIC_APPROVED_IMPLEMENTATION`に止める。**既存の検証用GASは公開時に収支行を作るが、このオフライン設計は実APIを追加していない**。

## 保存案のオフラインSQLite・JS試験

- `d1-staging/analysis/phase34-original-g-and-manual-publish-offline.sql`：既存候補20表DDLをSQLite **:memory:** に作成した後で、元`練習日程マスタ`の`source_row`と`source_g_list_creation`を別に保持し、手動公開しても更新・削除させないトリガと、個人本文を持たない公開監査（更新・削除不可、operationIdによる再送重複拒否）を追加する**設計用SQL**。移行先に`sourceG`を追加する方式の**実装上の候補**であり、Google/実D1には適用していない。
- `d1-staging/analysis/phase34-manual-publish-gate-offline.mjs`：旧G真/偽とも`enabled=false`の架空候補として生成、サーバーによる本人検証/実有効admin・日程確認・本番切替個別承認・収支ID/種別/状態・バージョン確認を模擬する純粋関数。**通過時も`canWriteRealD1:false`で実操作を許可しない**。
- `tests/check-d1-phase34-manual-publish-gate-offline.mjs`：真正なテストのみ正とし、偽装/無効管理者、未承認切替、操作対象不一致、Gの自動公開、過去日、収支欠落/重複、監査リプレイ、本人未確認を含む負例を試験。
- `tests/check-d1-phase34-schedule-provenance-sqlite-offline.py`：架空G=true/falseの2日程がどちらも初期公開0、トレースGの不変性、テスト専用の手動公開後も元G変化なし、失敗・二重監査のロールバックをSQLiteインメモリで確認。**実D1の本番書き込み・実会員/参加データ取り込みではない**。
- 専用CIで原G/初期enabled・監査・GASの会計確定順回帰をチェックするが、**GitHub Actionsのsuccessは実Worker APIの動作や本番反映の成功を証明しない**。

## 次にユーザーが判断する1点 — 全体収支管理表の繰越日付

第33工程で実`全体収支管理表`の**2行目（opening候補）に「日付」シリアルがなく、会計初期残高がF2にある**と確認。D1候補`ledger_rows.ledger_date`は`TEXT NOT NULL`、現行GASの`balanceRecalc_`は日付→opening/practice/reimbursement/other→rowId順。ここで実際には存在しなかった取引日を歴史上の開催日として記録してはならず、**基準日を技術的な会計起点**と明示して承認する必要がある。

- **A（推奨）**：**最初に存在する日付付き収支行と同じ日**を、openingの**技術的な基準日**として設定する。会計取引の発生日を捏造しない。D1の同日整列規則ではopeningが必ず先で、最初の収支行→以降の累計につながる。元`前月繰越`がいつ発生したかを確定した意味ではない。**元行のラベル、繰越残金、元2行目という出典を保持**する。
- **B**：ユーザーが別途指定する**明示的な繰越基準日**を設定する。最初の実収支行より後の日付や後続の確定会計と衝突する日は移行不許可。過去日付を勝手に推測/補完しない。

**どちらも繰越金額・収支確定順・負残高・実額の照合は必須**であり、A/B選択だけで会計行`kind`・`rowId`・version/現金確認I/開催時間Bが正確に変換されるわけではない。どちらも**本番移行/Google実データ変更・本番配信の事前承認とは独立**。
 
## 進捗の証跡
PR/CI/main/Pages/Workerビルドは作成時点で未実測。実測後にGitHub引継ぎへ追記する。
