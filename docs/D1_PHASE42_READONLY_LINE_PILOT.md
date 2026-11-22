# Phase42：実LINE IDトークンの独立・読み取り専用検証（準備／承認境界）

作成 2026-11-22。関連 [Issue #219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219)・[#227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227)。ユーザーは「**検証専用LINEテスターの実IDトークンを、独立検証構成でLINE公式に照合する限定試験**」を承認。**実管理者作成、初期残高登録、D1書込、既存業務Worker/47API変更、本番/実データ操作は未承認**。

## 実装候補と保護範囲

- 専用LIFF画面 [p42-line-auth-probe.html](../p42-line-auth-probe.html)、本人操作のみで `liff.getIDToken()` の生トークンをメモリ中で取得し、**独立の検証用Worker**へPOST。トークン、氏名、メール、LINE subjectは**URL/ログ/画面/localStorage/Repository**に含めない。初回画面では自動送信せずボタン操作で送信。正常緑・処理青スピナー・エラー赤・警告黄の共通原則を踏襲。
- 公開設定 [p42-line-auth-config.js](../p42-line-auth-config.js) は `mode:'disabled'`、LIFF ID / Worker URLとも空。既存管理・利用申請・試合LIFFの設定を**変更しない**。この状態では検証は起動できない。
- Worker候補 [line-verify-probe.mjs](../d1-staging/phase42/line-verify-probe.mjs) は、既に専有・所有権を確認している `zenryoku-smash-d1-phase41-setup-worker-stage` 以外で動かない。**D1 bindingなし、D1 SQLなし、GAS/業務APIなし、監査/会員/会計書込なし**。既存Phase41専用Workerを**一時的に使用**し、検証終了後に既存のdisabled Workerへ戻す。現在はまだ配備していない。
- エンドポイントは `POST /p42/challenge`、`POST /p42/verify` とOPTIONS preflightのみ。HTTPS・専用Worker hostname・GitHub Pages origin完全一致、90秒署名付き一時チャレンジ、LINE IDトークン形式・最大長制限、8秒の上流期限、期限切れ時503、無効設定503、成功でも`{ok:true,verified:true,nonceVerified:false}`だけを返す。**本人の生LINE subjectをUIに返さない**。
- WorkerがサーバーからLINE公式 `POST https://api.line.me/oauth2/v2.1/verify` に `id_token` と**サーバー固定**`client_id`を送信。返却claimの `iss=https://access.line.me`、`aud=指定チャネル`、`sub`の形式、`exp`有効性を再検査。失敗時は401/503・情報非開示。上流にトークンを送るのはLINE公式のみ。個人情報・トークンは保存しない。
- **注意**：この短期署名付きチャレンジはUIリクエストのCSRF/期間を制約する仕組みで、OIDC認可開始時に発行する`nonce`とは異なる。LIFF SDKの`getIDToken()`方式では元認可リクエスト`nonce`の真正な一致を確認できないため、結果の `nonceVerified:false` は仕様どおり。**完全なOIDC nonce・セッション結合や、本人への長期的な権限付与を証明しない**。今後の実業務APIには転用禁止。
- LINE公式仕様：[IDトークン検証](https://developers.line.biz/ja/reference/line-login/#verify-id-token)・[LIFFのIDトークン](https://developers.line.biz/ja/reference/liff/#get-id-token)・[エンドポイントURL階層](https://developers.line.biz/ja/docs/liff/developing-liff-apps/)。

## GitHub運用・実行禁止ゲート

- [Phase42 offline CI](../.github/workflows/d1-phase42-line-probe-offline.yml)：架空のJWT/LINE応答で401/200・CORS・署名チャレンジ・時間制限・0 D1・旧Phase39/41・全47 GAS_ONLY・会計/退会/試合回帰。**CI合格は実LINE通信成功と異なる**。
- [Phase42 activation/cleanup Workflow](../.github/workflows/d1-phase42-line-pilot-opt-in.yml)：**検証用mainの公開設定ファイルを明示的に更新した場合だけ**起動。初期`mode:'disabled'`は`P42_NOT_ACTIVATED`でCloudflare API呼出ゼロ。ユーザーが専用LIFF作成・LIFF ID提示後にChatGPTが公開`liffId`と実在するWorker URL・`mode:'active'`をレビュー/PR/CIで確定してから、既存GitHub Environment `d1-staging` と既存**専用Worker限定**編集Tokenを使用し、専用WorkerにだけD1-freeコード＋1時間で必ず無効になるSecretsを配置する。
- 配備前にWorkerの所有者marker/無効状態/既存Secret0件を実読取確認。不一致・権限不足・URL不明ならNo-Go。配備で生成した一時Secret4件は値をログ/チャットへ表示せず、専用Workerのみ。Workerの実deploy後に**架空チャレンジ**のみHTTP検査し、本物のLINEトークンはCI・Actions・GitHubへ渡さない。**実LINE試験はユーザー本人の端末からのみ**。
- GitHubにはユーザー確認後 `mode:'cleanup'` の文書+config PRを作り、同専用Workerのdisabledソース再配備、Secret4→0、所有者/無効状態・無D1を確認する。失敗はNo-GoとしてIssueへ記録。仮に後片付けが遅れても期限経過後はWorker側で503を返すよう制約する。CloudflareのWorkerコード反映・Pages・実機確認は別区分で報告する。
- LIFF ID / channel ID は**公開識別子**であり共有可だが、LINE IDトークン・本人subject/名前、Channel Secret、Cloudflare tokenはユーザーから求めずチャットやGitHubに記載しない。既存の47 APIはGAS_ONLY、旧Sheets/Form移行0、元2D1/既存業務Worker/GAS/本番変更0、未統合PR #42/#96/#100/#102を保護。

## ユーザーが次に行う必要のある作業（設定値だけでよい）

理由：現在の管理・利用申請LIFFは別の既存エンドポイントURLに結び付けられており、それらを改変せずに検証ページで`liff.init()`を行うため**専用LIFFの登録**が必要。

1. [LINE Developers Console](https://developers.line.biz/console/)へログイン。現在「全力☆スマッシュ」の運用管理LIFFを持つ**同じLINE Loginチャネル**を選択。既存LIFFの「編集」「削除」は操作しない。
2. **LIFF → Add**（または追加）を選択し、名前：`全力☆スマッシュ 本人認証検証`、Size：`Full`、Endpoint URL：**`https://hitoriojisan52.github.io/zenryoku-smash-staging/p42-line-auth-probe.html`**、Scope：**`openid`を有効**（不要なemailは要求しない）として登録。
3. 登録後、追加したLIFFの公開 **LIFF ID**（形式`数字-英数字`）を控える。URLの末尾が当該新しいIDであること、Endpointが上記URLであること、openidが有効であることを画面で確認。
4. ChatGPTへ「専用LIFF作成済み。LIFF ID: ...、openid有効、Endpoint URL一致」と返信。LIFF IDは公開識別子だが**IDトークンやLINEアカウントのユーザーIDは送らない**。

この報告を受けたらChatGPTが既存Cloudflareの専用Worker hostname・権限/所有者を照合し、公開設定の更新→オフラインCI→検証main→専用Worker一時有効化のActions実測を行う。その後にユーザーへ専用`https://liff.line.me/<LIFF ID>`の起動・ボタン1回の実機確認を依頼する。**現時点では実LIFF/Worker・LINE公式への実通信は未実施**。


## 2026/11/22：専用LIFF ID受領・二段階の安全な有効化

- ユーザーから公開LIFF ID `2012602642-R0wz2VVM` を受領。既存運用管理LIFF `2012602642-XBSkXduO` と**チャネルID部分 `2012602642` が一致**。これはLINE Developers管理画面上のEndpoint/scopeの外部確認ではない。
- 一度に実トークン用Workerを有効化せず、まず公開configを `mode:'preflight'` にし、新LIFF IDと専用Workerの**想定公開URL**を設定する。このモードでは画面の検証ボタンは有効化されない。GitHub main ActionsはCloudflare **既存の専用WorkerをREAD ONLYでGET**し、所有者marker、無効コード、Secret0、公開GET応答503+marker+fixture_disabledを確認するだけで、Worker/D1/LIFFの設定を書き換えない。
- 公開URL候補は既存業務Workerと同じaccount subdomainに専用Worker名を付けた `https://zenryoku-smash-d1-phase41-setup-worker-stage.hitori-ojisan-52.workers.dev`。**URLは構造から推定しただけなので、実HTTPで裏付ける前にactiveにしてはならない**。GETが失敗・未知コード・権限/Secretが想定外ならNo-Go・Worker書込0で中止。
- read-only事前点検成功を**同一runの実ログ**で確認してから、別PRでconfigを `mode:'active'` に変更する。main Actionsはもう一度所有者・Secret0・公開無効状態を事前照合してから、初めて既存専用Workerだけを短時間有効化する。最新1時間有効期限・本人の手動ボタン操作・認証後のdisabled復旧とSecret4→0を確認する。旧D1 2件、業務Worker/GAS/既存LIFF/47 GAS_ONLY/本番は変更禁止。
- UIは `mode:'preflight'` 中は未準備と表示し、実LINEトークン送信や自動認証は行わない。実機検証を依頼するのは `mode:'active'` とCloudflare独立専用Workerの配備・GET preflightが**実成功した後のみ**。
