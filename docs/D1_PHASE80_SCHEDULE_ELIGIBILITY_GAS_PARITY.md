# 第80工程：日程一覧/参加連絡/ビジター・参加者一覧の対象日程の現行GAS直接パリティ（架空・READ ONLY）

**起点**：2026/11/22 main `64044125c10314fc1f951574c34749fea28836cd`、[Issue #385](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/385)、公開範囲の判断保留 [Issue #384](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/384)。第79工程の現行 `schedule.list` の「未公開も表示」を維持。

## 現行GASの実コードにより確認した違い

| 現業務API／処理 | 出典 | enabled=false | 日付 | 並び |
| --- | --- | --- | --- | --- |
| `schedule.list` | `scheduleList_` / `scheduleRows_` | 当日以降なら返す | `date>=today_()` | date→startTime |
| `attendance.mine` | `attendanceMine_`→`practices_` | `practices_`で除外 | `date>=today_()` | date→startTime |
| `visitor.practices` | `visitorAvailablePractices_`→`practices_` | 除外 | `date>=today_()` | date→startTime |
| `visitor.mine` の日程候補 | `visitorMine_`→`practices_`→`visitorPracticeOptions_` | 除外 | **過去日を含む** | 元の `practices_` の物理順 |
| `participant.list` の日程候補 | `participantList_`→`practices_` | 除外 | **過去日を含む** | date順 |

全47 APIは引き続き `GAS_ONLY`。上記の全読取は実行入口 `member_(ss,body.lineUserId)` の有効登録照合の後で行われる。管理者専用 `visitor.admin.list` はさらに `member.role==='admin'` を検査。認証済み会員は自分の `visitor.mine` に自分が提出した申請のみ表示できる。

**注意：** `schedule.list` への未公開日程表示と、参加連絡やビジター登録への**対象外**は両立している。値 `enabled=false` を公開範囲の異なる画面へ一括適用・一括削除してはいけない。

## 参加可否と「表示可否」は別

- `attendance.submit` と `visitor.request` は `practice_(ss,id)` を利用し、`enabled=false` は対象ID不一致と同じくNOT_FOUND。過去日/対戦表作成済/収支確定済みなどは追加の保存拒否がある。`attendance.mine`の `locked` は試合作成/収支確定による。**`visitor.practices`の選択肢には、収支確定済み・試合ロック日も表示し得る**ため、候補表示だけを登録許可と解釈しない。
- `visitor.mine`の日程候補は過去の申請を参照できるよう、過去日も含む（自分の申請一覧は本人IDで絞る）。`participant.list`も過去日程を含めて選択できる。一律の未来日条件で過去記録を消さない。
- `practices_`単体は日程ID/日付の重複行を拒否していないが、`practice_`は同じIDが2件ある場合にNOT_FOUND拒否。`scheduleRows_`側は日程ID/日付の重複をSETUP拒否する。**読取系の破損データ時の差は現行の実装上の相違であり、今回無断でGAS/D1へ変更を入れない。** 将来の業務D1 schema/読取・保存の重複保護を判断/検証する際は影響差分として扱う。

## 今回の架空実装・検証範囲

- [純粋な架空日程対象モデル](../d1-staging/phase80/practice-eligibility-fixture-only.mjs) はD1候補列をGASと同じ7項目へ写し、画面ごとの `enabled` / today / sort / ビジター5項目への投影を行う。架空会員マーカーは**実本人認証ではない**。
- [現GAS関数の直接テスト](../tests/check-d1-phase80-scope-parity-offline.cjs) はGitHub上の実 `member_`、`practices_`、`scheduleList_`、`attendanceMine_`、`visitorAvailablePractices_`、`visitorMine_`、`visitorAdminList_`、`participantList_`、`practice_`をVMで抽出・架空日程/本人/収支状況だけで実行し、候補の一覧投影と厳密比較する。未公開表示と受付対象外、今日境界、過去の日程、本人/退会・重複認証、管理者権限、収支/試合ロック、重複参加記録や破損重複日程を検証。
- [専用CI](../.github/workflows/d1-phase80-eligibility-parity-offline.yml) は第79/78のREAD ONLY/第77〜74監査・復元No-Goと47 API・会計順/退会回帰を実行する。

**停止条件**：旧Sheets/Form→D1移行0。実GAS/Worker/D1/Google Drive/LINE/LIFF/実本人/管理者・残高/Secrets・本番には接続しない。47 API `GAS_ONLY`、既存業務/公開範囲は変更しない。第79/80の架空CI成功は実LINE認可やD1 API動作を証明しない。Issue #384は選択待ちのまま。保護PR #42/#96/#100/#102、親Issue #219/#227を維持。

## PR/CI最終証跡（2026/11/22）

[PR #386](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/386) head `6c68fc37d363c5ad98783ad4b7972637d1d14b23` のオフラインCI 3/3 completed/success：[Phase80専用 #45032171230](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45032171230)、[D1 schema #45032171094](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45032171094)、[development continuity #45032171091](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45032171091)。検証main統合 `f6cc5522b3dfae15175354f5d064f3b98896f4c1`。CIは架空GAS関数のテストであり実GAS/LINE/Cloudflare D1への接続確認ではない。
