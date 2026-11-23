# 第104工程：同一オリジンBFFと初回設定状態READ ONLYの完全架空結合

起点：2026/11/23 main `ded543a0026721677540352dc16745a33c0de4e6`、SESSION_HANDOFF §279、[Issue #449](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/449)。第44 OIDC nonce/PKCE／第45 [same-origin BFF契約](../d1-staging/phase45/same-origin-bff-contract.mjs)／第47サーバー操作ID復旧／第101〜103初回画面・状態の架空検証を踏まえる。

## 1. 経緯と今回修正するギャップ

第103工程の[状態確認候補](../d1-staging/phase103/setup-status-readonly-offline.mjs)は、サーバーから渡された架空session/CSRF/権限と状態を2回照合できるが、**外側のHTTP Requestのhost-only Cookie、CSRFとサーバーsessionとの暗号学的な結合**をまだ扱わない。第45工程は独立したCookieパーサーとsame-origin制約の候補であり、両者をつなぐ架空BFF ingressが欠けていた。

新[Phase104オフライン状態取得BFFモデル](../d1-staging/phase104/same-origin-setup-status-bff-offline.mjs)はこの境界だけ結合する。**配備可能なWorker routeではない。** `offlineOnly:true`、厳密に `https://bff.fixture.invalid` のみで生成する。外部リクエストを模したNode `Request` を受けるだけで、ネットワーク送信、D1 binding、LINE/OIDC token、実管理者、実API/業務POSTは存在しない。実業務Worker・LIFF・Pagesからはimportしない。

## 2. 架空結合の具体的な契約

- **入口**：`GET https://bff.fixture.invalid/api/setup/status` のみ。他メソッド、クエリ、fragment、別originは拒否。Fetch Metadata `Sec-Fetch-Site: same-origin`、`Sec-Fetch-Mode: cors|same-origin` を要求し、存在するOrigin/Hostが矛盾すれば拒否。未知のブラウザー互換性を本番で無断拡張しない。
- **Cookie**：第45候補の`__Host-zs_p45_session`と`__Host-zs_p45_browser`を各1個厳格解析。重複、欠損、不正文字列を拒否。`__Host-`属性の実発行・Secure/HttpOnly/SameSiteはPhase45の架空契約と後続の正式BFFで別途検証する。Phase104は**Cookieを発行・更新しない**。
- **CSRF**：43文字の`X-CSRF-Token`を要求。サーバー注入の架空セッションレコードに保存した**ブラウザーCookieのSHA-256とCSRFのSHA-256**が両方一致する場合のみ認可状態確認へ進む。生トークンを返さない。単にヘッダー形式が正しいだけでは許可しない。
- **サーバー再照合**：初回照合に加え、第103の2回認証/状態参照ごとにセッションを再取得して**失効、期限切れ、セッションID切替、ブラウザー/CSRFのローテーション、権限・role epoch変化**を検出しfail-closed。第103のサーバー注入権限と状態2回一致のチェックを尊重し、callerの`role`や`subject`ヘッダーを信頼しない。
- **レスポンス**：成功200は`{state,generation}`のみ。異常時は一般化した401/403/404/409/503等のエラー識別だけ返し、Cookie、LINE user ID、CSRF、会員名、日付・金額、監査、内部DBエラーは返さない。no-store、no-referrer等。CORS許可とSet-Cookieは付けない。
- **UIとの結合**：第101/102の架空UIはこのREAD ONLY状態をアダプター経由で受け取る。成功済み管理者登録後に古い`uninitialized/0`が返っても、新しい操作ID/二重POSTは禁止。実APIの業務保存とつながっていないため、自動的に初期管理者や残高は作成しない。

## 3. テスト

[第104工程専用回帰](../tests/check-d1-phase104-same-origin-setup-bff-offline.mjs)は、正常な0/1/2世代、Cookie欠損/重複/すり替え、CSRF不一致/変更、別origin/host/GET query/Fetch Metadata欠損、期限切れ/失効、途中セッション切替/権限失効/世代変更、ステータス形状不正、機密返却なし、UI第102の保存後古い状態の再登録禁止を架空Nodeで確認する。[専用GitHub-only CI](../.github/workflows/d1-phase104-offline-same-origin-bff.yml)で第44/45、39/41/46/47/48、101〜103と47 GAS_ONLY/会計確定順/退会/25日ルールの回帰も維持する。

## 4. 実接続のNo-Goと次の安全な進め方

この架空コードをそのまま実Workerへ配備することは禁止。真正の同一origin BFFでは、LINE公式OAuth/OIDC code交換・署名/nonce/PKCE検証、Durable D1側のブラウザー/セッション/CSRFハッシュ管理と失効CAS、実HTTPのHeader正規化/duplicate・Origin/Fetch Metadata対応とLIFF iframe/トップレベル遷移、CSRF発行とセッション再発行、D1の権限・状態スナップショット/監査原子化、未知結果のoperationId復旧、実機とバックアップ/復元を**別途承認・実証**する。今回のヘッダー/Hashを通ったことはそれらの安全性を証明しない。

**保護状態**：旧Sheets/Form→D1移送0件・禁止、現47業務API全GAS_ONLY、元2実D1/現業務Worker/GAS/LINE/LIFF/既存Secrets/実管理者・実opening/本番無変更。第95〜99工程の退役Cloudflare実ジョブは再開しない。保護PR #42/#96/#100/#102、承認待ちIssues #219/#227/#419を維持。ユーザーの追加設定操作なし。

**初回チェックポイント**：本資料のコミット時点で新PR/CI/main統合/Pages/Workers Builds/実機は未確認。結果取得後に状態を分けて最終記録する。
