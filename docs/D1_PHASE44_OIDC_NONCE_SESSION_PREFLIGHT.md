# 第44工程：OIDC nonce・PKCE・サーバーセッション結合（架空・オフライン候補）

2026-11-22。関連 Issue #219 / #227、引継ぎ §179。

## 基準と境界
- 第42工程：実LINE ID token照合成功、および独立Worker disabled / Secrets0 / 公開HTTP503の後片付け成功。第42工程のHMAC challengeは **OIDC nonceではなく**、返却の nonceVerified:false が正しい。
- 第43工程：独立D1 native CAS/結果不明時の照合/バックアップ・別一時D1復元/実TLS遮断/一時資源削除成功。ただし実携帯ISP切断、長期暗号化バックアップ/RPO/RTOは未完了。
- 第44工程：**完全架空の認可試行とセッション状態機械のみ**。LINE実ID token、認可コード、実Cloudflare、既存LIFF/Worker/GAS/2 D1には接続しない。旧Google Sheets/Formのデータ移行は0、全47 API GAS_ONLY、実初期管理者と実初期残高/日付、本番反映・切替はユーザー別途事前承認。

## 技術方針
LINE Login v2.1のWeb Authorization Codeフローを採用する将来案。サーバーが認可開始ごとに**32バイト乱数**の state / nonce / PKCE code_verifier を生成する。LINE authorize URLに response_type=code、openid、state、nonce、code_challengeとcode_challenge_method=S256を付ける。サーバー側はstateハッシュ、nonceハッシュ、code_verifier、ブラウザー結合、5分期限、消費状態を保存。callbackはstate・元ブラウザー・期限を確認し、**認可コード交換を呼ぶ前に単回消費を確定**、二重到着は拒否する。

実装候補：d1-staging/phase44/oidc-nonce-session-offline.mjs。テスト上ではホスト .invalid のHTTPS origin、offlineOnly:trueを必須とし、Mapでstate遷移を模擬。現業務Workerにimportせず、fetch handler/route/D1/実LINEリクエストを持たない。外部の exchangeCode と verifyIdToken は**テスト専用架空アダプター**。verifyIdToken が verified:true かつ正しいclaimを返した場合だけ、nonce・iss・aud・sub・iat・expを再照合する。JWTのデコード結果やブラウザーの申告roleは信用しない。

本番用の別実装ではサーバーがLINEのtoken APIへcodeとPKCE code_verifier、固定redirect_uri、サーバー秘匿のclient認証を送る必要がある。LINE公式verifyまたは署名検証を**サーバーで成功**させ、nonceと認可開始の保存値を突き合わせる。Cloudflare互換の redirect:manual と3xx/非2xx拒否、上流のタイムアウト、内容長上限、秘密情報非記録を必須とする。**架空アダプター成功は本物のLINE認証成功を意味しない**。

## セッションと権限の設計
- 認可前にサーバーが発行した高エントロピーのブラウザー結合値をcookieに保管する将来案。短期セッションもサーバー保持・ハッシュ化して元ブラウザーと結ぶ。架空候補では認可試行5分、ブラウザー結合30分、セッション15分、暗黙延長なし。
- Cookie実装時はホスト限定 Secure / HttpOnly / SameSite=Lax / Path=/ / Domainなし、__Host- prefixなどを検討。**現候補はcookieを発行しない**。セッショントークン/CSRFトークンをテスト関数の戻り値として返すが、**実HTTP JSONへそのまま返してはいけない**。
- セッションのsubjectが認証済みでも管理者権限を自動付与しない。業務API操作ごとにサーバー上の会員状態・当番・管理者権限を再照合し、退会・降格・失効・照会失敗はfail-closed。初期管理者は第39工程の独立した単回bootstrap許可・監査・排他・最後の管理者保護を維持する。
- Cookieを使った変更要求には厳密OriginとCSRF検証を併用。ログアウトでサーバー側セッションを失効させ、別ブラウザーのセッション盗用を拒否する。

**未解決の配備設計上の課題**：GitHub Pagesのgithub.ioと現Workerのworkers.devは異なるサイトであり、単純なcross-site fetchにHttpOnly SameSite Cookieを付ける想定は成立しない。OAuthコールバックと業務APIの同一origin BFF/同サイトのカスタムドメイン/リバースプロキシ、LIFF内top-level redirect、LINE Developersのcallback登録、Cookie設定、Safari/Android実機の導線を別工程で確定する。既存Endpoint・LIFF・リッチメニューを無断変更しない。**本番移植No-Go**。

