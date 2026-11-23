# 第108工程：再起動後の初回設定監査を単一READ ONLY SQLスナップショットで架空検証

起点：2026/11/23 main `43bd413107da5e1911f8440bf377b5e100426d7b`、第107 PR #459 と最終証跡 #460、SESSION_HANDOFF §287、[Issue #461](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/461)。

## 1. 第107までに残るDB一貫性の問題

第107は同じ本人・sessionId・actorKey・権限epochへ第106の状態/レジストリ読取を結び付けた。ただしすべて**架空サーバー注入コールバック**であり、別々に実行するDBクエリが世代変更をまたいで混在する可能性や、実D1のread transaction/原子的権限照合は未実証。

またブラウザーを閉じた後や初回bootstrap→admin再認証では、**履歴の永続所有者を古いsessionIdにすると**真正の同一本人でも元のoperationId監査に辿りつけない。永続監査は本人の検証済みサーバー側owner scope（本候補ではsubject_hash + actor_key）に結び、毎回検証した**現在のsessionIdに対してのみ内部READ ONLY表示を投影**する候補とする。

## 2. 新規追加するもの（SQLite完全架空・実D1適用禁止）

- [独立fixtureスキーマ](../d1-staging/phase108/isolated-setup-readonly-schema-candidate.sql)：`p108_`接頭辞の5テーブルだけ。singleton setup state/generation/revision、現在のactor/role/role_epoch、短期session hash/CSRF/browser hash/期限/失効、owner別の操作監査（同一operationId再発行禁止）、`history_complete`とsetup revision・current role epochの完全履歴証人を別のテーブルで保持。いずれも**新規独立の架空SQLiteファイルでのみ作成**し、本来のD1 2件へのmigrationはない。
- [単一SELECT候補](../d1-staging/phase108/setup-session-registry-readonly-candidate.sql)：session・browser・CSRFをハッシュbind、期限/失効と現在active bootstrap/admin権限を照合した同じstatementの中でsetup state/revision、監査完備の証人、本人scopeに属する全operationIdと結果をLEFT JOINして取得する。元の操作IDを保存するが**旧session hashを監査の永続ownerキーにはしない**。権限・witnessが不正なら0行、初期0件の真正complete履歴だけを区別して1行(NULL operation)で取得。内部結果のハッシュ/operationIdをブラウザーに出してはならない。
- [オフラインSQLite回帰](../tests/check-d1-phase108-snapshot-sqlite.py)：完全な架空ハッシュ/操作IDで独立DBを作り、0/1/2世代、Bootstrap→admin権限変更/旧session失効、新sessionでの同じ履歴検出、誤CSRF/失効/降格、history不完全とrevision不一致、unknown操作、重複IDのSQL unique失敗による全rollback、WALでSELECTの2行読取途中に別Writerがcommitした場合の**1 statement内同一revision**を検証。正常時でも`writeAllowed:false`、新operationIdやPOSTを生成しない。
- [専用CI](../.github/workflows/d1-phase108-offline-sqlite-atomic-read.yml)でSQLiteの専用テスト、第101～107、39/41/44～48、47 API GAS_ONLY、会計確定順・退会・25日ルールを**認証情報不要・外部通信なし**で回帰。

## 3. SQL候補の安全上の重要な前提

1. **単一statementの一貫性**は、SQLite WALの実行例で確認する。これはCloudflare D1のnative bindingでのトランザクション・スナップショット・クエリプラン・複数リクエスト間の保証を実証するものではない。
2. `p108_registry_witness`の`history_complete=1`は**信頼できるサーバー書込み側が全操作監査と一緒に原子的に確定する必要がある**。欠損した0行と真正の操作0件を区別し、historyを勝手に完全と決めない。今回のfixtureは初期状態を検証データとして明示作成しただけで、本物のbootstrap初期認証を代替しない。
3. `owner_subject_hash`は**サーバー側で真正に確定したsubjectのハッシュを表す架空列**。本番利用には鍵付きHMAC・ID暗号化/鍵ローテーション、実メンバー権限・退会/再入会ポリシー、監査保存の整合性とPII取り扱いが別途必要。SHAや平文LINE IDを無断に保存する方針ではない。
4. 証人のsetup revisionと現在のgrant epochを含む**全関連表を安全に短時間の原子トランザクションで変更する**本物のWriterは未実装。今回のPython `BEGIN IMMEDIATE` はCloudflare D1の`batch()`の実動作を再現・認証するものではない。
5. SELECTに成功しても**監査READ ONLY表示候補だけ**。初回登録のwrite認可、単回operationId消費、成果監査、本人を確認した実opening日付/非負整数円の明示入力は別工程。結果不明の再送、新sessionごとのoperationId新発行、自動0円設定を禁止。

## 4. 既存仕様と承認境界

- 旧Sheets/Formからのデータ移行は0件かつ禁止。現行47業務APIはすべて`GAS_ONLY`で、元2実D1/現Worker/GAS/LINE/LIFF/Pages本番業務コード/Secrets・実会員/実管理者/実残高を変更しない。
- 実LINE Web OIDC署名・nonce/PKCE、Secure HttpOnly Cookie/CSRF発行、実server atomic D1監査・role/actor/session結合・backup/restore、実初期入力と本人登録、実機LIFF E2E、真のJST25日Cron、業務APIのD1切替、本番はユーザー別事前承認が必要。
- 完了済みPhase95〜99の実Cloudflare fixture workflowsは再開しない。未統合保護PR #42/#96/#100/#102と親Issues #219/#227/#419は維持する。
- この工程でのPages/Workers Builds成功を、実新機能や実D1のデプロイ/動作証拠として扱わない。

**チェックポイント作成時点**：GitHubブランチへSQL候補・オフラインSQLiteテスト・CI・本書を保存したのみ。PR CI、main統合、検証配信、実機の結果は検証後にのみ記録する。
