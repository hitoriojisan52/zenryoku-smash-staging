# D1第41工程：権限を限定した専用Workerと新設空D1の架空E2E

2026-11-22、関連 Issue #219 / #227。最優先仕様：[旧Googleデータ移送ゼロ](D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md)。**本番・実LINE本人・実会計値は未承認。**既存47 APIは全件GAS_ONLY。

## 初回Remoteの確定実測：403で停止、実業務試験未実施

- PR #231 の全オフライン検証が成功した後、検証main `c4fbbbac74633758c542c6abd10875f1b104b75b` で実ジョブ [#44952451711](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44952451711) を起動したが `WORKER_OWNERSHIP_PREFLIGHT` で失敗。元2D1の読み取り検査後、**新D1の作成前に安全停止**。
- PR #232 の非機密数値診断をmain `b6243d4d147eb586a26517eb03d00a02db21e7a3` に統合し [#44952618200](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44952618200) で再確認：`PHASE41_WORKER_READ_HTTP_STATUS: 403`、同じ箇所で停止。Workerの新規作成・更新、D1書込み、初期管理者/opening/lookup、restoreはいずれも**未実施**。
- Cloudflare公式の [Workersの権限仕様](https://developers.cloudflare.com/workers/authorization/)：Workers Editor（製品全体または個別Worker）は既存Workerの編集が可能だが、新規Workerの作成・削除には製品スコープAdminが必要。現在の既存Worker用Tokenで新しいリソースを扱うことは許可されていない。**既存Tokenを広域Adminに格上げしない。**

## 安全な採用構成：一回限りの独立Workerセットアップ + 個別Worker Editor

- 新規専用Workerを `zenryoku-smash-d1-phase41-setup-worker-stage` の名称で **Cloudflare Dashboardから1回のみ作成**し、初期は空のHello Worldのままにする。既存 `zenryoku-smash-staging-api` / `zenryoku-smash-d1-pilot-stage` / `zenryoku-smash-d1-atomic-fixture-worker-stage` と無関係。編集権限は**この新Workerに限定した**専用API Token `D1_PHASE41_WORKER_STAGE_API_TOKEN`。
- 既存のGitHub Environment `d1-staging` に上記TokenをSecretとして保存し、Variable `D1_PHASE41_WORKER_DEPLOY_ENABLED=true` を設定するまではリモートジョブは**明示的にSKIP**。トークン値・個人情報をチャット/リポジトリ/ログへ出さない。既存Token/Secrets/Worker設定は変更しない。
- D1は毎実行完全新規の空 `zenryoku-smash-p41-<GitHub run ID>-db` と復元専用 `zenryoku-smash-p41-<GitHub run ID>-restore` の2件。開始時Cloudflareアカウントと既存2DBの名前/UUID、元20業務表0行、架空fixture固定件数をread-only確認し、必ず**新規DBだけ**に0001/0002/Phase38/Phase39のDDL-onlyを順に適用する。既存DB/migrationsには追記しない。
- Workerの読取で既存のHello World starter又は本リポジトリの所有者marker `ZENRYOKU_P41_EPHEMERAL_NATIVE_20261122` の一致だけを許可。第三者コードが置かれていれば無断上書きせず停止。新D1への単一binding `P41_FRESH_DB`、独立の短期Secret群を`wrangler deploy --secrets-file`で同時設定し、本番/現47 APIには接続しない。
- 実認証はHMAC署名付きの完全架空LINE subject/期限/チャネル値で、Workerが内部でだけ注入する専用検証器。外部HTTPには**別のランダムな一時Bearer鍵**も必須。本人/管理者・操作区分・audit.actor_member_id一致、初期adminには元の一度限りの鍵＋固定subjectを要求。実LINE認証の代替ではない。
- E2Eは架空の初期admin→同一operationId再送→異なる本人拒否、**明示的な架空日付2027-04-01/架空金額12345円**のopening同時2件から1件だけ確定、監査/監査失敗ロールバック、結果照合の202/200、他本人/別操作拒否、replay/不正金額を検査。DB中身と監査をread-onlyで照合する。
- **バックアップ**は今回の架空DBを一時RunnerにSQL exportし、別新D1へrestoreして完全な業務状態を比較する。長期バックアップやRPO/RTOが完成したことにはならない。
- **片付け**：Workerは同名/Owner markerが本リポジトリのものであることを再確認し、**DELETEせず**DB binding/APIを持たない`d1-staging/phase41/disabled-worker.mjs`へ再デプロイ。同時に**架空用の5 SecretをJSON null値で削除**し、`wrangler secret list`で残存0を再検査する。Cloudflareでは普通の再デプロイだけではSecretsが残るため、事前に**Wrangler 4.97以上を確認**する。新D1 2件は各UUID/名前を再照合して削除し、元2DBが無変更か再照合。専用Workerに既存Secretがあれば新規D1作成前に停止。停止時も安全な片付けを試み、不完全ならNo-Goとして対象名を報告する。
- PR上はOFFLINEのみ、Remoteはmain pushかつ明示 `D1_PHASE41_WORKER_DEPLOY_ENABLED=true` の場合のみ。GitHub Remoteのジョブログの「実native合格」「復元合格」「Worker無効化」「新DB削除」「元2DB不変」が全て揃うまで完了扱いしない。

## ユーザーが最初の一回だけ行う安全な操作（導入後はGitHub経由）

1. [Cloudflare Workers & Pages](https://dash.cloudflare.com/) にログインし、検証用D1と**同じCloudflareアカウント**でWorkers & Pages → Create → Workerの標準Hello Worldを選択し、名前を正確に `zenryoku-smash-d1-phase41-setup-worker-stage` として作成する。既存Workerを選択/上書きしない。Workerが「Hello World!」のまま表示されることを確認。
2. [Cloudflare API Tokens](https://dash.cloudflare.com/profile/api-tokens) で新しいTokenを作成。権限 `Workers → Editor`（UIでIndividual Workers Editor等）を選び、**対象を上記専用Worker 1件だけ**に絞る。Workers Admin全体権限にしない。Tokenは一度だけ表示されるため画面上で秘密に扱う。
3. [GitHub repository Environments](https://github.com/hitoriojisan52/zenryoku-smash-staging/settings/environments) → `d1-staging` → Environment secrets → Add secret：`D1_PHASE41_WORKER_STAGE_API_TOKEN` にTokenを登録。Environment variables → Add variable：`D1_PHASE41_WORKER_DEPLOY_ENABLED` を値 `true` で登録。**既存の**`D1_STAGE_API_TOKEN`, `D1_NATIVE_WORKER_STAGE_API_TOKEN`, UUID, Account ID は変更しない。
4. ChatGPTには**Tokenの値を貼らず**「専用Worker作成済み／専用Secret登録済み／有効化フラグtrue」と結果だけ報告。ChatGPTがPR/CI・main反映によるRemote E2Eを再起動し、失敗/成功と掃除証跡を確認する。

## 停止と承認境界

実データや元Sheetsの移行は常に0。既存D1/Worker/LINE/LIFF/GAS/Pagesの切替を行わず、実LINE本人/実初期管理者/実日付・残高/本番は改めて事前承認。未統合PR #42/#96/#100/#102を保護。Cloudflareの権限不足や所有者不一致、D1復元・監査・CAS不正、片付け不完全なら直ちにNo-Go。

## 一時Secretの残存対策（第4安全チェックポイント）

Cloudflare公式 [Workers Secrets](https://developers.cloudflare.com/workers/configuration/secrets/) によれば、通常の `wrangler deploy` は既存Secretを削除しない。そこで新規Workerの初回preflightではSecret名一覧0件を厳守し、架空専用5個のSecretを配備した場合は、最後の無効Workerデプロイの`--secrets-file` JSONに5個の`null`を指定して削除する（Wrangler 4.97以上の機能）。再度Secret名一覧0件を検証し、残存があれば**No-Go**。ユーザーの別WorkerのSecretは一切列挙・変更・削除しない。実Cloudflareでこの削除動作が成功した証跡は専用Worker初期設定後の実ジョブまで未確認。


## 2026/11/22：ユーザーの一回設定完了報告後の再試行起動チェックポイント

- 新専用Worker作成とGitHub Environment `d1-staging` の `D1_PHASE41_WORKER_STAGE_API_TOKEN` および `D1_PHASE41_WORKER_DEPLOY_ENABLED=true` の設定完了を、ユーザーから報告として受領。Secretそのもの／Worker側権限や実状態の直接読取を確認したものではない。
- 基準main `101a35ed1f7121f7a8b4f4e230a6aaaf76c99a23`。今回の文書限定PRをCI合格後にmainへ統合することで、本ファイルの変更を含む `push main` イベントから既存の `d1-phase41-isolated-native-e2e.yml` がトリガーされる。PRではremoteを実行しない。
- **成功の必要証拠**: GitHub Actions実runnerが専用Worker/元2D1所有権、秘密値残存0を確認し、架空Phase39/41 native、監査とCAS、export/restore、Worker disabled+5 Secret null purge、2つの新D1 UUID確認削除、元2D1 postcheckを全て完了。前段停止・途中cleanup失敗はNo-Goとし、live合格とみなさない。既存Worker/実ユーザー/本番・旧Google移行は禁止のまま。


## 2026/11/22：専用Worker Secret cleanupの実測と新しい必須ゲート

- 検証main `010a2d38e758ad24c372cd715e3b1f491e51948a` の[実Cloudflare #44955019207](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44955019207)は専用Worker/新DB作成まで進んだが `HTTP_REAL_NATIVE_E2E` で停止、元native cleanupも失敗。新D11件の削除ログあり、Phase39/41およびexport/restore成功とは判定しない。
- 既存47 API等を一切使わない独立緊急Worker復旧[PR #238](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/238)・[live #44955367034](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44955367034) では、無効化+JSON null deployは成功したが**Secretが5件残った**。追加の `wrangler secret bulk` により0件となり、専用Workerのdisabledソースを再取得して成功を確認。
- これを元native試験の必須後片付けへ反映。必ずdisabled deploy後にSecret名一覧を確認して、既知5件だけなら追加bulk null削除を実施。最終0件とdisabled Worker実コードをGET照合する。原因切り分けの実HTTPログは**合成リクエストのケース番号＋HTTP数字だけ**に限定し、本文・URL・認証ヘッダ・実利用者を記録しない。再試行の成功可否は新runの実ログで判定。


## 第41工程残件：故障注入と結果不明・期限切れの安全試験候補（2026/11/22）

- `test/d1-phase41-audit-fault-unknown-expiry-20261122` の独立 native テストは**新規実行IDごとの破棄可能D1**だけに `operation_audit` 一時ABORT triggerを設置し、admin/openingのD1 `batch()` 全体がrollbackすることを直読で証明する。triggerは次の正常操作前に必ず削除。元2D1にSQL/triggerを適用せず既存47 API/Workerを変更しない。
- 実行ログは架空リクエストケース番号＋HTTP数字、結果マーカーだけを出力し、opId・token・本文・個人情報を出さない。期限制約は短命な架空署名でのみ試し、**実LINE ID tokenの有効期限検証ではない**。クライアント側でHTTP応答を無視してoperationId照合する結果不明ドリルは実物理回線断とは区別する。
- 判定はPR offline→検証mainで明示gate後live→audit故障2件／復旧／期限切れ／バックアップ復元／無効Workerと5 Secret削除／一時D1 2件削除／元2D1保全を実測するまで**未完了**。異常時に再試験を連打せず先にcleanup。Issue #219/#227継続、実利用者/実金額/本番/旧Sheetsは禁止。


## 第41工程残件：実TLS通信途絶の追加試験（2026/11/22・試験準備／未検証）

- 直前のPR #241/#242 により、監査INSERT故障注入の完全rollback、架空署名期限切れ401、**クライアントがHTTP応答を意図的に捨てるだけ**の模擬結果不明復旧は実Cloudflare合格。今回の追加は、その模擬手順とは区別した、GitHub Actions runnerの**実TLSクライアントソケット切断**。
- 同じ完全新規run-ID空D1と専用Workerの架空admin初回POSTで、HTTP応答ヘッダが届いた時点でTLSソケットを強制破棄。本文を一切読まず、その応答からは結果判定しない。別接続で有効な架空本人署名＋同一operationIdのread-only結果照合を先行し、`committed` 200、member/setup/audit各1・ledger0を確認。再送は同じoperationId/同じpayloadに限定し、冪等200を確認する。
- もう一つの送受信タイミングとして、**確定済みadminの冪等再送**をリクエスト送信完了直後、応答ヘッダ前にTLS切断し、本人照合200と業務行/監査行の重複なしを確認する。これは初回の書込をヘッダ前に切る検証と同等ではない。既存のHTTP応答破棄模擬と監査故障試験も保持する。
- **No-Go**：専用Worker以外への接続、TLS切断の証明失敗、応答本文読取、本人照合不一致、監査/会計/CAS不整合、DB復元不一致、専用Worker無効化/一時Secret削除/2つの新D1削除/元2 D1不変確認失敗。Secret値、request body、operationId、URLは実ログへ出さない。PR offline→検証mainで別ゲートlive→証跡記録の順序を維持。
- モバイル通信の実断、実LINE idToken/実本人/本番、未確定書込がサーバ処理中の応答前切断による202→commit競合、長期バックアップの暗号化・RPO/RTOはこの試験の範囲外として残す。旧Sheets/フォーム移行0、47 API GAS_ONLY、本番/実会員・実金額は別事前承認。


## 第41工程残件・初回未確定openingの応答前通信切断（検証用候補・新実測未確認）

- 既存の成功済みPR #243/#244と第163節は**応答ヘッダ後の初回admin成功**／**確定済みadmin再送の応答前切断**であり、初回未確定処理の応答前切断を証明しない。新検証の狙いはそこを補うこと。
- 新規run-IDの破棄可能D1**だけ**に架空 `p41_delay_gate` を作り、専用Worker内の架空署名＋外側Bearer通過後、初回 `setup.opening`（A/B）の受付を表に記録し、`waitUntil`で業務バッチを一時停止させる。書込本体のPhase39関数・候補SQL・既存業務Workerは変更しない。
- 応答ヘッダ前の実TLS socket destroy 2件後、本人署名＋同operationId結果照合 `202 pending_or_not_found`、D1 member/setup/ledger/audit=1/1/0/1、gate到達・未解除を照合。**202だけで失敗・成功を判定しない**。
- Gate A解除→新規native commit `201`、本人照合 `200 committed`、D1 1/1/1/2、同ID同内容再送 `200 replayed`。Gate B解除→先行確定と競合し `409`、本人照合 `202` のまま、**Bの同ID同内容再送は409**。競合を新IDで無断再実行せず、安全停止して最新状態・Aの結果を再取得する。tr_p39_opening_audit_guardによりCAS失敗時の会計行と監査はまとめてrollback。
- `p41_delay_gate` は**一時検証スキーマ**であり新アプリ本番スキーマや業務APIには組み込まない。片付け時に毎回新規D1ごと削除する。既存のaudit故障注入、期限切れ架空署名、実admin切断、バックアップ→別新D1復元、5一時Secret完全削除、2新D1 UUID照合削除、元2DB read-only不変ゲートを維持。
- **実行前提**：PRはofflineのみ。mainで専用Workerの個別Tokenと `D1_PHASE41_WORKER_DEPLOY_ENABLED=true` を満たしたときだけrun。worker hold timeout/初回TLS切断未成立/202または201・409不一致/cleanup失敗時はNo-Go。架空本人と架空金額のみ。スマホ回線の物理断・実LINE idToken・本番・長期暗号化バックアップは別件。
- **新検証成功の証跡**：`PHASE41_FIRST_UNCOMMITTED_PREHEADER_202_PASS`、`PHASE41_LATE_COMMIT_RESULT_PASS`、`PHASE41_LATE_CAS_SAFE_RECOVERY_PASS`、従前の実native/復元/全片付けマーカーとmain CIをすべて個別に実確認するまで**未合格**。


## 第41工程・送信直後切断のNo-GoとWorker受信証明を先行する修正

- [初回live #44962057124](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44962057124)：手元のHTTP送信完了10ms後のsocket.destroyは実行されたが、Worker側に到達したことを示す一時D1 gate `arrived=1` が確認できず安全停止（No-Go）。旧admin切断・audit rollbackはPASS、専用Worker disabled / Secret5→0 / 当回新D1削除。遅延commit・CAS・restoreは未実施であり、成功として扱わない。
- 修正：初回未確定openingだけはTLSを維持して専用run-ID D1へ読み取り専用でgate `arrived=1,released=0,finished=0` を照合してから、その**元のTLS接続**を応答ヘッダ前に切断。受付と処理未確定の証明なしに切断成功を宣言しない。到着確認timeoutやヘッダ先着ならNo-Go。既存の確定済み再送切断の10msルートは回帰用に据え置く。
- 第2回remote・復元/後片付けは新PRのCI合格後のみ検証。旧Sheets移行0、47 GAS_ONLY、本番/実LINE/実残高/既存Worker/元2D1は不変・別承認。
