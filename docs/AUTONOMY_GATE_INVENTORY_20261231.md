# 全力☆スマッシュ #1286 自律開発移行：実行制約棚卸し

基準 main `5092fed074dcdabcea90b5c38568bd314e5e2c74`。GitHub contents manifest取得後、全対象ファイルを Git blob SHA-1（長さとblobヘッダ込み）照合。差分3ファイルを固定SHAで再取得して一致確認済み。対象は現行正本の .github/workflows、scripts、docs直下。過去docs/archiveは履歴・操作権限ではなく、個別再利用時のみ精査。以下は**全数の静的検索および現行経路の意味分類**であり、各歴史的workflowを実行・証明したものではない。キーワード信号のないファイルも安全とは断定しない。A/BとCが同じ条件に含まれる場合、A/Bを残す。旧固定permit/退役経路を新承認へ流用しない。

## 全数棚卸し：workflow 188、scripts 236、docs 269

トリガー件数（併用あり）：issue_comment=4、pull_request=168、push=80、workflow_dispatch=102。

Environment出現件数（併用あり）：app-native-business-production=26、app-native-business-stage=26、app-native-integration=1、app-native-shared-role-isolated=9、d1-staging=23、staging-gas=3、なし=102。

スクリプト信号件数（重複あり）：AI自主枠=1、単回/重複=146、承認/手動=67、無料枠/予算=144、認可/対象=125、非再送/停止=154。

## 意味分類と対応（アクティブ経路）

| 対象・根拠 | 分類 | 方針 |
| --- | --- | --- |
| GitHub/Cloudflare/LINE権限・native Environment、403/429・実行上限・追加課金禁止 | A/B | 変更禁止。必要な本人操作は当該ゲートのみ。 |
| 本番固定対象・検証稼働証明・受入・承認・正本DB/会計/認証・監査・排他/結果不明非再送 | B | 実ゲート、回帰、独立評価、不変SHA、先行run証跡と復旧条件維持。人間の判断を代理投稿属性と混同しない。 |
| `app-native-business-stage.yml` main push + CI/共有Environment | B・既存C解消 | 変更不要。実成功 run52676649673、51954592717。通常stage配備は別承認で止めない。 |
| `ordinary-stage-recovery.cjs` workflow_dispatch owner/固定入力 | C+B | 手入力のみ新しい実イベントに代替可能。先行失敗未変異、現main、予算、初回、非再送は保持。必要時のみ既存#789経路へ最小適合し試験。 |
| `q29-stage-ledger-migration.cjs` / 移行・復旧特殊workflow | C+B | 適用先・保全・完全一致・期限/単回・読み取り予算維持。退役済み許可を再有効化しない。 |
| `ai-approved-actions.yml` / `shared-quota-request.cjs` | C解消+B | 既存正規issue_comment実証、対象限定・owner/event/現main/固定コマンド・排他。汎用化・本番転用禁止。 |
| `t01-provider-diagnose-once.yml` | C解消+B/A | #1285で代理自動起動済、run52774402434。D1利用量認証拒否はA/Bで復旧対象。通常コメントskip実証。実測21件未完。 |
| `app-native-production-normal-closed.yml`, `app-native-production-normal-execution.cjs` | C+B+A | production push実起動実績あるが完遂未実証。固定release/検証版・実機合格・対象digest・native Environment承認・監査・権限は維持。現V32実稼働の正本と旧production ref差を無視せず、旧refを推測で動かさない。 |
| `d1-quota-preflight.cjs`, quota/REST/NO_DATA | A/B | Cloudflare実測閾値・予約量・対象版・欠測の真正判定・必要な読み取り権限は残す。ChatGPT残量Dと混同しない。 |
| CI/架空試験・独立評価の追加承認/思考量・回数・ChatGPT推測残量 | C/D | 対象明確な開始指示で包括承認。品質・実制約・失敗の安全な分類を残す。 |
| 古い診断・移行・特殊復旧・固定日時/版/許可 | B/A + C履歴 | 一括条件削除禁止。現在必要な経路だけ代替を実装・検証する。 |

## Workflow全数（静的信号の根拠は固定blob。C候補は無条件の変更許可ではない）

