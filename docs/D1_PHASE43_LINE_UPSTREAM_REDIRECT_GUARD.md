# D1第43工程 — 独立API候補のLINE上流リダイレクト安全化（架空/オフライン）

日付：2026-11-22。Issue [#219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219) / [#227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227) に関連する後続検証。第42工程の実LINE IDトークン1回成功と専用Worker完全cleanupは維持するが、**OIDC nonceとセッション結合を実証したわけではない**。

## 発見した差異と修正範囲

第42工程のCloudflare互換修正（PR #256）でLINE公式への外部fetchを `redirect:'manual'` に改めた一方、未配備の第39工程 `initialization-api.mjs` と第41工程 `operation-result-api.mjs` のLINE公式verify呼出しは `redirect:'error'` のままだった。Cloudflare Workersの外部fetchでは `redirect:'error'` は非対応と確認されている。放置すると、将来の隔離Worker接続時に認証が正常に通らず、結果不明時の照合にも影響する。

**今回の変更**：両API候補で `redirect:'manual'` に統一し、HTTP 3xx・非2xx・通信失敗を401でfail-closedにする。リダイレクト先へIDトークンを送る追跡処理は行わない。公式の200で正しいissuer/audience/subject/expとなる場合も、既存のセットアップ鍵・権限・DB側の保護を省略しない。

**今回変更しないもの**：公開済み第42工程専用LIFF（`mode:'cleanup'`）、専用Worker disabledソース/Secrets0、既存業務Worker、GAS、2つの既存D1、47 GAS_ONLY API、既存LINE/LIFF、実初期管理者/会計/本番。候補APIは既存Workerへimport・route追加・bindingしない。旧Google Sheets/Formからのデータ移行0件。

## オフライン回帰の合否

[第43工程テスト](../tests/check-d1-phase43-line-redirect-offline.mjs) は完全架空のLINE IDトークン・claims・DBモックを使い、両候補APIについて301/302/303/307/308、400/401/500、通信例外を401として拒否し、verifyへの一回のPOSTが `redirect:'manual'` であること、転送先への再送ゼロ、D1読取・書込ゼロ、レスポンスへの生token/subject非出力を検証する。合成200応答についても認証が通っただけで権限なし状態から業務書込はできないことを確認する。

[専用のPR CI](../.github/workflows/d1-phase43-line-upstream-safety.yml) にPhase39/41の既存初期化・結果照合、実SQLite架空トランザクション、47 GAS_ONLYと収支確定順序/退会の回帰を併走させる。**PRのCIが実際に成功するまで合格とは書かない**。GitHub CIが成功しても、Cloudflare実Workerまたは実LINE認証の新たな成功ではない。

## 残る独立した安全性ゲート

1. **真正なOIDC nonce/session結合**：第42工程のchallenge-HMACはLINE認可時nonceではない。LINE SDKの `getIDToken()` を受け取ってverifyするだけではnonceを保証できない。認可開始前のnonce発行、サーバー側セッションとの結合、LINEが署名したclaims中のnonce検証、単回消費、期限・別端末・リプレイ・ログアウト・権限再照合を新規設計し、架空試験と実環境試験を明確に区別する。真のnonce実証前に初期admin/会計APIを公開しない。
2. **結果不明と回線途絶**：同一operationIdで202 pending_or_not_foundを維持し、タイムアウトだけで「未保存」と判断しない。実機の通信切断はユーザーが参加する限定試験を別途設計する。
3. **長期暗号化backup/RPO/RTO**：第40～41工程の一時DB復元試験は長期保持・暗号化・鍵ローテーション・保管先分離・復旧時間を保証しない。保存期間・暗号鍵管理・復元権限・RPO/RTOの受入基準は未確定として整理する。
4. **実管理者・実初期opening・本番**：いずれも別の明示事前承認までNo-Go。Cloudflare remote D1への書込、Worker deploy、Secrets変更は本PRでは行わない。

Issue #219/#227はopenを維持し、未統合 #42/#96/#100/#102には手を触れない。
