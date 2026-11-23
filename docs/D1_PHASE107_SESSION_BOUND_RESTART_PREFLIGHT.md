# 第107工程：画面再起動後のREAD ONLY監査を同じ本人・session・actor/role世代へ結合する架空境界

起点：2026/11/23 GitHub main `19166efb889585079da60f29adad64464615d546`、第106 [PR #456](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/456)・最終証跡 #457、SESSION_HANDOFF §285、[Issue #458](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/458)。

## 1. 前工程の残課題を具体化

第106工程の[再起動時READ ONLY監査インターロック](../d1-staging/phase106/restart-audit-interlock-offline.mjs)は、状態・監査レジストリを2回ずつ確認し、操作ID・結果・世代・revision・権限epochの**値**が一致することを検査する。ただし、状態とレジストリの値はそれぞれ別の注入コールバックから届く。値が一致していても**同じ本人・セッションと現在権限に紐づくサーバー読取だったか**を第106候補自身は確証できない。

例えば、架空の2人が同じ形の`admin_ready/1`と同じ形の架空監査レコードを返す場合、第106候補はactorKeyやsessionIdを入力として取らないため、値の一致だけではクロスセッション読取を発見できない。第107の狙いはこの境界を**本番認証の代用にならない、純架空の検証モデルで固定すること**。既存第106を緩めたり、以前の成功を実接続検証済みと解釈しない。

## 2. 架空限定の実装

[Phase107モデル](../d1-staging/phase107/session-bound-restart-review-offline.mjs)を隔離して追加。生成条件は`offlineOnly:true`と厳密に`https://bff.fixture.invalid`。明示`GET /api/setup/status`、同一origin、Fetch Metadata、CSRFの形式と**サーバー注入の現在CSRF検証**を要求する。Node用`Request`以外の外部HTTP通信はしない。

- 信頼するのは**サーバー注入**の`authenticate(request)`、`csrfValid(request,session)`、`authorize(subject,setupState,generation)`だけ。callerのrole/subject/actor値、Cookie由来の裸の本人IDを許可根拠にしない。架空sessionは有効期限・失効を照合する。
- 第106の4読取（status→registry→status→registry）それぞれの前後で本人・sessionId・current role・actorKey・role epochを再照合し、最初に確認した本人と固定のepoch/actorが変われば必ず拒否。正常な`generation0`はbootstrap、`generation1/2`はadminが必要。
- 注入された`readServerRegistry`にはサーバー内部で得た`{subject,sessionId,actorKey,authorityEpoch,setupState,generation}`を渡し、返値の`boundSessionId`・`ownerActorKey`・`authorityEpoch`が現在の認証済み値と完全一致することを要求する。公開返値にはこれらの値を一切含めない。
- 第106のhistoryComplete/revision/状態世代/操作ID/結果の一致・二重照合・fail-closedを**維持**。監査未確定・欠落・世代不一致は拒否。許可された`preview_admin_only`・`preview_opening_only`・`completed_read_only`でも、`writeAllowed:false`と`requiresServerWriteAuthorization:true`を保持し、初回管理者/残高のPOSTや新operationIdを生成しない。
- 第104の架空BFFによるCookieとCSRFの別途照合をテスト内で連結。今回のモデル自体は**HTTP handler/実Cookie issuer/実LINE本人認証/実D1結合ではない**。注入コールバックが原子性を保証するものではなく、その真正性は将来の別途承認事項。

## 3. 回帰・合格条件

[Phase107架空回帰テスト](../tests/check-d1-phase107-session-bound-restart-offline.mjs)はgeneration0/1/2のREAD ONLY候補、他origin/無効CSRF/別本人/期限切れ、監査レジストリの別actor・別session・権限epoch不一致、1回目の読取後のsubject/sessionId/epoch/CSRF失効・権限降格、history不完全/unknown/途中revision競合、Phase101新画面のoperationId発行0/POST 0を検証。第106の素の架空アダプターでは同型値の他session監査を識別できない対比も、**架空モデルの未保証点**として固定する。

[専用offline CI](../.github/workflows/d1-phase107-offline-bound-restart.yml)で第101〜106・39/41/44〜48、47 API全GAS_ONLY、旧会計確定順・退会・25日運用ルールを再実行。D1実認証やブラウザー実機を検証するものではない。

## 4. 禁止・保護と後続設計の優先順位

- 旧Sheets/Formから新D1へレコード0件・移行禁止。現47業務API全`GAS_ONLY`を維持。元2実D1/既存業務Worker/GAS/LINE/LIFF/Pages業務コード/Secrets/実会員/実管理者/実opening/本番は変更しない。旧Phase95〜99の終了した実Cloudflare資源を復活させない。
- 保護PR #42/#96/#100/#102、実接続承認待ちIssue #219/#227/#419を変更しない。
- 未達・別事前承認：LINE公式OAuth/OIDC署名・nonce/PKCEと現行本人、Host-only Secure HttpOnly Cookie/CSRF発行・失効、実サーバーのread-only registryとsession/actorの同一D1スナップショット・原子操作・監査・復旧、初期管理者/日付/金額の実入力、LINE/LIFF実機、真正JST25日自動Cron、業務47 APIのD1切替、本番。
- **重要**：今回の架空actor/session束縛は実native D1の原子スナップショット保証ではない。実証なしにセキュリティ完了や本番利用可能と説明しない。

**初回GitHubチェックポイント時点**：コード/テスト/CI/本資料を作業ブランチに保存した段階。PR CI成功、main統合、Pages/Workers Builds、実Cloudflare/LINE/実機の成功を先取りして記載しない。
