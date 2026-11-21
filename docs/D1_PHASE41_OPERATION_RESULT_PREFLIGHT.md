# D1第41工程・最初のチェックポイント：結果不明時の本人限定照合API候補（架空・非配備）

2026-11-22。引継ぎ [第40工程の実測証跡](D1_PHASE40_VERIFIED_RESULTS.md)、[Issue #219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219)、[Issue #227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227)、最優先 [旧Sheets非移行確定仕様](D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md)。

## 先行する第40工程の実証との区別

- 実Cloudflare D1の架空probe単一表をexportし、今回新規一時D1へrestoreして2行完全一致・REST CASの1勝1敗・strict CHECK違反によるREST batch全rollback・仮DBの識別削除・元2DB保護：[run #44944021980](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44944021980) 完了成功。
- 独立したfixture WorkerのD1 native binding、実HTTP同時CAS/operationId冪等、監査rollback、元検証D1の20業務表ゼロ：[run #44944238647](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44944238647) 完了成功。
- **未証明**：Phase39の初期管理者・opening API実Worker配線、LINEの本物のidToken、実管理者/実会計値、長期保持バックアップ・復旧手順、UI/LIFF E2E。第40工程を第41工程完了と誤認しない。

## 本チェックポイントの新規差分

- [READ ONLY照合API候補](../d1-staging/phase41/operation-result-api.mjs)：独立した POST `/d1-pilot/setup/result`。`{operation,operationId}` のみ受理。**現行Workerのルーティング・binding・migrationsへ一切接続しない**。
- LINE idTokenのサーバー検証 `iss/aud/exp/sub`、現在有効な管理者の本人対応、operation_audit.actor_member_id/operationの照合が成立した場合だけ過去の結果を返す。初回admin結果の照合には元の一度限りのセットアップ鍵＋固定subjectも必要。異なる本人・操作区分は実結果を開示しない。
- 未発見の操作IDは `202 pending_or_not_found`：**未確定であって失敗/未実行の断定ではない**。新しいoperationIdを発行しての再送を禁止する。通信復旧後は**同一operationIdの照合**を継続し、判別できなければ管理者が監査とDB状態を独立確認する。
- 既にcommit済みの認可一致レコードだけ `200 committed` と元の安全な結果JSONを返す。別内容/他本人/別操作は404または認可拒否。照合処理自身は監査/会計/会員を更新しない。SQL障害・監査不整合は503でfail closed。Token・鍵・生subject・監査HMACを返さず `no-store`。
- `PHASE41_ISOLATED_FIXTURE=true` が**専用の独立検証Workerに明示設定されない限り**、候補関数は必ず503。値の設定自体も今回行わない。現47 APIのGAS_ONLY・既存Cloudflare Worker/GAS/Pages/LINE/LIFF/実D1、本番の変更は禁止。
- [架空のNode回帰](../tests/check-d1-phase41-result-lookup.mjs)と[PR専用オフラインCI](../.github/workflows/d1-phase41-result-lookup-offline.yml)：結果不明、復元、別本人、偽装・期限切れ、管理者喪失、破損監査、DB障害、配備無効化、Phase39トランザクション・会計/退会/試合・47 GAS_ONLYを検証。

## 次に安全に実施すべき実D1/Worker接続（未実施）

1. **既存の2 D1とはさらに別の破棄可能な空D1** と専用Workerを、Cloudflareの実DB名・UUID・所有者・アカウント・既存binding/route非干渉をread-onlyで照合して新設。既存D1にPhase38/39候補DDLを直接適用しない。
2. 候補SQLは新設空DBへのみ手動承認されたGitHub Actions経由で一度適用し、**新設専用D1のバックアップ・復元/処理後の厳格な破棄**を先に検証。移行プログラムや旧Googleのデータ読み取りは一切含めない。
3. 専用Workerの秘密鍵/架空LINE識別を外部へ露出させない方法を定め、認証実験のための「LINE verifyモック」が本番経路から到達できない隔離を技術的に証明する。安易な公開の認証バイパスを実装しない。
4. Phase39初期admin/opening writeと本READ ONLY lookupを、独立D1 native batch/CAS/監査障害・途中通信途絶の下で架空データだけで実演習する。初期残高は**架空の明示入力**で、実会計の0円を自動確定しない。
5. PR/CIが成功しても実Cloudflare接続/復元/LINE本人/実機を完了扱いにせず、Cloudflareジョブのログ・元DB不変・仮DB片付けを個別記録。長期バックアップ先・RPO/RTO/暗号化/復旧訓練を別工程とする。

**停止条件**：既存D1・既存WorkerのUUID/名前・環境同定が不一致、CLI対象不明、証跡不足、監査不整合、2競合の複数勝利、検証fixture以外の実データ混入、ロール/本人検証を公開バイパスする必要が生じた場合。故障時は新しいoperationIdによる実行や既存環境への強制書込みを行わない。

**このPRの状態**：オフライン候補コードと設計のみ。PR CI結果、main統合、専用Worker実配備・Cloudflare D1実接続は別途実測を要する。実LINE本人/旧Googleデータ移行/本番操作は未承認。
