# 第45工程：同一オリジン認証BFFと独立D1の単回消費・排他制御（候補／検証中）

2026-11-22。基準main `40618a116ebc81a7f1169ece1d150fab581b3824`。Issue #219・#227、引継ぎ §181。最優先仕様：`D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md`。**Phase44の架空実装から進める独立検証に限り、47既存API GAS_ONLY・旧Sheets/Form移行0・実管理者/残高・本番別承認を守る。**

## 第45工程で変更するもの／変更しないもの

- **変更する候補**：`d1-staging/phase45/`の架空・オフライン専用SQLスキーマ、バインド可能な原子的CASクエリ、`.invalid`に固定した同一origin BFF HTTP契約、SQLiteファイル上の別接続競合・監査/セッションrollback回帰。
- **不変更**：`cloudflare-worker/worker.js`、`gas-staging/`、47 GAS_ONLY、現行LIFF/LINEログイン、GitHub Pages入口、既存2個のD1・GAS/Sheets・Cloudflare Worker、本番、実LINE subject、実初期管理者、実opening。新規認証route/import、D1 migration適用、Cloudflare Secret/Worker設定変更は**この候補には含まない**。
- 実LINE nonce・PKCE認可コード交換、実D1 native CAS、実HTTP Cookie/LIFF動作と端末実機は**未検証**。第42工程の実LINEトークンverify成功はOIDC nonce認証成功ではない。第43工程の実D1 CAS成功は**別API/別表**の実証であり、このSQLを実D1で実証したことにはならない。

## 推奨する将来の同一origin構成（この工程では配備しない）

```text
[LIFF / スマホ top-level navigation]
  → [新規・隔離した単一HTTPS origin のBFF + 静的画面]
      GET  /auth/start         → state/nonce/PKCE発行・browser Cookie発行・LINEへ302
      GET  /oidc/callback      ← LINE Web authorization code + state (top-level GET)
      POST /auth/logout        → Origin + CSRF + セッション失効
      /api/identity/*         → Cookie + CSRF + サーバー毎操作権限再照合
      ├─ [新規・破棄可能D1への認可専用binding]（将来のみ）
      └─ [LINE OAuth token/verify]（将来のみ）
  [現行 github.io UI + 現行 workers.dev 47業務API] → GAS_ONLYのまま
```

**方針**：先行検証は、同一の専用HTTPSホストから静的画面とBFF APIを配信する方式を優先。専用Worker Static Assets等を候補にでき、専用ドメイン取得は必須ではないが、Workers/Pagesの実ルーティングやLINEコールバック登録は未確認。既存`github.io`ページから`workers.dev`へcross-site `fetch`でSameSite=Lax Cookieを送る方式は採用しない。LIFFのiframe内遷移・top-level移動、LINE callback URL登録/既存Endpoint・リッチメニュー/現ログインとの整合は実機/別承認後。**BFFの新URL・LIFF IDを推定で作成・配備しない。**

## 将来HTTP契約

- 認可開始はBFF **同一origin上でtop-level** `GET /auth/start`。サーバーが32バイトCSPRNGでbrowser/state/nonce/code_verifierを発行、browserを先にD1へ登録し、認可試行5分、browser30分。state/nonceはSHA-256、PKCE verifierはサーバー暗号化保管（AES-GCM・固有IV候補）。ブラウザーのlocalStorage・URL・公開ログには持たせない。
- `__Host-zs_p45_browser` と `__Host-zs_p45_session` は `Secure; HttpOnly; SameSite=Lax; Path=/`、`Domain`なし。セッション15分上限・暗黙延長なし。セッションCookieはJSONで返さない。Cookie値とCSRFのSHA256をD1に保存。HTTP応答は`Cache-Control: no-store`・`Referrer-Policy: no-referrer`、CORS許可ヘッダーなし。
- LINE Web Authorization Code redirect は**同一BFF origin**の固定`/oidc/callback`へ。callbackは最上位GETでSameSite=Lax Cookieが付くことを前提に、state（32バイト、43文字）、一意のcode、browser cookieハッシュ、TTLを厳密検証する。callbackはLINEからのcross-site top-level GETなので通常のOrigin/CSRFヘッダーを要求しない一方、**state+browser cookie**が必須。重複クエリ、Open Redirect、他origin、期限切れは拒否。
- **認可コードをLINEへ送る前にD1でstateを原子的にclaimedにする**。D1 CASに1勝以外が出たらネットワーク交換は禁止。認可コード再交換は禁止。LINE token endpointへ`grant_type=authorization_code`、`code_verifier`、完全一致redirect_uri、秘匿されたclient認証を送る。LINE公式verifyまたはサーバー署名検証で`iss/aud/sub/exp/iat/nonce`を必須検査、上流302などは失敗、timeout/本文上限/ログ秘匿。
- 公式検証成功後だけセッション登録を**状態completedへのCAS・セッション1件INSERT・監査1件INSERTの原子的な一括トランザクション**で確定。3件すべて変更1を確認してからsession cookieを発行。権限は付与しない。後続保護APIは毎回本人の会員状態・退会/降格/当番/管理者ロールをサーバー再照合、障害はfail-closed。
- 保護POST等は厳密なOriginとCSRFトークン＋サーバー側ハッシュの照合が必須。CSRF値を取得する場合も同一originの認証済み読み取り口のみ（現工程では未実装）。logoutはD1側のセッション取消しを先に確定しCookieを削除。Cookieの両方を盗まれた端末の防御を「ブラウザー結合」で保証しない。

