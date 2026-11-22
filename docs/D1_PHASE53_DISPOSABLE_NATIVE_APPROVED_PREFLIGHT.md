# 第53工程：承認済み・完全独立な一時Cloudflare D1のnative権限CAS／復元検証

2026-11-22。起点main `1648adca00a9f5e271a3472704ac1ba866aedb56`。[Issue #296](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/296)。**ユーザーが第53工程について、既存D1・業務環境を保護した完全独立・新規・破棄可能なCloudflare D1で架空データだけの検証・復元・後片付けを明示承認した。** [第51工程の単一D1設計A](D1_APPROVED_SINGLE_D1_AUTHORITY_DESIGN_POLICY.md)とは別の限定実行承認。本番/実LINE/実管理者/実残高/47業務APIの切替は引き続き禁止。

## 最重要の実操作制限

- **今回のみの一時Cloudflare D1 2件**：`zenryoku-smash-p53-<Actions runID>-native`と`zenryoku-smash-p53-<runID>-restore`。現2 D1 `zenryoku-smash-staging-d1`・`zenryoku-smash-d1-atomic-fixture-stage` の正確な名前/UUID、元20表0件・架空fixture件数をREAD ONLYで比較後だけ新規作成。想定外のDBが1件でもあれば止める。元2 D1にはSELECT以外を送らない。
- **既存で専用に事前作成済みの非業務Worker `zenryoku-smash-p45-native-fixture-stage` のみ**、個別Worker Editor権限とGitHub Environment `d1-staging` を利用。その他のWorker/Pages/GAS/LIFF/LINE/本番へのdeploy/変更は禁止。Workerが旧マーカーのdisabled HTTP503・D1 bindingなし/Secrets0、または初期の安全なstarterでなければ、新しいD1作成より前に停止。すでに別テストが活動中なら実操作禁止。
- GitHub Workflowは**PRでは完全OFFLINE**、`main`への専用コード最初の安全統合時だけ1回remote jobを自動起動。`D1_PHASE45_FIXED_WORKER_ENABLED=true`、既存の`D1_STAGE_API_TOKEN`と`D1_PHASE45_SCOPED_WORKER_TOKEN`が有効な場合のみ実行。権限・Secret未設定なら**remote skipped（未実施）**であって成功ではない。新規権限/URL/Secretsをユーザーに貼る必要はない。
- 一時D1には **`d1-staging/phase53/minimal-new-app-fixture.sql` の最小`members`表だけ**と Phase51 UNAPPLIED候補権限/session/監査SQLを適用。旧Google/Sheets/Formsからのデータ読込・取り込みはしない。Phase51の歴史的20表D1業務候補は今回の実native検証DBへ適用しない。架空Member2名、匿名HMAC/ハッシュ、監査ケース4件のみ。
- 検証Workerは`P53_FRESH_DB`（新しいUUIDのみ）のbindingとrunID・使い捨てランダム`P53_PROBE_KEY`でルートを保護。**元LINE OAuth、実会員、業務API、操作ID/金額/日付を書込む機能を作らない**。一時的なworkers.dev URLは専用検証以外で案内/登録しない。

## 実Cloudflare nativeで確認すること

1. 専用Worker native `D1Database.batch()`で監査確認の一意CASを同時8要求：**一勝・七敗**かつ監査イベント1件。
2. Phase51 `p51_ack_event_atomic` triggerのイベント書込みを意図的に失敗させ、ACK行もrollback。失敗トリガーは当該実行専用D1内だけに作成/削除。
3. D1 native `batch()` 2文の2文目CHECK失敗時、1文目の架空レコード追加も残らないこと。
4. 同じD1でのmember降格→権限revision増加→旧セッション失効、旧ケースの確認拒否、最終管理者の降格拒否、member物理退会後のfence/監査履歴保存。
5. 一時`...-native` D1を短期SQL exportし、別の実行専用`...-restore` D1へimport後、会員/権限/session/監査/イベント/トリガー行完全一致を照合する。バックアップSQLは一時runnerのみ、GitHub Artifact/ログに内容を残さず削除。これを長期暗号化バックアップ・鍵/RPO/RTO保証と見なさない。
6. 終了/異常時の`finally`で**先に固定Workerを旧disabled HTTP503に戻し、D1 binding0/Secrets0を確認**、それから一時D1×2を本人所有名称+UUIDチェック後に削除。元2 D1をREAD ONLY再照合し、DB総数2を確認。削除/無効化/事後確認失敗時は成功として記録せず、runIDの対象を明示して手動復旧No-Go。

## 第53工程6回目後の復元方式修正（2026/11/22）

- 第6回 [Actions #45000995390](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45000995390) でnative CAS・トリガー/バッチrollback・会員の降格/退会/最後の管理者保護は実測PASS。一方、**完全SQL exportをそのまま`wrangler d1 execute`したところSYNTAX（offset275）で失敗**。その際の一時D1 2件削除と固定Worker無効化・元2 D1保全は実測PASS。復元合格とはしない。
- Cloudflare公式の `wrangler d1 export --no-schema`（データのみ）を利用する。完全exportは別途一時runner内で安全検証/ハッシュ計算を継続するが、トリガー込みの完全SQLをそのまま再実行しない。**復元先一時D1**にはGitHubで管理する同一テスト用最小`members` DDLとPhase51の権限/監査/トリガーDDLを先に適用し、実source一時D1からexportした**data-only SQL**を取り込む。その結果を元DBのアプリ表8個の全行とトリガー名で厳密比較する。
- 復元時にSQL構文/依存順/制約で拒否された場合はDBを黙って書き換えない。再試験を止め、固定Workerを無効化し、runIDの2つの新規D1だけを削除・元2 D1の保護を確認する。長期暗号化backup/RPO/RTOや実ユーザーデータ移行の保証と区別する。

## 対象ファイル

- `scripts/d1-phase53-disposable-native.cjs`：上限付きCloudflare API allowlist、元2 D1 readonly、RunID所有者チェック、一時Worker最小権限配備、native検証、復元/cleanup。
- `d1-staging/phase53/disposable-native-audit-worker.mjs`：真のWorker D1 bindingでの架空native CAS/失効/バッチ異常試験。本人認証BFFや本番Routeではない。
- `d1-staging/phase53/minimal-new-app-fixture.sql`：新D1用の最小・空の`members`架空fixture表。
- `.github/workflows/d1-phase53-disposable-native.yml`：オフラインPR合格後のみ独立main push実験。既存のD1/業務仕様/会計/退会/試合/GAS_ONLY回帰も含む。

## 結果を報告する際の区別と停止条件

PR CI offline成功と **Cloudflare native実測成功は別**。さらに既存Pages/業務Worker Builds成功と、Phase53専用Worker/一時D1実配備・cleanup実施を分ける。実LINE OAuth/LIFFブラウザー/端末はこの工程で不実施。初期管理者/実残高/実日付、本番反映と既存47業務API切替は別途事前ユーザー承認。

PR CIとmainのnative結果を確認できないうちは成功と書かない。nativeが明確に失敗した場合、黙って継続実行せず結果・残った一時リソース名・復旧手順をGitHubへ正確に保存する。新たな管理者委譲・本人ID再結合ポリシーは今回未承認。
