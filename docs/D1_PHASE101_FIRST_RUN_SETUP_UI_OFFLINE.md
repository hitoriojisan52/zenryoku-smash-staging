# 第101工程：新D1アプリの初回セットアップ画面候補（架空オフライン）

起点：2026/11/23 検証用main `3ef6f3a143f6aa75e7c0b0f8ad62e951e627e807`、第100工程の後片付け完了報告・Issue #426 closed、現存Issues [#219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219) / [#227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227) / [#419](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/419)。

## 目的と不変条件

[新規D1構築の確定方針](D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md)は旧Sheets/Form/旧アプリ台帳を一切D1へ移行せず、新アプリを正本に新規登録する。実初期管理者の本人LINE認証、初期openingの日付と金額は、後日個別承認を経た本人がアプリ画面から入力する。**今回、初期管理者/実日付/実金額を登録する許可を受けていない。**

既存の [第39工程初期化API候補](../d1-staging/phase39/initialization-api.mjs)、[第41工程operationId照合候補](../d1-staging/phase41/operation-result-api.mjs)、[第46工程結果不明ticket](../d1-staging/phase46/unknown-result-recovery-offline.mjs)、第47工程セッション再認証後のサーバーレジストリ・第48工程手動監査UIは業務Workerに未接続。現行47業務APIは全 `GAS_ONLY` を維持し、未統合PR #42/#96/#100/#102には手を加えない。

## 今回作った候補

- [初回セットアップ画面モデル・HTML描画](../d1-staging/phase101/first-run-setup-screen-offline.mjs)。`offlineOnly:true` と `https://setup.fixture.invalid` を明示する以外は生成不能。内部にfetch、Worker route、D1 binding、LINE Token、Cookie、localStorage、sessionStorage、タイマーを持たない。外部から挿入した**架空だけの** `readOnlyStatus` / `simulateWrite` / `readOnlyLookup` を利用するため、このモジュールだけでは実保存はできない。ページ/LIFFには組み込まない。
- 「初期管理者」の氏名・氏名カナの入力候補（氏名カナは全角カタカナ）、「初期残高」の `YYYY-MM-DD` 民生日付と0以上の安全な整数円の**明示入力**候補。**開始日・0円は初期値として与えず、空欄**。管理者の本人確認、1回限りのBootstrap許可、最終管理者保護はこの画面でなく実サーバーの本人認証/一度限りの鍵/権限/排他/監査が必須。UIボタンが有効でもサーバー書込権限を意味しない。
- 必ず`内容を確認`→`確定`という明示操作でのみ架空書込を発行。操作IDは書込直前に注入済みの架空発番関数から**1回だけ**取得。青メッセージにはスピナー、成功緑、警告黄、エラー赤を表示。処理中は操作禁止・二重送信防止、編集は戻るまで行わず、レスポンスのoperationId/状態/初期日付/金額が不一致なら成功扱いしない。
- 成功応答時でも次操作を自動発行しない。サーバー状態の再読取り操作を要求してから、初期管理者登録済みなら初期残高画面を開く。
- 通信断やHTTP 4xx/5xx、不正な/矛盾する成功応答では**結果不明ロック**。新操作ID/POSTの再送、元の金額・日時の勝手な訂正は禁止。第46工程の架空ticketで同じoperationIdをread-only照合。202や503は書込失敗の証明とせず、照合は最大4回。確定した監査結果だけ次の状態READ ONLYを許し、別人/別内容・不正応答・観測上限なら手動監査が必要。ブラウザ再起動でticketが消えた後の復旧は第47～48工程の**サーバー側**保存/認証が必要であり、今回ローカル保存で代替しない。
- レンダラーは埋込テキストをHTML escapeしてXSSを防ぎ、ボタンをinactiveにして表示。現実のBFF/LIFF/外部Webhook/本番UIは一切変更しない。

## テスト・安全境界

[第101工程専用テスト](../tests/check-d1-phase101-first-run-screen-offline.mjs) は未入力/無効カナ・閏年・マイナス/少数/非安全整数・明示0円・2段階確定・連打・再送不可・結果不明の202最大4回/正しい監査200/別金額偽装拒否・HTML XSS escape・偽offline設定拒否・mount/unmountを架空Nodeで検証。[専用CI](../.github/workflows/d1-phase101-first-run-setup-offline.yml) でPhase39/41/46/47/48、47 GAS_ONLY、収支確定順/退会/25日公開回帰も実行。オフラインCI成功は実LINE/OIDC・実D1 nativeトランザクション・本番相当の画面操作の証明ではない。

実GAS/Worker/D1/Sheets/LINE/LIFF/Pages業務UIへの新import、実token/本人・初期管理者・opening入力、既存Secrets/本番設定変更、旧データ移行は**今回0件**。実新アプリ初回セットアップ画面を公開する前には、正規の単一オリジンBFF/LINE nonce/PKCE、Cookie/CSRF、サーバー側current role/本人審査、D1 operationIdと監査atomic、再起動後の結果不明復旧、バックアップ/復元、別承認と実機検証が必要。

## 次段階

第101工程のオフラインUIと先行回帰を検証mainへ保存した後、承認不要な範囲で「第39/41/46/47/48の候補を実Cloudflareや実LINEに導入する前の認証・初期状態/金額/監査整合テスト」と「単一オリジンBFF+各機能の未解決No-Go一覧」を進める。実本人/管理者/金額/本番はユーザー事前承認を維持し、古い第95–99工程のワークフローを復活させない。


## 第101工程追加：初回READ ONLY状態取得障害の安全な再試行

第101 [PR #440](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/440) のCI成功・main `526577ffe401a46e4eec2d682daad63f71a71ae7` 統合後、**状態読取のみ**の通信失敗または不正状態で `blocked` になった画面に「状態確認」ボタンを残す安全改善を実装した。初回読取をやり直すだけなので操作IDの発行・POST・監査記録・初期残高の変更はない。結果不明の保存 `result_unknown` / `manual_review` の再送・通常刷新は禁止を維持する。テストは、初回の読取失敗→明示再読取で回復、返却状態不正→再読取で回復、いずれも業務書込0件/操作ID発行0件を確認する。こちらのオフライン成功をLINE/Cloudflare実ネットワークの復旧実証とみなさない。