## CASの原子性と結果不明時

`auth-state-fixture-candidate.sql`にはブラウザー/試行/セッション/監査の**専用4表**のみ存在する。一般業務20表・既存D1 migrationとは意図的に別。 `atomic-queries.json`は次の条件付き操作をD1の`batch()`で実行するためのSQL仕様。

1. **claim**：`phase='pending' AND browser_hash=? AND expires_at>now` かつ有効ブラウザーのときだけ `phase='claimed', claim_id=random-unique` へ更新。続く監査INSERTは取得したランダム`claim_id`に完全一致した行からのみ。**batch全体で変更 [1,1]** の場合だけ暗号化PKCEを取得してLINE交換を開始。違うbrowser・失効・二重callbackは[0,0]、監査INSERTで失敗すればUPDATEごとrollback。
2. **complete**：先のサーバー秘密`claim_id`/未完了状態/有効期限が一致する場合だけ`completion_id`を原子的更新。続けて同一`completion_id`の試行からセッションINSERT、監査INSERT。**batch [1,1,1]** の場合だけCookie許可。エラーなら全rollback、二重実行は[0,0,0]でセッション増殖不可。イベントはstateごとにunique。
3. **途中失敗と結果不明**：claim後にLINE交換失敗・HTTP timeout・ソケット切断・返信消失でもstateをpendingへ戻さず、再callbackで再交換しない。セッション作成後のset-cookie送達が不明なら、**新しいログイン**（新state/nonce/PKCE）へ進む。古いsessionは期限切れで失効させる。D1 commit結果不明をクライアントに成功と表示しない。内部の同一claim completionを再実行するにはサーバーの検証済み成果の持続化と認証が別途必要、ブラウザーの操作で代理させない。
4. **暗号と保存**：候補列には平文subject/code_verifierを置かない。実採用時はAES-GCM鍵の生成/置き場所/ローテーション、nonce/subject/監査の必要最小保持、保存期限、削除/復元、暗号化バックアップと鍵分離、RPO/RTO、復元時の失効セッションの扱いを別途審査。**この候補スキーマを既存本番DBへ直接適用しない**。

Cloudflare公式はD1 `batch()` の順次・トランザクション実行、途中失敗時の全体rollbackを説明している。ただし今回のPython SQLiteトランザクションはD1 Worker native/batchの実測ではない。RESTによるSQL実行とも区別する。https://developers.cloudflare.com/d1/worker-api/d1-database/

## 一時Cloudflare D1 REST batch実測（2026-11-22 実行成功）

`scripts/d1-phase45-remote-cas.cjs` と [Remote workflow](../.github/workflows/d1-phase45-remote-cas.yml)を追加。PRでは**remote実行なし**、mainへの安全な統合後にのみGitHub Environment `d1-staging` の既存D1専用権限で起動する。mainでもrunnerの環境・Cloudflareアカウント・元2DBのUUID/20表0件・架空fixtureを厳密照合し、**実行ID専用の全く新しいD1 1個だけ**を作成する。既存の元2DB、Phase41 Worker、GitHub Pages/LIFF/GAS/現業務Worker、47 APIの変更はない。新規D1にはPhase45の4表のみを実適用し、実LINE利用者や実会計情報を入れない。