| ファイル | トリガー | Environment | 分類候補 | 検出信号 | blob先頭 |
| --- | --- | --- | --- | --- | --- |
| ai-approved-actions.yml | issue_comment | app-native-business-stage | A候補/B維持候補 | 認可/対象,単回/重複,無料枠/予算 | f626a545fe |
| app-native-business-stage.yml | pull_request,push,workflow_dispatch | app-native-business-stage,staging-gas | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 22417859a1 |
| app-native-production-a48-inspect.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | a984b75c1f |
| app-native-production-a48-registration.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | cdba990c52 |
| app-native-production-closure-diagnostic.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 21182f0cb8 |
| app-native-production-developer.yml | pull_request | — | CI/要確認 | — | a1ce849031 |
| app-native-production-empty-resources.yml | workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | ef114de702 |
| app-native-production-initialization-preflight.yml | issue_comment,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | b9fda8338f |
| app-native-production-initialization.yml | workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 442b7ee860 |
| app-native-production-last-access-schema.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 602acf5ee1 |
| app-native-production-metadata.yml | issue_comment | app-native-business-production | A候補/B維持候補 | 認可/対象,単回/重複 | 1fad1d4149 |
| app-native-production-normal-closed.yml | push,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | aaee94be79 |
| app-native-production-normal-code-proof.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 0f264a888d |
| app-native-production-normal-offline.yml | pull_request | — | B維持候補 | 無料枠/予算 | 34b8e9a7be |
| app-native-production-normal-readback.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 473346f082 |
| app-native-production-quota-observation.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | 2b63e9c332 |
| app-native-production-receipt.yml | workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 68e80d4763 |
| app-native-production-registration-evidence.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 7f37a357f3 |
| app-native-production-schema-once-20261203.yml | push | app-native-business-production | A候補/B維持候補 | 認可/対象,単回/重複 | 5ceb501f41 |
| app-native-production-schema.yml | workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | e0f3d59bfb |
| app-native-production-upload-diagnostic.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | c1e679d665 |
| app-native-production-v4-inspect.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | acfd2fcc4c |
| app-native-production-v4-registration.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 97b448f1b6 |
| app-native-production-version-reset-diagnostic.yml | workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | e864d0a941 |
| app-native-production-version-reset.yml | workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | c83e257f0d |
| app-native-stage-a48-registration.yml | workflow_dispatch | app-native-business-stage | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 95cc3f1866 |
| d1-app-native-integration.yml | pull_request,workflow_dispatch | app-native-integration | A候補/B維持候補/C手動起動候補 | 非再送/停止,無料枠/予算,承認/手動 | 1c635e630f |
| d1-phase100-retired-fixture-guard.yml | pull_request,push | — | CI/要確認 | — | 6d9e68bf97 |
| d1-phase101-first-run-setup-offline.yml | pull_request,push | — | B維持候補 | 単回/重複,無料枠/予算 | b590583a2d |
| d1-phase102-postcommit-readonly-guard.yml | pull_request,push | — | B維持候補 | 単回/重複,無料枠/予算 | e492a120eb |
| d1-phase103-setup-state-readonly-offline.yml | pull_request,push | — | B維持候補 | 単回/重複,無料枠/予算 | ce8bce2f69 |
| d1-phase104-offline-same-origin-bff.yml | pull_request,push | — | B維持候補 | 単回/重複,無料枠/予算 | 1c3cd8e572 |
| d1-phase105-offline-setup-session-handoff.yml | pull_request,push | — | B維持候補 | 単回/重複 | afd926b988 |
| d1-phase106-offline-restart-audit-interlock.yml | pull_request,push | — | B維持候補 | 単回/重複 | 7e36348e0e |
| d1-phase107-offline-bound-restart.yml | pull_request,push | — | B維持候補 | 単回/重複 | 2d769bf0c7 |
| d1-phase108-offline-sqlite-atomic-read.yml | pull_request,push | — | B維持候補 | 単回/重複 | 7fc7e24387 |
| d1-phase109-offline-atomic-setup-writer.yml | pull_request,push | — | B維持候補 | 単回/重複,無料枠/予算 | b6a64ffe1c |
| d1-phase110-offline-restart-audit.yml | pull_request,push | — | B維持候補 | 単回/重複 | cce13b9dcd |
| d1-phase111-offline-writer-audit.yml | pull_request,push | — | B維持候補 | 単回/重複 | 02e00e44c4 |
| d1-phase112-offline-key-epoch.yml | pull_request,push | — | B維持候補 | 単回/重複 | 868b945a89 |
| d1-phase113-offline-atomic-seal.yml | pull_request,push | — | B維持候補 | 単回/重複 | 9a31898be1 |
| d1-phase114-offline-native-compatibility.yml | pull_request,push | — | B維持候補 | 単回/重複 | 8371e34053 |
| d1-phase115-offline-bff-signing.yml | pull_request,push | — | B維持候補 | 単回/重複 | 3518845291 |
| d1-phase116-offline-privacy-commitment.yml | pull_request,push | — | B維持候補 | 単回/重複 | f67a56d17c |
| d1-phase117-offline-v2-restart.yml | pull_request,push | — | B維持候補 | 単回/重複 | 04c69755ad |
| d1-phase118-offline-atomic-auth.yml | pull_request,push | — | A候補/B維持候補 | 認可/対象,単回/重複 | 3b01fe47e2 |
| d1-phase119-offline-v2-batch.yml | pull_request,push | — | B維持候補 | 単回/重複 | 6d0aac96ca |
| d1-phase120-offline-trusted-snapshot.yml | pull_request,push | — | B維持候補 | 単回/重複 | 3e26662039 |
| d1-phase121-offline-issuer-once.yml | pull_request,push | — | B維持候補 | 単回/重複 | f77dd27daa |
| d1-phase122-offline-revocation-race.yml | pull_request,push | — | B維持候補 | 単回/重複 | 00f109392d |
| d1-phase123-offline-ticket-retention.yml | pull_request,push | — | B維持候補 | 単回/重複 | c7a640da4c |
| d1-phase124-new-isolated-native.yml | pull_request,push,workflow_dispatch | d1-staging | A候補/B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | 8cfb265b12 |
| d1-phase14-account-preflight.yml | pull_request,push,workflow_dispatch | d1-staging | A候補/B維持候補/C手動起動候補 | 無料枠/予算,承認/手動 | 35362e5881 |
| d1-phase14-isolated-fixture.yml | pull_request,push | d1-staging | A候補/B維持候補 | — | f27ff94b5d |
| d1-phase14-readonly-diagnostic.yml | pull_request,push | d1-staging | A候補/B維持候補 | — | 92c1726595 |
| d1-phase14-readonly-postcheck.yml | pull_request,push | d1-staging | A候補/B維持候補 | — | 8ba945f4cd |
| d1-phase14-resume-existing-fixture.yml | pull_request,push | d1-staging | A候補/B維持候補 | 無料枠/予算 | 0947f0ea60 |
| d1-phase15-native-fixture-worker.yml | pull_request,push | d1-staging | A候補/B維持候補 | 無料枠/予算 | 265c6b1918 |
| d1-phase21-readonly-inventory.yml | pull_request,push | — | B維持候補 | 非再送/停止 | cce637d6f4 |
| d1-phase22-canonical-source.yml | pull_request,push | — | CI/要確認 | — | 7d5ad8b70b |
| d1-phase23-history-preflight.yml | pull_request,push | — | CI/要確認 | — | 36e3fd538b |
| d1-phase24-sample-source-exclusion.yml | pull_request,push | — | CI/要確認 | — | 71546ea6f8 |
| d1-phase25-form-history-offline.yml | pull_request,push | — | CI/要確認 | — | ae2ca10262 |
| d1-phase26-approved-history-design-offline.yml | pull_request,push | — | CI/要確認 | — | bb4cba5548 |
| d1-phase27-admin-history-audit-offline.yml | pull_request,push | — | CI/要確認 | — | 9dac5d7253 |
| d1-phase28-exception-pii-offline.yml | pull_request,push | — | CI/要確認 | — | d8822baa20 |
| d1-phase29-d1-only-privacy-offline.yml | pull_request,push | — | CI/要確認 | — | 0d235751fd |
| d1-phase30-retention-review-offline.yml | pull_request,push | — | A候補/B維持候補 | 認可/対象 | 130187e219 |
| d1-phase31-gas-trial-scope-offline.yml | pull_request,push | — | A候補/B維持候補 | 認可/対象 | 473a327fe3 |
| d1-phase32-two-sheet-cutover-offline.yml | pull_request,push | — | A候補/B維持候補 | 認可/対象 | 0d495973da |
| d1-phase33-effective-row-parity-offline.yml | pull_request,push | — | A候補/B維持候補 | 認可/対象 | b40f2447b9 |
| d1-phase34-manual-schedule-publish-offline.yml | pull_request,push | — | A候補/B維持候補 | 認可/対象,無料枠/予算 | b0bfb9d686 |
| d1-phase35-opening-anchor-offline.yml | pull_request,push | — | A候補/B維持候補 | 認可/対象 | ec1cecca73 |
| d1-phase38-app-native.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 6b2c356bb9 |
| d1-phase39-setup-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 204bbbf5e5 |
| d1-phase40-backup-restore.yml | pull_request,push | d1-staging | A候補/B維持候補 | — | ce90906baa |
| d1-phase41-dedicated-worker-recover.yml | pull_request,push | d1-staging | A候補/B維持候補 | — | 219a4de747 |
| d1-phase41-isolated-native-e2e.yml | pull_request,push | d1-staging | A候補/B維持候補 | — | 85302b6146 |
| d1-phase41-result-lookup-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 9cc8c7420a |
| d1-phase42-line-pilot-opt-in.yml | push,workflow_dispatch | d1-staging | A候補/B維持候補/C手動起動候補 | 承認/手動 | d3b78870d2 |
| d1-phase42-line-probe-offline.yml | pull_request | — | CI/要確認 | — | 6788adcced |
| d1-phase43-line-upstream-safety.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 17443d90bc |
| d1-phase44-oidc-nonce-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 単回/重複,承認/手動 | b8dadd8de5 |
| d1-phase45-auth-cas-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 単回/重複,承認/手動 | 61497cae51 |
| d1-phase45-isolated-native-bff.yml | pull_request,push | d1-staging | A候補/B維持候補 | 単回/重複 | 1a9479cdfd |
| d1-phase45-remote-cas.yml | pull_request,push | d1-staging | A候補/B維持候補 | 単回/重複 | c7969a5111 |
| d1-phase46-recovery-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 単回/重複,非再送/停止,承認/手動 | 8b000a6f67 |
| d1-phase47-rebind-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 単回/重複,承認/手動 | 7970f91d03 |
| d1-phase48-manual-audit-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 単回/重複,承認/手動 | 7142630e57 |
| d1-phase49-atomic-audit-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 単回/重複,承認/手動 | 38ae63fd9f |
| d1-phase50-bff-authority-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 単回/重複,承認/手動 | f66c3b541d |
| d1-phase51-single-db-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 単回/重複,承認/手動 | f1b1d8f3e8 |
| d1-phase52-bff-sqlite-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 単回/重複,承認/手動 | b0ad4bcdfa |
| d1-phase53-disposable-native.yml | pull_request,push | d1-staging | A候補/B維持候補 | 単回/重複 | 8e32575650 |
| d1-phase54-session-identity-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 単回/重複,承認/手動 | 6f7b9336cc |
| d1-phase55-registration-withdrawal-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 単回/重複,承認/手動 | 79f2719703 |
| d1-phase56-withdrawal-review-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 36444fb907 |
| d1-phase57-role-fence-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 6827ab860a |
| d1-phase58-operation-permissions-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 6ab24060b0 |
| d1-phase59-ledger-atomic-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 8821219d0e |
| d1-phase60-financial-crossguards-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 3d9e4a588c |
| d1-phase61-approved-fence-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 無料枠/予算,承認/手動 | 274005d5e9 |
| d1-phase62-schedule-receipt-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 6533841201 |
| d1-phase63-drive-saga-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 277d37742d |
| d1-phase64-visitor-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 4fab86793a |
| d1-phase65-delete-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 49bc550f06 |
| d1-phase67-archive-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 無料枠/予算,承認/手動 | df0ad860bd |
| d1-phase68-intent-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 58e4ca0ab1 |
| d1-phase69-stable-anchor-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 0613929fcc |
| d1-phase70-upload-race-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 89dc0ce7bc |
| d1-phase71-admin-audit-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 103122502c |
| d1-phase72-admin-review-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | 2ce58e0241 |
| d1-phase73-review-chain-offline.yml | pull_request,workflow_dispatch | — | C手動起動候補 | 承認/手動 | e81d92c954 |
| d1-phase74-worm-restore-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | f8d3e49066 |
| d1-phase75-triple-failure-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | ca82a9d51b |
| d1-phase76-independent-audit-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | 9770cb89aa |
| d1-phase77-external-anchor-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | bd95ec9a45 |
| d1-phase78-readiness-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | 31343a5ffb |
| d1-phase79-schedule-read-parity-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | 73c852f450 |
| d1-phase80-eligibility-parity-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,無料枠/予算,承認/手動 | dd57acd377 |
| d1-phase81-practice-select-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 単回/重複,非再送/停止,承認/手動 | 9997c41586 |
| d1-phase82-visitor-ui-order-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | a7c8af4eb8 |
| d1-phase83-delete-preimage-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | 606443b8ae |
| d1-phase84-delete-fk-inventory-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | 3f2e78cc22 |
| d1-phase85-delete-preimage-readonly-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | e5096be835 |
| d1-phase86-archive-chunk-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | a444f62ad0 |
| d1-phase87-row-utf16-readonly-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | c1c3445e99 |
| d1-phase88-actual-gas-matchload-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | fff6ae1464 |
| d1-phase89-matchcommit-faults-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | a44a653f64 |
| d1-phase90-match-atomic-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | 2a128b8d7b |
| d1-phase91-schedule-auto25-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | 24ef2cf20f |
| d1-phase92-schedule-cron-offline.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 非再送/停止,承認/手動 | 03ddc04690 |
| d1-phase93-isolated-approved.yml | pull_request,push | d1-staging | A候補/B維持候補 | 認可/対象 | fd31817fa2 |
| d1-phase94-offline-only.yml | pull_request,push | — | CI/要確認 | — | dae57f3412 |
| d1-phase95-individual-admin-gate.yml | pull_request | d1-staging | A候補/B維持候補 | — | 63ecf6c920 |
| d1-phase96-one-worker-native-cron.yml | pull_request | d1-staging | A候補/B維持候補 | 認可/対象 | 5f98a1d846 |
| d1-phase97-postdeploy-readonly.yml | pull_request | d1-staging | A候補/B維持候補 | — | db8826608c |
| d1-phase98-resume-and-cleanup.yml | pull_request | d1-staging | A候補/B維持候補 | — | f72af26aab |
| d1-phase99-postdelete-recovery.yml | pull_request | d1-staging | A候補/B維持候補 | — | daa723e4e5 |
| d1-stage-worker-deploy.yml | pull_request,push,workflow_dispatch | d1-staging | A候補/B維持候補/C手動起動候補 | 承認/手動 | bf2ed36166 |
| d1-staging-check.yml | pull_request | — | B維持候補 | 単回/重複,無料枠/予算 | 036422e2a9 |
| d1-staging-http-bench.yml | push,workflow_dispatch | d1-staging | A候補/B維持候補/C手動起動候補 | 承認/手動 | e11d9cf531 |
| d1-staging-migrate.yml | push,workflow_dispatch | d1-staging | A候補/B維持候補/C手動起動候補 | 承認/手動 | 924c48f698 |
| development-continuity-check.yml | pull_request,workflow_dispatch | — | B維持候補/C手動起動候補 | 無料枠/予算,承認/手動 | 806c2e4c1c |
| gas-staging-check.yml | pull_request | — | CI/要確認 | — | 6407e3bae0 |
| gas-staging.yml | workflow_dispatch,push | staging-gas | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | 1f9d5ee179 |
| my-smash-a-proof.yml | push,pull_request | — | CI/要確認 | — | 313e6a6e69 |
| native-receipt-helper.yml | pull_request,push | app-native-business-stage,staging-gas | A候補/B維持候補 | 単回/重複 | e1ac5e2fa4 |
| production-bonus-activate-once.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 868c5d3d01 |
| production-bonus-migration-diagnostic-once.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | 46a11fbb20 |
| production-practice-reward-recovery-execute-once.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | c7566f2b17 |
| production-practice-reward-recovery-preview-once.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | d86894ed32 |
| q29-production-ledger.yml | pull_request,workflow_dispatch | app-native-business-production | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | caa422f12f |
| q29-stage-ledger-install.yml | pull_request,workflow_dispatch | app-native-business-stage | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 95813f65ce |
| q29-stage-ledger-recovery-inspect.yml | workflow_dispatch | app-native-business-stage | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 8a92c25615 |
| shared-role-isolated-create-empty.yml | pull_request,workflow_dispatch | app-native-shared-role-isolated | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | 8f92efd74c |
| shared-role-isolated-initialize-deploy.yml | pull_request,workflow_dispatch | app-native-shared-role-isolated | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | 6d352bb805 |
| shared-role-isolated-limited-https-check.yml | pull_request | — | CI/要確認 | — | 8fbd591015 |
| shared-role-isolated-limited-https.yml | workflow_dispatch | app-native-shared-role-isolated | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | bae5aa7d07 |
| shared-role-isolated-preflight.yml | pull_request,workflow_dispatch | app-native-shared-role-isolated | A候補/B維持候補/C手動起動候補 | 単回/重複,承認/手動 | fa1d1cfeb7 |
| shared-role-isolated-recovery.yml | workflow_dispatch | app-native-shared-role-isolated | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | 82f491625d |
| shared-role-isolated-runtime-audit.yml | pull_request,workflow_dispatch | app-native-shared-role-isolated | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 5a3afeb91e |
| shared-role-isolated-workflow-readiness.yml | pull_request,workflow_dispatch | app-native-shared-role-isolated | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | eb313a92f4 |
| spec-priority-check.yml | pull_request | — | CI/要確認 | — | f2e2cb8eca |
| stage-bonus-activate-zero-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | ce0da12487 |
| stage-bonus-migration-diagnostic-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | a7c4ad0eae |
| stage-line-public-smoke.yml | push,workflow_dispatch | — | C手動起動候補 | 承認/手動 | cbdc250a86 |
| stage-parking-archive-location-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | 035e9abfe3 |
| stage-parking-daily-aggregate-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | fb506103af |
| stage-parking-edit-metadata-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | 4f658c9f46 |
| stage-parking-feedback-aggregate-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | c823bed130 |
| stage-parking-fixture-diagnostic-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | 607c0232d3 |
| stage-parking-lock-evidence-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | bcd630fead |
| stage-parking-operation-class-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | 107fa1d92f |
| stage-parking-receipt-diagnostic-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | 286621a85a |
| stage-parking-recovery-evidence-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | ecd4c63255 |
| stage-parking-rejection-location-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | 2286c8fead |
| stage-parking-schema-1172.yml | pull_request,workflow_dispatch | app-native-business-stage | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 1d5b01cc8a |
| stage-parking-witness-compare-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | 46a0fee683 |
| stage-parking-witness-location-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | 9e080343e5 |
| stage-standard-binding-proof-gen95.yml | pull_request,workflow_dispatch | app-native-business-stage | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | ecf5be5346 |
| stage-standard-deploy-probe.yml | pull_request,workflow_dispatch | app-native-business-stage | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | 4430c39698 |
| stage-standard-retained-gen93.yml | pull_request,workflow_dispatch | app-native-business-stage | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | b9659082a9 |
| stage-standard-version-read-gen94.yml | pull_request,workflow_dispatch | app-native-business-stage | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,承認/手動 | 2c93b68703 |
| stage-ui-check.yml | pull_request | — | B維持候補 | 無料枠/予算 | becfb34f9f |
| stage-v8-encrypted-backup-once.yml | pull_request,push | app-native-business-stage | A候補/B維持候補 | 単回/重複 | 829c7977e1 |
| t01-isolated-provider-once.yml | pull_request,workflow_dispatch | app-native-shared-role-isolated | A候補/B維持候補/C手動起動候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | c565269354 |
| t01-provider-diagnose-once.yml | pull_request,issue_comment | app-native-shared-role-isolated | A候補/B維持候補 | 認可/対象,単回/重複 | 76dc5843fe |

