# 第41工程後続：LINE IDトークン本人認証境界の架空オフライン検証

作成：2026-11-22。関連 [Issue #219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219) / [#227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227)。
**既存47 APIは全件GAS_ONLY。既存2D1・現業務Worker/GAS/LINE/LIFF/本番/実個人データは操作しない。旧Sheets/旧フォームのD1移行は禁止。**

## 検証対象

- 現在の独立候補 `d1-staging/phase39/initialization-api.mjs` 初期admin と `d1-staging/phase41/operation-result-api.mjs` の結果照合API。
- LINE公式 [IDトークン検証API](https://developers.line.biz/ja/reference/line-login/#verify-id-token) に相当する**完全な架空応答**を `globalThis.fetch` のオフライン差替えで返す。**実LINE接続は一切行わない**。
- 両APIのデフォルト検証器を呼び、`https://api.line.me/oauth2/v2.1/verify`、POST、`id_token` と `client_id` のbody、URLエンコード、リダイレクト拒否を確認する。
- `iss` 違い、`aud` 違い、`sub` 欠落・不正、`exp` の期限切れ・境界・文字列・小数、空応答、LINE側401/500、JSON破損、ネットワーク例外を**両APIで401 fail-closed**に固定。認証拒否時はD1 `prepare` / `batch` 呼出0、秘密や生subject/tokenの応答開示0。
- 有効な架空LINE検証応答ではPhase39の初期admin単一native batch候補（架空DB）、Phase41の既存監査の本人限定HTTP200を確認。**確定監査があっても期限切れ後の結果開示は禁止**。
- 既存の`tests/check-d1-phase41-result-lookup.mjs`に検証を追加し、既存の[Phase41オフラインワークフロー](../.github/workflows/d1-phase41-result-lookup-offline.yml)で実行。新規Remote workflowや専用Workerコード・schema・bindingは変更しない。

## 成功判定と分離

| 項目 | 試験で証明できること | 今回は証明しないこと |
| --- | --- | --- |
| LINEレスポンス | 公式verifyの要求形式、claimの形式・期限・issuer/aud/subject検査 | LINE公式APIへの**実通信**、外部証明書・チャンネル本物値 |
| 権限 | 無効claim→401・DB書込前に拒否、本人の監査のみ開示 | 実LINE本人のログイン/LIFFとnonceの実セッション連携 |
| 結果不明 | 既存の202/200/同一operationId/CAS回帰を維持 | 実携帯回線断や本番の復旧 |
| 保存 | GitHubブランチ・PR・CI | 新しい実D1の作成・切替、本番 |

**停止・No-Go**：外部LINEや現行Worker/D1を呼ぶ必要が発生した場合、権限のないアカウント/トークンを使う必要が生じた場合、公式の発行者・チャネル・期限・本人照合が一致しない場合、テスト/CIが失敗した場合は進めない。

## 実本人・LIFF試験に進む前のユーザー承認

ユーザーの別途事前承認が必要となるのは、**検証専用LINEテスターの実IDトークンを取得し、検証専用の構成でLINE公式verifyへ実通信する時点**。その前に専用の検証経路と実トークンの生値を保存・ロギングしない設計、最小権限、IDトークンの`nonce`・`aud`・`iss`・`exp`・本人の紐づけ、失敗時停止・後片付けの手順をPRでレビューする。

本番Worker/業務47 APIへ検証用モックを混ぜない。ユーザーに生IDトークン、チャネルSecret、API Tokenをチャットへ貼るよう求めない。実LINE本人の管理者作成や実残高入力・本番反映はさらに別の承認。