実D1 REST `POST /d1/database/{新UUID}/query`の`{batch:[{sql,params},...]}`で並行claim 5件の1勝4敗、complete 5件の1勝4敗、セッション一意制約違反時のrollback、状態・監査の一致を検査。SQLを送る際は対象UUIDを**新DB作成で返されたUUID**に固定し、元DB向けには`SELECT`専用関数しか使わない。正常・異常の両方で新DBのname/UUID/元2DB所有者を再点検してから専用DBだけ削除し、最後に元2DB不変を再確認する。HTTPSの権限とtokenはGitHub Actions環境内のみ、ログに秘密値なし。

**今回の実証**：[PR #265](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/265) の5/5 CI合格→検証main `4a2b2ef425a17bab42f86b874236cd450c2c78d7` へ統合。実remote [Actions #44976822134](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44976822134) のisolated-real-restとoffline-guardは**2/2 success**。同ジョブログで`PHASE45_REAL_REST_CAS_PASS`（5並列claim1勝/4敗、session1件）、`PHASE45_REAL_REST_ATOMIC_ROLLBACK_PASS`（一意制約違反で事前更新/監査が残らない）、`PHASE45_ORIGINAL_TWO_D1_READ_ONLY_INVARIANT_PASS`、`PHASE45_DISPOSABLE_D1_DELETED`、`PHASE45_REAL_D1_REST_PASS_CLEANED`を確認。開始前/削除後の元2 D1不変チェックが通り、新一時D1のみ削除。RESTの**その実行での挙動**は確認済みだが、Cloudflare APIの将来の保証範囲やWorker nativeとの同等性は別の問題。この試験が成功しても**REST batchとWorker native D1Database.batchは別**であり、後者および実HTTP/BFF・バックアップ復元は別途必須。本試験の失敗・cleanup不全時はNo-Goとし、前工程の成功を流用しない。

Cloudflare REST API: https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/ 。

## 検証・停止ゲート

| 区分 | 今工程の判定 |
| --- | --- |
| .invalid BFF：callback/cookie/Origin/CSRF/他origin/重複 | Node架空オフラインテスト |
| SQLite別接続5並列CAS、監査失敗とsession失敗のrollback、再送 | SQLiteファイル架空テスト。**Cloudflare実D1ではない** |
| Phase44 nonce/PKCE、Phase42/43、Phase39/41、47 GAS_ONLY、会計・退会・試合 | PR CIのオフライン回帰で判定 |
| 独立Cloudflare D1 REST `{batch:[...]}`並行CAS・rollback・一時DB削除・元2D1事後不変 | **実測成功**：Actions #44976822134（上記5マーカー） |\n| 独立Cloudflare D1 Worker **native** `D1Database.batch()`・Worker同一origin Cookie/実LINE OIDC/LIFF | **未実施。後続の隔離実験と限定承認を分離** |
| 既存2D1、47 API、GAS/Worker、LINE/LIFF、本番 | **書込/切替禁止** |

## 必須の次の小工程

1. 既存専用Workerを使い回さず、完全独立の新規破棄可能D1にのみこの4表SQLを適用し、**本物のD1 `batch()`でclaim/completeの競合・監査rollback・不変監査・backup/restore・削除・元2D1事後不変を実ログで検証**。事前に所有者・DB名・削除対象ホワイトリスト・既存正本保全を確認。SQLite結果をすり替えない。
2. 次に別専用originで**架空providerだけ**の認可BFFを構築し、Cookieがトップレベルに往復するか・同一originであるかを実機と別に確認。なお実LINE Web OAuth nonce/認可コード/実テスター情報の新規送信は別途限定承認後。既存LINE ID token検証の過去承認を新認可送信の承認に読み替えない。
3. 長期暗号化backup/鍵/データ保持・スマホ物理通信断の受入基準、実管理者/実opening/本番・47 API切替は各々別承認。

公式参照：LINE Web Login https://developers.line.biz/ja/docs/line-login/integrate-line-login/ 、PKCE https://developers.line.biz/ja/docs/line-login/integrate-pkce/ 、Cookie https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Set-Cookie

### 第45工程の検証main配信（区別）

[Pages Actions #44976820947](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44976820947) のbuild/deploy/reportはすべてsuccess、同mainのWorkers Builds `zenryoku-smash-staging-api` もcompleted/success。**Phase45新規BFFは現業務Workerにimportしていない**ため、これは認証BFF稼働の証明ではない。GASと既存LIFF、本番は不変更。ユーザー追加設定は今回不要。
