# 第103工程：本人・現在権限を検査する初回セットアップ状態READ ONLYの架空サーバー契約

起点：2026/11/23 main `e43acbf0c6c62cfba812c7f6103d1e4981b560c6`（第102最終引き継ぎ）、[Issue #446](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/446)。[第101初回UI](D1_PHASE101_FIRST_RUN_SETUP_UI_OFFLINE.md)、[第102単調性修正](D1_PHASE102_POSTCOMMIT_READONLY_MONOTONIC_GUARD.md)、第39/41/46/47/48の架空認証・監査候補から継続。

## 1. 第101/102の接続ギャップ

第101/102の画面アダプターに存在する `readOnlyStatus()` は、UIテストが注入する任意の架空関数であり、実業務Workerには対応する同一origin/本人認証/現在権限/CSRF付きエンドポイントがない。画面が状態`uninitialized/0`・`admin_ready/1`・`ready/2`を信用するには、サーバーで現在のsetup世代と認可状態をREAD ONLY照合する必要がある。

**今回追加するのは配備可能なAPIではない**。新[Phase103完全架空モジュール](../d1-staging/phase103/setup-status-readonly-offline.mjs)は`offlineOnly:true`と`https://status.fixture.invalid`以外では生成不可。サーバーから注入される架空authenticate/authorize/readStatus/csrfValid/clockだけを呼び出し、fetch/LINE/D1 bindingやCookie・Secrets・自動ポーリングを一切持たない。新Worker routeへのimportも行わない。

## 2. 採用した最小契約（架空）

- 入力は明示GET相当、同一fixture origin・同一fetchSite・架空CSRF、期限内の架空サーバー検証済みsubject+sessionのみ。callerの`role`・`subject`や画面プルダウンは信じない。
- 有効なsetup stateは厳格に `uninitialized,generation=0` / `admin_ready,1` / `ready,2` の三つ。未知state/世代不一致/読み取り障害はfail closed（503）。架空状態を読み取ったことだけでbootstrap許可と判断しない。
- 初期未登録stateは、対象本人の特別なbootstrap grant、管理者作成後のstateは**現時点の有効admin grant**が必要という設計候補。実世界のbootstrap鍵の一度限りの消費と、同一origin session再発行は第39/44～48/実BFFで別途検証する。
- 状態READ ONLYを2回確認し、途中変化なら409。認証/現在権限も最初と最後の両方で検査し、session subject/IDやrole epochの変化・降格/期限切れなら401/403。**認可判定と状態の原子的スナップショットを実D1で確保できたという主張ではない**。
- 成功時に返すのは`{state,generation}`だけ。LINE ID、名前、会員ID、初期残高/日付、Cookie、operationId、監査原文、Secretsは返却・保存しない。READ ONLY契約は書込み・結果不明の解除を許可しない。
- 第102の世代単調性ガードと合わせ、すでに成功した管理者作成後の古い`uninitialized`やopening後の古い`admin_ready`を再登録の根拠にしない。

## 3. 回帰とNo-Go

[専用テスト](../tests/check-d1-phase103-setup-status-readonly-offline.mjs)は、認証切れ/別本人/CSRF/異origin/role偽装、状態読取2回間の変化、途中降格・role epoch変化・session失効、未知状態、個人情報/金額の非返却、架空UI第101/102との連結（古いreadでも再POST禁止）を検査。[専用CI](../.github/workflows/d1-phase103-setup-state-readonly-offline.yml)は過去の第39/41/46/47/48、47 GAS_ONLY、会計確定順、退会、25日安全性も実行し、新Cloudflare資源・Token/Secretsへの権限を要求しない。

**実配備前の未解決**：真正のLINE Web OIDC nonce/PKCEと同一origin BFF session、HTTP-only Secure Cookie・SameSite/Host/Origin/CSRF・Fetch Metadataの実境界、本人と登録済み会員のサーバー権限再照合、D1 native batch/分散排他・監査atomic・復旧/バックアップ、監査で結果不明の本番復旧、ブートストラップ許可がadminへ切り替わるsession再認証。これらに実接続するのは独立承認後。

**既存不変**：旧Sheets/Form→D1への業務データ移行0/禁止、47業務API全GAS_ONLY、元2実D1・業務Worker/GAS/LINE/LIFF/既存Secrets/実管理者/実opening/本番すべて不変更、過去の第95～99Cloudflare実ジョブは再有効化禁止。保護PR #42/#96/#100/#102を無断マージしない。Issue #219/#227/#419の実本人・真正25日月次実運用/本番承認は維持。PR CI/検証main/Pages/Workers Builds/実機は実際に確認したもののみ成功扱いする。