## スクリプト全数（同一語彙の重複あり。実質安全はデフォルト維持）

| ファイル | 分類候補 | 検出信号 | blob先頭 |
| --- | --- | --- | --- |
| ai-approved-actions.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止 | 843caf0525 |
| app-native-build-assets.cjs | 信号なし・要文脈 | — | 5e7e43d26b |
| app-native-business-stage.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | c4092c2163 |
| app-native-legacy-assets.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | 20a997a4fa |
| app-native-liff-provision.cjs | B維持候補 | 非再送/停止 | af7f940281 |
| app-native-match-fixture.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止 | 8bf94b4b1b |
| app-native-messaging-deploy.cjs | B維持候補 | 非再送/停止 | cdc1acd401 |
| app-native-miniapp-link-only-offline.cjs | 信号なし・要文脈 | — | 4d6a5c02a2 |
| app-native-miniapp-menu-stage.cjs | A/B候補 | 認可/対象 | 3af4960433 |
| app-native-miniapp-public-assets-offline.cjs | 信号なし・要文脈 | — | cd17ea1981 |
| app-native-miniapp-public-auth-offline.cjs | A/B候補 | 認可/対象 | 4bf0253cb3 |
| app-native-miniapp-public-package-offline.cjs | 信号なし・要文脈 | — | 6ef0577e68 |
| app-native-miniapp-public-surface.mjs | 信号なし・要文脈 | — | 6bfc52ca8f |
| app-native-production-1121-readback.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | ca36638e83 |
| app-native-production-1121.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | 3cbe1e3dd5 |
| app-native-production-a48-register.cjs | B維持候補 | 非再送/停止 | 7fb37368ac |
| app-native-production-a48-registration-execution.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 5915dc0e2f |
| app-native-production-ack-reconcile.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,承認/手動 | dbd1217006 |
| app-native-production-apac-migration.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | e65bf06453 |
| app-native-production-apac-version.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 1ea9c1e46b |
| app-native-production-closure-diagnostic.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | bf60e707e8 |
| app-native-production-developer-handler.txt | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 8365373e58 |
| app-native-production-developer-package.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | 32c441af35 |
| app-native-production-developer-reservation-execution.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | fc9196c195 |
| app-native-production-developer-reservation.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,無料枠/予算 | 9ba6e91a2d |
| app-native-production-developer.cjs | B維持候補 | 単回/重複,無料枠/予算 | 5ad586850e |
| app-native-production-empty-resources.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,承認/手動 | 5b055b102e |
| app-native-production-entry-core.cjs | B維持候補 | 非再送/停止,無料枠/予算 | 484698ce55 |
| app-native-production-entry-menu-inspect.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 7c0b1ec299 |
| app-native-production-entry-menu-rollback.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | b8bdce1336 |
| app-native-production-entry-menu.cjs | B維持候補 | 非再送/停止,無料枠/予算 | eb03a41fab |
| app-native-production-entry-schema.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 64b049c20e |
| app-native-production-full-menu.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | f86854c277 |
| app-native-production-init-budget.cjs | B維持候補 | 単回/重複,非再送/停止,無料枠/予算 | 19d7e0329d |
| app-native-production-init-oidc-source.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 35ee9a308b |
| app-native-production-initialization-auto.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,承認/手動 | 703d152137 |
| app-native-production-initialization-config.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,承認/手動 | 8c950c44f4 |
| app-native-production-initialization-evidence.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 93879580a3 |
| app-native-production-initialization-execution.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 1fd2c5c94a |
| app-native-production-initialization-inspect.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | f81e663c02 |
| app-native-production-initialization-package.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | 19d047067c |
| app-native-production-initialization-preflight.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 931a508fe8 |
| app-native-production-initialization-runner.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 7976cec9e7 |
| app-native-production-initialization-transport.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 3393c09318 |
| app-native-production-initialization-workflow.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | c8df28270e |
| app-native-production-last-access-schema.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | b996e1a541 |
| app-native-production-line-menu-cutover.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 7a7b9f6c69 |
| app-native-production-line-menu-execution.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 0be33dda1d |
| app-native-production-line-menu-transport.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止 | eb5980faf6 |
| app-native-production-measured-quota.cjs | B維持候補 | 非再送/停止,無料枠/予算 | 6d6780e6c8 |
| app-native-production-menu-a48-sync-candidate.cjs | B維持候補 | 非再送/停止,無料枠/予算 | 9ee8179db7 |
| app-native-production-menu-v4-release-policy.cjs | B維持候補/C精査候補 | 単回/重複,非再送/停止,無料枠/予算,承認/手動 | 6105d67fb4 |
| app-native-production-menu-v4-sync-candidate.cjs | B維持候補 | 非再送/停止,無料枠/予算 | 0dff362187 |
| app-native-production-metadata.cjs | A/B候補/B維持候補/D精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,AI自主枠 | 589a281934 |
| app-native-production-normal-code-proof.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | f84d3f2279 |
| app-native-production-normal-deployment.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 4bb34452ba |
| app-native-production-normal-execution.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 4a589042e7 |
| app-native-production-normal-package.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | 674ec49b76 |
| app-native-production-normal-readback.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 269040a0e6 |
| app-native-production-normal.cjs | B維持候補 | 非再送/停止,無料枠/予算 | 626a7d2634 |
| app-native-production-parking-release-catalog.cjs | B維持候補/C精査候補 | 無料枠/予算,承認/手動 | c8e5eca183 |
| app-native-production-parking-schema.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | b4de4737af |
| app-native-production-participation-lock-schema.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | d622424096 |
| app-native-production-practice-reward-policy.cjs | B維持候補 | 無料枠/予算 | 5d62916abd |
| app-native-production-protected.cjs | B維持候補 | 非再送/停止 | e4c3a6051e |
| app-native-production-quota-observation.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 5f0f628358 |
| app-native-production-receipt-connect.cjs | B維持候補 | 非再送/停止,無料枠/予算 | e1d244225d |
| app-native-production-receipt-discover.sh | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,承認/手動 | 766641f810 |
| app-native-production-receipt-provision.sh | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,承認/手動 | 4818f88f77 |
| app-native-production-receipt-recover.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,承認/手動 | d54ff3a83e |
| app-native-production-receipt-schema-execution.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 79d6ece279 |
| app-native-production-receipt-schema.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | 41f5ac8593 |
| app-native-production-receipt.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 5bce3a9251 |
| app-native-production-registration-evidence.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 52f40e8bc1 |
| app-native-production-release-execution.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | da0dd1fe8b |
| app-native-production-release-surface.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止 | 468c3b5d7d |
| app-native-production-schema-once-auth.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 1360265da9 |
| app-native-production-schema-once.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | af0d418b65 |
| app-native-production-schema.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | cc092e93eb |
| app-native-production-target.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 04b79c89b2 |
| app-native-production-upload-diagnostic.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 86df3971cc |
| app-native-production-v4-inspect.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,承認/手動 | 4466a3c715 |
| app-native-production-v4-register.cjs | B維持候補 | 単回/重複,非再送/停止 | 71d9ad8f52 |
| app-native-production-v4-registration-execution.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | b8465d201e |
| app-native-production-version-reset-diagnostic.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | d49f11adc1 |
| app-native-production-version-reset.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 7d00bb5e6c |
| app-native-receipt-witness.cjs | B維持候補 | 非再送/停止,無料枠/予算 | 4d67822761 |
| app-native-rich-menu-a48.cjs | 信号なし・要文脈 | — | 132bb7cdb2 |
| app-native-rich-menu-deploy.cjs | B維持候補/C精査候補 | 単回/重複,非再送/停止,無料枠/予算,承認/手動 | d927ea1880 |
| app-native-rich-menu-v4-publication.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止 | 2f7ac02042 |
| app-native-rich-menu-v4.cjs | B維持候補 | 非再送/停止 | 3c4a4d5e5b |
| app-native-stage-a48-execution.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | dd7c5e6a39 |
| app-native-stage-a48-registration.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止 | a838f2f760 |
| app-native-stage-v4-diagnostic.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 8ec853f195 |
| app-native-stage-v4-image-diagnostics.cjs | B維持候補 | 非再送/停止 | daddcf2576 |
| app-native-stage-v4-image-recovery.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | a4c4c5de85 |
| app-native-stage-v4-owner-trial.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | a59a8c7b13 |
| app-native-stage-v4-pixel-recovery.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | f39c52deff |
| app-native-stage-v4-recovery.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 2bd9b3b26b |
| app-native-stage-v4-register.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 909a95ecfe |
| app-native-stage-v4-strict-pixels.cjs | B維持候補 | 単回/重複,非再送/停止 | 2d7990f1fd |
| build-my-smash-a-rig.py | 信号なし・要文脈 | — | 6cc67fb39d |
| check-stage-line-public.mjs | 信号なし・要文脈 | — | f667277b0b |
| cron-invocation-inspect.cjs | B維持候補 | 単回/重複,非再送/停止,無料枠/予算 | d2e8228659 |
| d1-app-native-integration-runner.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,承認/手動 | 5b32a9960d |
| d1-atomic-fixture-preflight.cjs | B維持候補 | 無料枠/予算 | 8ff349382a |
| d1-phase124-isolated-native-runner.cjs | B維持候補/C精査候補 | 非再送/停止,承認/手動 | e1283f01b3 |
| d1-phase124-isolated-readonly-preflight.cjs | B維持候補/C精査候補 | 非再送/停止,承認/手動 | bacf046856 |
| d1-phase14-fixture-readonly-diagnostic.cjs | 信号なし・要文脈 | — | 56102127a1 |
| d1-phase14-isolated-sql-fixture.cjs | B維持候補 | 単回/重複,無料枠/予算 | 4070c9dc9e |
| d1-phase14-readonly-postcheck.cjs | 信号なし・要文脈 | — | e3e0db1dee |
| d1-phase14-resume-existing-fixture-sql.cjs | 信号なし・要文脈 | — | 3fe954f6ff |
| d1-phase15-native-worker.cjs | B維持候補 | 単回/重複 | a8f1c366f8 |
| d1-phase16-concurrent-worker-probe.cjs | B維持候補 | 単回/重複 | a5aaceab0e |
| d1-phase17-approved-worker-probe.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複 | ed60ad706a |
| d1-phase19-generated-match-probe.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,無料枠/予算 | 5e74967cbb |
| d1-phase20-legacy-physical-probe.cjs | B維持候補 | 単回/重複 | b293f53ae3 |
| d1-phase40-backup-restore.cjs | 信号なし・要文脈 | — | 5e1e2f62cd |
| d1-phase41-dedicated-worker-recover.cjs | B維持候補 | 単回/重複 | 82faf9cc88 |
| d1-phase41-isolated-native-e2e.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | be9295616b |
| d1-phase42-line-probe-deploy.cjs | B維持候補/C精査候補 | 非再送/停止,承認/手動 | df8da1606f |
| d1-phase45-isolated-native-bff.cjs | B維持候補 | 単回/重複,非再送/停止,無料枠/予算 | 0c9eb5d563 |
| d1-phase45-remote-cas.cjs | B維持候補 | 単回/重複,非再送/停止,無料枠/予算 | 513b6d5911 |
| d1-phase53-disposable-native.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複 | 5037fcbbed |
| d1-phase78-readiness-report.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止 | e58d100ed3 |
| d1-phase93-disposable-schedule-rest.cjs | B維持候補 | 単回/重複,非再送/停止 | 4b17782133 |
| d1-phase95-precreated-worker-readonly.cjs | B維持候補 | 非再送/停止 | 722cc370ad |
| d1-phase96-one-worker-native-cron.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 7ffb9e81ad |
| d1-phase97-postdeploy-readonly.cjs | B維持候補 | 非再送/停止 | 87881339fa |
| d1-phase98-observe-and-cleanup.cjs | B維持候補 | 単回/重複,非再送/停止,無料枠/予算 | e57b8ab53c |
| d1-phase99-postdelete-proof-and-d1-cleanup.cjs | B維持候補 | 非再送/停止 | 16b8a8e6c7 |
| d1-quota-preflight.cjs | B維持候補 | 単回/重複,非再送/停止,無料枠/予算 | ef36d0dcda |
| d1-stage-worker-config.cjs | 信号なし・要文脈 | — | ad88e17f1a |
| d1-stage-worker-ownership.cjs | 信号なし・要文脈 | — | abf5317ea8 |
| d1-stage-worker-probe.cjs | A/B候補 | 認可/対象 | 8ffa6122ca |
| d1-staging-check.py | B維持候補 | 単回/重複 | 7098b99160 |
| d1-staging-config.cjs | 信号なし・要文脈 | — | 68cc2f019a |
| d1-staging-http-bench.cjs | 信号なし・要文脈 | — | f56f91c1b8 |
| d1-staging-remote-smoke.cjs | A/B候補 | 認可/対象 | d5fa73f86a |
| d1-ui-toolbar.cjs | B維持候補 | 無料枠/予算 | 2783dda2bc |
| deployment-stop-classification.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 6d52cc8a3e |
| duty-todo-ui.cjs | 信号なし・要文脈 | — | debe7e4628 |
| finance-recovery-deployment.cjs | A/B候補/B維持候補 | 認可/対象,無料枠/予算 | 4812a6ff8f |
| finance-recovery-rollout.cjs | B維持候補 | 単回/重複,無料枠/予算 | 926a625503 |
| gas-staging-deploy.sh | 信号なし・要文脈 | — | 0a2754b582 |
| gas-staging-guard.cjs | B維持候補 | 単回/重複 | d6f39e8100 |
| line-friendship-ui.cjs | 信号なし・要文脈 | — | 07de58e3cf |
| member-friendship-deploy.cjs | B維持候補 | 非再送/停止 | 129ae903fd |
| member-last-access-deployment.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | 1e3c9adb89 |
| my-smash-admin-read-inspect.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | f9b0d4c94d |
| my-smash-nr-art.cjs | B維持候補 | 単回/重複 | d240203eb3 |
| my-smash-nr-delivery.cjs | B維持候補 | 単回/重複,無料枠/予算 | a9e4a66c9c |
| my-smash-nr-delivery.py | 信号なし・要文脈 | — | 8b4614c6f0 |
| my-smash-nr-witness.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複 | fa16f482c2 |
| native-receipt-deployment-capsule.cjs | B維持候補 | 非再送/停止 | 803a5e97c8 |
| native-receipt-helper-discover.sh | B維持候補 | 単回/重複 | 2e5ca7bc80 |
| native-receipt-helper-provision.sh | B維持候補 | 単回/重複,非再送/停止 | 7c3712d360 |
| native-receipt-pdf-assets.cjs | B維持候補 | 非再送/停止 | 150f96171b |
| native-receipt-pdf-fetch.sh | 信号なし・要文脈 | — | 3f9b8cf471 |
| native-signed-collection.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止 | ed51d36f6a |
| optional-receipt-deployment.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 0893ed6164 |
| optional-receipt-rollout.cjs | B維持候補 | 単回/重複,無料枠/予算 | 636418883d |
| ordinary-stage-recovery.cjs | B維持候補/C精査候補 | 単回/重複,無料枠/予算,承認/手動 | f5747c9937 |
| production-bonus-activate-once.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | ef32ca51f0 |
| production-bonus-migration-diagnostic-once.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 309cb94c56 |
| production-practice-reward-recovery-candidate.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | ea5187fa3f |
| production-practice-reward-recovery-execute-once.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 927f7992d4 |
| q29-production-ledger-catalog.cjs | A/B候補/B維持候補 | 認可/対象,無料枠/予算 | e396a11084 |
| q29-production-ledger-migration.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 7a8ed7dcc3 |
| q29-stage-ledger-migration.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 8e2cb1a59f |
| receipt-legacy-close-rollout.cjs | B維持候補 | 単回/重複,無料枠/予算 | 5f1725e9cc |
| receipt-management-deployment.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止 | f4fe4c06d3 |
| receipt-recovery-resume.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 3edff9a960 |
| render-my-smash-movies.py | 信号なし・要文脈 | — | 5102b51c47 |
| shared-quota-continuity.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | 5ccdd4feba |
| shared-quota-evidence.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 8df37563dc |
| shared-quota-report.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | b2ad8cfcc3 |
| shared-quota-request.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 2b066ba030 |
| shared-quota-reservations.cjs | A/B候補/B維持候補 | 認可/対象,無料枠/予算 | 70ee23692e |
| shared-role-isolated-artifact.cjs | 信号なし・要文脈 | — | b827b9ef6c |
| shared-role-isolated-create-empty.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 818f69b17f |
| shared-role-isolated-first-use.cjs | B維持候補 | 単回/重複,無料枠/予算 | 1adfb9ddc0 |
| shared-role-isolated-fixed-scenario.cjs | 信号なし・要文脈 | — | 1d5e2536fa |
| shared-role-isolated-limited-launch.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | a9ed7052d3 |
| shared-role-isolated-live.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | 9e79637afc |
| shared-role-isolated-postimage-audit.cjs | B維持候補 | 非再送/停止,無料枠/予算 | b70d4b0762 |
| shared-role-isolated-preflight.cjs | B維持候補/C精査候補 | 単回/重複,非再送/停止,無料枠/予算,承認/手動 | acc8ed354c |
| shared-role-isolated-private-transport.cjs | B維持候補 | 無料枠/予算 | 8c09867dfd |
| shared-role-isolated-provision.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | fc54e9d149 |
| shared-role-isolated-reconcile-readonly.cjs | B維持候補 | 非再送/停止,無料枠/予算 | 1efa04e7c7 |
| shared-role-isolated-recovery-plan.cjs | B維持候補 | 単回/重複,無料枠/予算 | eb937b9984 |
| shared-role-isolated-recovery-route.cjs | B維持候補 | 非再送/停止 | cdf225d9b6 |
| shared-role-isolated-recovery-run.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 60477becac |
| shared-role-isolated-reference-audit.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,承認/手動 | 61f77e047e |
| shared-role-isolated-runtime-audit.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 4dec431677 |
| shared-role-isolated-safe-error.cjs | B維持候補 | 単回/重複,非再送/停止,無料枠/予算 | 35f17ec036 |
| shared-role-isolated-scenario-core.cjs | B維持候補 | 単回/重複 | d2fa7b24a0 |
| shared-role-isolated-workflow-engine.cjs | B維持候補 | 単回/重複 | 181912c012 |
| shared-role-isolated-workflow-entry.mjs | 信号なし・要文脈 | — | 947362f460 |
| shared-role-isolated-workflow-first-use.cjs | B維持候補 | 単回/重複,非再送/停止,無料枠/予算 | 61f19e9ed3 |
| shared-role-isolated-workflow-package.cjs | 信号なし・要文脈 | — | efce3f9723 |
| shared-role-isolated-workflow-readiness.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 429bd4d812 |
| shared-worker-analytics.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | c7ddd51caf |
| sky-premium-art.cjs | B維持候補 | 無料枠/予算 | 9b2b2c6322 |
| stage-bonus-activate-zero-once.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 5bf4a5ec8e |
| stage-bonus-migration-diagnostic-once.cjs | B維持候補 | 単回/重複,無料枠/予算 | 8cf266f5c9 |
| stage-parking-archive-location-once.cjs | B維持候補 | 単回/重複,非再送/停止,無料枠/予算 | c3ac8091e8 |
| stage-parking-daily-aggregate-once.cjs | B維持候補 | 単回/重複,無料枠/予算 | 83feb9eec6 |
| stage-parking-edit-metadata-once.cjs | B維持候補 | 単回/重複 | c4d9295b1b |
| stage-parking-feedback-aggregate-once.cjs | B維持候補 | 単回/重複,無料枠/予算 | 02e552c892 |
| stage-parking-fixture-diagnostic-once.cjs | B維持候補 | 単回/重複 | 01dbca5eb4 |
| stage-parking-history-witness.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 1732bdafb4 |
| stage-parking-lock-evidence-once.cjs | B維持候補 | 単回/重複 | e32fc88103 |
| stage-parking-operation-class-once.cjs | B維持候補 | 単回/重複 | 354df94443 |
| stage-parking-receipt-diagnostic-once.cjs | B維持候補 | 単回/重複 | 52deda31eb |
| stage-parking-recovery-evidence-once.cjs | B維持候補 | 単回/重複,非再送/停止,無料枠/予算 | 2b301452bc |
| stage-parking-rejection-location-once.cjs | B維持候補 | 単回/重複,非再送/停止 | 0ad7f90f58 |
| stage-parking-schema-apply.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 6f9a472615 |
| stage-parking-schema-shape.cjs | B維持候補 | 無料枠/予算 | 27527c0b2d |
| stage-parking-witness-compare-once.cjs | B維持候補 | 単回/重複,非再送/停止 | 8a0470d6d2 |
| stage-parking-witness-location-once.cjs | B維持候補 | 単回/重複,非再送/停止 | 9ceebec97d |
| stage-participation-lock-schema.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算 | 709c9297ce |
| stage-quota-queue-only.cjs | A/B候補/B維持候補 | 認可/対象,無料枠/予算 | c5161b0a2b |
| stage-standard-binding-proof-gen95.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | e48372681c |
| stage-standard-deploy-probe.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 1453b90a7d |
| stage-standard-retained-gen93.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 944f4e0a90 |
| stage-standard-version-read-gen94.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,無料枠/予算,承認/手動 | 01247e6ed2 |
| stage-v8-encrypted-backup-once.cjs | B維持候補 | 単回/重複,無料枠/予算 | b33a42e5ea |
| t01-provider-diagnose-once.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 53234acdfc |
| t01-provider-execution.cjs | A/B候補/B維持候補/C精査候補 | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 6a5abfa2b5 |
| tournament-entry-deployment-witness.cjs | A/B候補/B維持候補 | 認可/対象,単回/重複,無料枠/予算 | 90a012f12c |
| tournament-entry-member-transport.cjs | 信号なし・要文脈 | — | dfe6ccd968 |
| tournament-entry-member-ui.cjs | 信号なし・要文脈 | — | c4b9f5dbab |
| tournament-entry-personal-info-ui.cjs | B維持候補 | 非再送/停止,無料枠/予算 | b088ec0b0f |
| tournament-entry-stage-upgrade.cjs | B維持候補 | 単回/重複,非再送/停止,無料枠/予算 | a0511a639d |
| tournament-entry-upgrade-batch.cjs | A/B候補/B維持候補 | 認可/対象,非再送/停止,無料枠/予算 | 9ef8b854f7 |