## 実D1化前に必要な停止条件
Mapの単一プロセス消費は分散Worker/D1の排他の証明ではない。今後は独立した破棄可能D1で、例えば consumed_at IS NULL / 正しいbrowser_hash / expires_at有効を条件とするUPDATEが変更1行であることを原子的に照合し、同一callback一勝・競合一敗・障害/結果不明の復旧（再送で交換しない）・監査原子性を実測する。token交換中に失敗してもstateを再利用可能に戻さない。照合情報の保存暗号化/消去、鍵管理、短命認証レコードと一般業務情報の保存方針の分離、バックアップ/復元権限も決めるまで実運用No-Go。

## 架空テストと検証区分
tests/check-d1-phase44-oidc-nonce-session.mjs：
- authorize URLとS256、ランダムなstate/nonceの一意性、認可試行・ブラウザーバインディングの期限
- 他ブラウザーのcallback拒否、単回消費・同時3 callback一勝・再送/通信失敗の再実行拒否
- 欠落/別回nonce、issuer/audience/subject/iat/exp不正、provider未検証時拒否
- セッション別ブラウザー・CSRF/Origin・退会/ロール降格・照会障害・logout/期限の拒否
- Phase42 nonceVerified:falseおよび47 GAS_ONLY維持、現業務Worker/既存LIFFの非import

.github/workflows/d1-phase44-oidc-nonce-offline.yml で、Phase44に加え第39/41/42/43工程・D1 app-native/47 API/収支確定順/退会/試合の回帰を実行。**PR #263のCIは4/4成功。実LINE/実D1の成功ではない**。

| 区分 | 現状態 |
| --- | --- |
| Phase44の架空コード/テスト | PR #263 head f6d9a9c、Phase44/schema/仕様/継続性CI 4/4 success（main統合前） |
| Phase44の本物のLINE認可・OIDC nonce/PKCE | **未実施** |
| Phase44のCloudflare Worker/D1接続 | **未実施** |
| Phase44のPages/LIFF/携帯実機 | **未実施** |
| 第42工程実LINE・後片付け、第43工程独立D1安全性 | §177/§179で実証済み（Phase44とは別） |
| 旧Sheetsからの移行・実管理者/残高・本番反映 | **実施禁止/未実施** |

次：本PR CI/チェックポイント保存→同一origin Cookie/BFF設計→独立D1でのstate CAS・LINE server-side token交換の架空実証→**別途ユーザーの限定承認後**のみ実LINE nonce端末試験と明示的後片付け。端末/ISP物理回線断、長期暗号化backup/RPO/RTOと47 API移管は別工程。

公式参照：
- https://developers.line.biz/ja/docs/line-login/integrate-line-login/
- https://developers.line.biz/ja/docs/line-login/integrate-pkce/
- https://developers.line.biz/ja/docs/line-login/verify-id-token/
- https://developers.line.biz/en/reference/line-login/

### PR #263 CIの検証記録（2026-11-22）
PR #263 のコード最終head f6d9a9ce61c9b19b1d15329fbd7f4f008bbe5b77 で Phase44 #44975673364、D1 schema #44975673298、継続性 #44975673395、仕様 #44975673339 が **4/4 completed/success**。初回 Phase44 #44975581968 は説明コメントへの静的検査で failure、コメント修正後再実行は success。 各検査はGitHub Actionsの架空オフライン試験。Cloudflare D1書込、実LINE nonce、LIFF実機、本番の検証を追加実施したとは解釈しない。

## 最終チェックポイント（2026-11-22）

[PR #263](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/263) を検証main d106f84cbe9016c52d7fc21d51a4eb0570611b59へ統合。最終head 9424b785cb6da1b32c147ff653bc146d990e26e4 の **5 CI成功**：Phase44 #44975764282、Phase42 #44975764302、D1 schema #44975764281、spec #44975764306、continuity #44975764311。既存Phase42テストの稀な署名改ざん失敗を確定的な1文字差へ直し再実行で成功。GitHub Pages #44975801076 deploy success、Workers Builds同main success。**新規OIDC handler/実nonce/実LINEサーバー交換/実D1 session store/LIFF実機は未配備・未検証**。初回/中間CIの失敗履歴 #44975581968/#44975729220 は別途保存。
