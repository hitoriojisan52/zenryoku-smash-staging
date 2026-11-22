# 第93工程：2026/11/23承認済・独立使い捨てCloudflare Worker/D1の実native/Cron/排他/復元試験

[限定承認Issue #419](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/419)、[新確定・25日自動受付仕様](D1_APPROVED_SCHEDULE_25TH_AUTO_AND_LINE_INQUIRY_POLICY.md)、第92工程[実装との差](D1_PHASE92_SCHEDULE_CRON_CONTROLLER_NO_GO.md)。起点の検証main：`2d4fe768ca076270438561bd4040a2a9f29dd510`。

## 承認された範囲と守る既存実環境

ユーザーは**新しい独立・破棄可能な検証WorkerとD1に限り**、架空データのCron・排他・原子性・バックアップ/復元・後片付けの実接続を明示承認した。元2実D1（`zenryoku-smash-staging-d1`、`zenryoku-smash-d1-atomic-fixture-stage`）と業務Worker（`zenryoku-smash-staging-api`）・GAS・LINE/LIFF・Google Drive・実本人/管理者/開始残高・現在のSecrets/本番を**変更しない**。旧Sheets/FormからD1への移行は禁止、既存47業務APIは`GAS_ONLY`維持。GitHub Actionsで既存の検証用Environment `d1-staging` のアクセス可能な認証情報を**読取使用だけ**し、既存Secrets/varsの登録・更新をしない。

## 対象の正確な所有者制約

一回のGitHub Actions `main` pushで、実行IDと試行番号を合成した`<RUN>-<ATTEMPT>`を生成し、以下**同時最大3リソース**だけを新規作成・削除する。

- D1（native）`zs-p93-<RUN>-<ATTEMPT>-native`
- D1（復元）`zs-p93-<RUN>-<ATTEMPT>-restore`
- Worker（`scheduled()`あり）`zs-p93-<RUN>-<ATTEMPT>-worker`

元の2 D1の**名称+UUIDの一致、20表0業務行と既存fixture行数のREAD ONLY不変**、既存Workerの同一名がないこと、余分なD1がないことを確定しない限り、一つも作成しない。D1の作成後は返却されたUUIDと専用名を個別照合し、**他のUUIDへ書き込み・削除・リストアしない**。実Workerを一度でもアップロードしようとした場合は`finally`とGitHub Actionsの`always()`で、**先に当該run-ID Workerのソース所有者マーカーを確認して削除し、次に当該run-IDのD1二件だけ削除**、最終D1一覧が厳密に元の2件になることを確認する。不明な既存WorkerやD1、名前・UUIDが違う資源は停止・削除禁止。削除失敗時は「実検証成功」ではなく**残存No-Go**として証跡と再試行を必要とする。

## 実Cloudflare nativeで確認する対象

[Worker実装](../d1-staging/phase93/ephemeral-native-scheduled-worker.mjs) は**既存の業務Workerからimportされない**ES Module。D1 binding `P93_NEW_DB` はこのrunで作った`...-native` UUID一件だけ。公開Probeは64桁SHA-256検証付きの実行専用ランダムヘッダーがないと全て404。既存のAPI、ユーザーロール/LINE identity/初期管理者/金額・領収書・本人情報を受け取らず、架空`SYN-P93-<RUN>-`以外の主キーを拒否する。**Probeの権限フラグは架空試験用のものなので、実ユーザー本人認証には流用不可。**

[新規D1専用スキーマ](../d1-staging/phase93/ephemeral-only-schema.sql) は`z_p93_practice`、`z_p93_ledger`、`z_p93_audit`、`z_p93_tick`の**４つの独立架空表**と専用トリガー3本のみ。既存の20表スキーマや本物の収支テーブルへ適用しない。架空のopening 1,000円と架空0円練習行だけを扱い、本番の残高算定ではない。既存の残高計算業務ロジックを勝手に単純化してD1本番に採用した証拠としない（第91の架空SQLite検証、確定順・後続確定保護は別回帰）。

- `UPDATE z_p93_practice SET enabled=1,... WHERE version=? AND enabled=0` をネイティブD1で8並列実行し、**更新1件・競合7件**、架空P収支と監査も1件のみを確認する。
- `AFTER UPDATE`トリガーでP収支と操作履歴を同一SQLite文で生成する。監査側の意図的例外（`operationId`末尾`-FAIL`）が発生すれば、確定フラグ/版数・P収支・監査の**全てを元に戻す**ことをD1 native上で検証する。同じoperationIdを別対象に使った場合は厳格拒否し、同一処理は再送結果再利用を行う。
- 後続の架空`status=confirmed`収支を作ってから過去の架空日程を確定しようとする場合は、更新・監査・P行が一切残らないことを確認する。これは全て架空値であり本物の残高には触らない。
- Workerは専用`* * * * *` Cron trigger（独立Workerのみ）を仮設定し、`scheduled()`でJSTの日程期間を計算し、時刻イベントの専用`z_p93_tick`記録を作る。**スケジュールの設定確認と、実際のscheduledイベント到着の観測は別結果**。短期実行中にイベントが見えなければ、`Cron実行未確認`と記録し、実行済みとはしない。実験終了後の一時Worker削除によりCron設定も残さない。現行業務WorkerへCronを設定しない。
- 対象架空D1をWranglerでfull SQL export（SHA-256をrunner内で計算）および**データのみexport**。復元先もこのrunの`...-restore`D1として新規作成、**同じGitHub管理のversioned架空DDL適用 → データのみimport**を行い、４表の全行とトリガーを厳密比較。完全SQLをtrigger込みで直接再実行した場合の先行エラーを回避する。バックアップ内容/鍵/実行用トークンはGitHubのログやArtifactへアップロードせず、runner内の一時ディレクトリを削除する。これは長期保管/暗号化バックアップの証明ではない。
- 実行前後の元2 D1をREAD ONLYで再比較。実Worker/GAS・LINE/LIFF・本番・既存D1へのDB操作・設定更新は行わない。

## Github Actions 実行条件とCIの読み方

[実験runner](../scripts/d1-phase93-disposable-native-cron.cjs) は引数`self-test`（オフライン）と`run`（**main pushのみの実操作**）、`cleanup`（**同runの後始末だけ**）を分離。[専用workflow](../.github/workflows/d1-phase93-disposable-native-cron.yml) のPRでは**Cloudflareには一切接続せず**、自前self-test＋第92〜74、47 GAS_ONLY、財務確定順、退会の回帰のみ。最終コードレビュー/CI成功後に検証用mainへ統合した際、専用pathに変化があれば限られた実native jobを一回起動する。

既存の`D1_STAGE_API_TOKEN`（D1ステージング用）と`D1_PHASE45_SCOPED_WORKER_TOKEN`（従来の専用Workerスコープ）には、**今回の新規Workerを作れる権限があるとは限らない**。条件未充足・403・既存リソースの差異は**開始せず/作成済み分だけ安全に片付ける**。権限不足を回避するために既存Workerを上書きしたりToken/Secretを広域化・設定更新しない。実native jobが`skipped`、`PHASE93_REMOTE_NOT_RUN`、または`..._STOPPED`なら**Cloudflare実証成功ではない**。

Cloudflare APIのD1作成/照合/削除、Workerのモジュール配備・Cron triggerは公式文書の機能を利用するが、**CLIだけの成功、GitHub Pages成功、架空CI成功、D1 native E2E、実Cron発火、LINE実機、正式本番運用**を区別して報告する。

## 停止条件

- 今回の権限と限定承認を超える環境変数/Secret/Worker/D1への操作が必要なら**実行せず報告**。新規ユーザー操作が本当に必要なときだけ設定画面の直接リンク・最小権限・手順と検証方法を提示し、Token自体をチャットへ要求しない。
- 実Cron観測に成功しても、このfixtureは会計の全運用・本人認証・LINE全契約を証明しない。47 GAS_ONLYからの業務cutover、実会員/初期残高の登録、本番デプロイは**別の事前承認**。
- 一時リソースの削除/元2 D1照合の証跡を得られなければ、第93工程を完了扱いにせず、Issue #419を開いたまま残す。元業務Worker/GAS、未統合保護PR #42/#96/#100/#102、親Issues #219/#227を維持。