## 文書の承認/AI自主枠信号（現行優先節と過去記録を区別）

| ファイル | 信号 | blob先頭 |
| --- | --- | --- |
| 1091-V14-UPDATE-RECOVERY-CANDIDATE.md | 認可/対象,承認/手動 | 69bc937db8 |
| CHATGPT_PROJECT_INSTRUCTIONS.md | 無料枠/予算,AI自主枠 | 84374a24f2 |
| D1_APP_NATIVE_INTEGRATION_SETUP.md | 単回/重複,非再送/停止,承認/手動 | 4d82d61793 |
| D1_MIGRATION_PLAN.md | 承認/手動 | 8327882a0f |
| D1_PHASE124_NEW_ISOLATED_NATIVE_SETUP.md | 非再送/停止,承認/手動 | 3b181cc2ea |
| D1_PHASE14_ISOLATED_SQL_RESULTS.md | 承認/手動 | 306e6e8f80 |
| D1_PHASE56_WITHDRAWAL_PSEUDONYMOUS_REVIEW_PREFLIGHT.md | 単回/重複,承認/手動 | 11c86312e4 |
| D1_READONLY_PILOT.md | 承認/手動 | 3c2d5d0cab |
| DEPLOYMENT_AND_USER_ACTIONS.md | 認可/対象,無料枠/予算,承認/手動 | 847c354c49 |
| DEVELOPMENT_CONTINUITY_POLICY.md | 非再送/停止,無料枠/予算,承認/手動,AI自主枠 | 00b7fdc700 |
| ISSUE_1267_PRODUCTION_BONUS_ACTIVATION.md | 認可/対象,無料枠/予算,承認/手動 | 538495a569 |
| ISSUE_1267_PRODUCTION_BONUS_DIAGNOSTIC.md | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 7c2bb9a34a |
| ISSUE_1267_REWARD_RECOVERY.md | 無料枠/予算,AI自主枠 | 96522ab9c6 |
| NEW_CHAT_START_PROMPT.md | AI自主枠 | 1b7a581c9f |
| Q29-PRODUCTION-LEDGER-MIGRATION.md | 認可/対象,非再送/停止,無料枠/予算,承認/手動 | 03219a6959 |
| Q29-STAGE-LEDGER-MIGRATION.md | 認可/対象,非再送/停止,無料枠/予算,承認/手動 | 52d405eb8f |
| Q29-T01-ISOLATED-PROVIDER.md | 非再送/停止,無料枠/予算,承認/手動 | 06c6225af9 |
| SESSION_HANDOFF.md | 認可/対象,単回/重複,非再送/停止,無料枠/予算,承認/手動 | 7909e8fed1 |
| stage-v1638b-visitor-and-time-category.md | AI自主枠 | 95a721a400 |

