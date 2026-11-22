# 第78工程：実運用に向けた準備差分・承認ゲート（READ ONLY、No-Go）

検証起点：2026/11/22、main `c5cde11cca50f51fc1191f1fa61a62b41da13e92`、[Issue #378](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/378)。第76・77工程の架空証拠モデルを「本物の稼働」と誤認しないための静的ソース監査。実Cloudflare/LINE/Googleの新しい呼出し・DB書込・配備は**一切行わない**。

## 確認した一次資料と現在の境界

- [新アプリD1新規構築の承認済み業務方針](D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md)：旧Sheets/Formsは新D1への移行元に**一切使わない**。実収支・日程は完成後、新アプリの画面で明示登録する。旧13シート列・数式・日付の変換と旧フォーム履歴の復元はしない。
- [Phase38業務API 47件](../d1-staging/phase38/api-domain-map.json)：全47 API `routing=GAS_ONLY`、`cutoverApproved=false`、`cutoverStatus=NOT_APPROVED`。これはGitHubの**静的ルート契約**であり、すべてのlive Workerルーティングを外部から検証した結果ではない。
- [Phase39孤立初期化API候補](../d1-staging/phase39/initialization-api.mjs)：実LINE verify呼出しを実装可能なコードを含むが、業務Workerからimport/route公開されたことの証拠ではない。実初期管理者、初期残高・日付や本番の完了証拠もない。
- [第42工程の実LINE token検証と第44工程の切り分け](D1_PHASE44_OIDC_NONCE_SESSION_PREFLIGHT.md)：独立専用Worker+LIFFで**実LINE ID token照合した過去の実測記録**。ただし第44のOIDC nonce・PKCE・same-origin BFF/Cookie・実認可コード交換と、現行業務会員認証の完成とは別。
- [第45工程の固定専用Worker](D1_PHASE45_PRECREATED_WORKER_SETUP.md)、[READMEの第45実行証拠](../README.md)、SESSION_HANDOFF §189：**独立・破棄可能な架空データの実Cloudflare native batch CAS/rollback、短期backup→別D1 restore、cleanup/元2実D1保全を過去の一回のジョブで検証**。固定Workerをdisabled HTTP503/Secret0に戻した。47業務API本体、実LINE OIDC/実初期管理者/実会計残高を動かした証拠ではない。
- [Phase76](D1_PHASE76_INDEPENDENT_AUDITOR_RETENTION_NO_GO.md)と[Phase77](D1_PHASE77_THIRD_ANCHOR_KEY_LIFECYCLE_NO_GO.md)：架空SQL/公開fixture鍵に依存。実第三者監査者・復旧担当者、独立WORM、KMS、第三者アンカー、真正なRPO/RTOの証明ではない。
- [デプロイ運用・ユーザー操作](DEPLOYMENT_AND_USER_ACTIONS.md)：過去の検証GAS/Worker/Pages成功と今回の反映・実機受入は別で確認する。

## 機能別Ready/No-Go差分

| 領域 | 証拠の種類 | 未完了・実運用前の必須条件 | 現段階 |
| --- | --- | --- | --- |
| 47 APIの業務ルート | GitHub静的契約47件 | 新D1移管は全API業務整合・監査・回帰・E2E/性能とユーザー個別承認が必要 | **GAS_ONLY維持 / No-Go** |
| 新D1候補スキーマ | 候補SQL/既存アプリ仕様 | 旧Sheets列を基準にしない、UIからの新規作成、版/CAS/監査/権限と実環境の整合 | No-Go |
| 初期管理者 | Phase39候補・架空試験 | 実LINE本人＋単回bootstrap＋権限・最後の管理者保護、結果不明時照合 | No-Go |
| 開始残高・開始日 | 新規アプリ確定方針 | 実管理者がアプリ画面から日時・非負整数円を**明示入力**、確定順・収支一致、元実会計のコピーなし | No-Go |
| LINE本人認証 | **第42工程の独立実LINE ID token実測** + 第44架空OIDC | 実Web OIDC nonce/PKCE、same-origin Cookie/CSRF/BFF、LIFF複数端末、失効/退会の拒否 | No-Go |
| D1原子性/復元 | **第45工程独立実D1 native試験の過去記録** | 業務schema・正規業務WorkerとDBでの操作原子性、バックアップの独立性・権限/復旧訓練 | No-Go |
| 全体収支・集金・退会 | 既存GAS回帰と架空Phase59〜 | 本番/検証の切分、確認確定順・残高・版CAS、監査と結果不明・再送・権限のE2E | No-Go |
| 領収書/日程削除 | Phase69〜72架空監査/外部fake Drive | 実Drive ACL、結果不明・単回POST/claim、D1会計/保管とPII最小化、削除復元の承認 | No-Go |
| 独立監査・鍵/アンカー | Phase76/77完全架空 | 独立監査者/復旧担当の実identity、署名鍵の作成・保管・失効、外部WORM/第三者アンカー | No-Go |
| 証拠保持/PII・RPO/RTO | 未決定・第76/77架空方針 | 一律の自動削除期限は**設けず**、必要な保持・個別削除例外・アクセス権・復元許容損失/停止時間は別判断 | No-Go |

## 今後必要になるユーザー判断（今は選択要求せず、実作業前に段階的に提示）

1. 本人認証と初期管理者の**実接続を許可する範囲**（利用者/チャネル/環境/試験停止・後片付け/権限発行元）。実トークンやSecretsのチャット貼付は要求しない。
2. 初期登録は管理者が画面から**開始日・残高を直接入力**。実値・本番初期化は事前承認。ゼロ円や旧日付を推測して確定しない。
3. 独立監査者・復旧担当者の役割発行元/兼任禁止、別監査キー保管者、真正な外部保存先、実DR/RPO/RTOの運用コストと実運用で必要な保護レベル。
4. 領収書・削除日程preimageと個人情報の最小限保持/管理者閲覧・例外削除、既存の固定保存期限なし・無断自動削除なしとの整合。
5. 各APIを将来移管する時の順序・検証合格条件・ロールバック範囲・検証/本番環境の個別反映承認。

## 自動READ ONLYゲート

[静的証拠マニフェスト](../d1-staging/phase78/readiness-evidence.json)、[非接続の評価スクリプト](../scripts/d1-phase78-readiness-report.cjs)、[改ざん/無断承認の専用テスト](../tests/check-d1-phase78-readiness-no-go.cjs)、[専用CI](../.github/workflows/d1-phase78-readiness-offline.yml)。

- 47ルートは個別に GAS_ONLY / 未承認を検査し、変更・重複・欠落を拒否。証拠の分類は過去の実独立fixture、架空候補、文書上の承認済み方針を分離する。
- manifestの実施許可、外部実測の偽装、No-GoからGoへの書換え、実PII閲覧/claim解除/実D1・本番への昇格を fail-closed。スクリプトはローカルのリポジトリファイルを読むだけで、外部HTTP/DB/LINE/Drive/Secretsへのアクセスなし。
- 証拠件数とNo-Go結果以外の実個人情報、Token、GoogleファイルID、生監査digest、実金額、公開個人情報をログに出さない。

## 環境/CI判定の分離

| 対象 | 第78工程の実行前判定 | どの証拠で更新できるか |
| --- | --- | --- |
| PRコード/架空オフラインCI | **PR #379 offline CI 3/3 success**（Phase78 #45030965607、schema #45030965608、continuity #45030965601。初回専用 #45030900153 はパス走査拒否不足で失敗し修正） | 対象PRのrun ID・commit一致・completed/success |
| 検証用main / GitHub Pages | 未確認 | main統合SHAとPages run成功を別確認 |
| 独立Cloudflare D1 fixture | 第45工程の過去実績のみ、今回は再実行しない | 隔離対象・run・後片付けまでの実Cloudflareログ |
| 業務Worker/GAS・Drive | 本工程で未接続・未変更 | 対象環境のビルドと業務API・データ同値試験 |
| 実LINE認証/LIFF端末 | 第42工程の限定実測のみ | 新BFF/nonce/ブラウザーCookie/CSRFの個別実機試験 |
| 本番環境 | 未承認・未操作 | ユーザー個別事前承認と正式な実証 |

**固定No-Go：** 旧Sheets/Form→D1移送0、47 API `GAS_ONLY`、元2実D1/業務Worker/GAS/実Drive/LINE・実本人/実管理者/実開始残高・本番変更なし。保護PR #42/#96/#100/#102、親Issues #219/#227、承認 #341=A/#333=A/#318=B/#319=A 維持。同じチャットで次の安全な小工程に継続。