信号分類に該当しない文書も全数blob照合している。特に AGENTS、ACTIVE_TASK、SESSION_HANDOFF、SPEC_PRIORITY_POLICY、DEVELOPMENT_CONTINUITY_POLICY、DEPLOYMENT_AND_USER_ACTIONS、CHATGPT_PROJECT_INSTRUCTIONS、NEW_CHAT_START_PROMPT の現行方針は個別文脈確認。履歴は過去承認の証拠であり再生不可。

## 12完了条件の証跡マトリクス（移行候補時点）

| # | 完成条件 | 根拠/現在の判定 |
| --- | --- | --- |
| 1 | 対象明示の開始指示=包括承認 | PO 12/31 #1286・恒久Dot設定保存確認。GitHub優先規定/既存CI契約を本PRで反映する。相談・対象不明・範囲外は試験で拒否。 |
| 2 | 設計～検証配備まで個別の技術承認不要 | 既存main push成功 run52676649673/51954592717。新包括承認の実案件通しは未実証、#731 T01を継続（認証拒否解消依存）。 |
| 3 | 定型GitHub操作をDot代理 | #1232カード削減、#789 run47001193991、#1285 run52774402434（実自動起動と結果回収、通常コメントskip）で実証済み部分。任意workflow/全環境の起動は未実証。GitHub connectorに新規dispatch操作なし。 |
| 4 | 不要本人確認/コメント条件見直し | #1285限定経路のコメント→正規issue_comment、旧手動廃止実証済。他の必要な現行経路のみ代替検証。Native必須Environmentと実機は残す。 |
| 5 | AI利用量温存自主停止廃止 | 優先規定・47架空継続判定ケースのAI残量/回数非依存、実プラットフォーム限界判定。実際の枯渇通しは未実証。 |
| 6 | AI資源の工程別承認廃止 | PO包括承認・恒久設定・実際の本移行の複数独立調査/独立評価起動（追加承認なし）。必須独立性/品質保持。 |
| 7 | CI/レビュー指摘自律対応 | #1284 時刻窓P2是正→CI通過、既往 #1261復旧、架空CI失敗・レビュー指摘→CORRECT・未知結果→RECONCILE試験。 |
| 8 | 固定版のPO合格後本番配備自律 | V32復旧run52689079129・台帳移行52690369233・PO実機8215025096。既往は本人workflow操作/別承認あり。production push経路のC方式認可run48572228585は停止し配備未達。新方式一貫実証なし。Platform必須Environment承認は残る可能性。固定版/承認文脈/digest不一致拒否の架空試験。 |
| 9 | 承認済み後続へ自動移行 | 継続方針・次工程承認有無の架空試験。対象が明確な#731と移行を並行再開。未承認新機能を自動着手しない。各業務完了の証跡は継続記録。 |
| 10 | 枯渇/セッション跨ぎの引継ぎ | ACTIVE_TASK/Issue/PR/保存SHA・既存自動予約の確認と再開、未知再送拒否の架空試験。実際の利用枠枯渇後の無操作再開はプラットフォーム能力未保証。 |
| 11 | 文書・実装・workflow整合 | 全blob棚卸し、現行優先規定・既存テンプレート/CI検査更新。過去のSESSION_HANDOFFは先頭でACTIVE_TASKを現行として参照、古い承認を再生しない。現行全ゲートが実地検証済みという意味ではない。 |
| 12 | 品質・セキュリティ・データ・監査 | 既存ゲート実装不変、旧退役Workflow防止・固定コメント起動・実際の無料枠・対象版・非再送、認証/会計/データ保護の既存回帰と架空negative。無断で実データ/本番/権限変更なし。変更ごとのCI/独立評価/必要な実環境確認を継続。 |

新規の判断補助 `scripts/development-autonomy-policy.cjs` は固定フィクスチャの判定であり、出力は常に `executionAuthorized:false`。GitHubの本番・検証実行権限、POの実際の同意、Cloudflareゲートを代替しない。47ケースは既存 `check-development-continuity.cjs` を通して通常CIで検査する。新規監視/管理DB/汎用実行器なし。

Environmentなしのworkflowも実通信・書込みを含み得る（例：`stage-line-public-smoke.yml` の既存固定Worker/LIFF GET、`my-smash-a-proof.yml` の固定featブランチ記録）。環境の有無のみでoffline扱いしない。退役したfive fixture workflowsの既存PHASE100保護を維持。GitHub connectorからadmin Environment詳細/必須レビュアーの直接照合はできず、現行live設定は未確認。実装の本人Environment承認検査は維持し、必要時に実際の画面/権限で確認する。

独立評価初回 P2：理由コードのみでは誤ったSTOP/継続出力を見逃す可能性がある。47ケースの全fixtureに期待decisionとindependentを明記し、理由・判断・独立継続可否・非実行権限の完全一致を検証する是正を追加した。
