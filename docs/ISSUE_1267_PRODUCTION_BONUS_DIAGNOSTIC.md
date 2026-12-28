# #1267 GEN4 — 本番限定・過去参加差額の単回読み取り

## 承認と固定対象
- 検証実機合格（Issue #1267 コメント8126941912）、検証切替#1270 main 78a22f23a19fb83ba3c4f5a7361923ee7f8b2964、run52148373508成功、対象14／差額0。
- PO 12/28 03:10 JST 本番限定診断経路、CI、独立レビュー1回、条件付き単回読み取り承認（8127112972）。**実付与・本番配備・LINE実通信・環境/権限変更は未承認**。追加課金なし。利用枠取得不能、厳格節約。
- 本番V30 #83 run52088758577 / job161063243475 / applicationRevision 792a4d4684c682e149c1273c28d5c6773cd05359 / versionHash 5dd1b5748738bd94fc0e89d2e5556ac4ea416cc0ce543835798d23e89bfcae98 / deploymentHash 774f3756c9160d7aa35590e20482fd92c8c96b98049c2367017f7f122ec01a5f（実ログ再照合済）。現用APAC DBは旧本番DBと区別し既存両DB一覧、owner/Worker/account commitment、稼働版100%、版のAPP_NATIVE_BFF_DB・revision・origin・業務/認証・F4境界を照合。

## 実行境界
- .github/workflows/production-bonus-migration-diagnostic-once.yml：PR時は架空試験のみ。main統合によるremote自動起動なし。本人workflow_dispatch、main・固定SHA・repo/owner/triggering_actor・workflow/author/初回実行を照合、既存app-native-business-production Environment・共有排他を維持。Secretsはauthorizeには不要、実行jobのみ既存値。
- #1267の未編集owner JSON許可記録（kind=zs-prod-bonus-diagnosis-permit-v1、approvalRecord=8127112972、sourceRun=52088758577、revision、workflowId、runNumber、targetHash、versionHash、deploymentHash、validUntil）。run number固定、最長1時間・作成後の起動・期限厳守・再使用不可。投稿／dispatchはユーザーが操作できる時点で案内。別の古い許可は使わない。
- 検証の既存実SQL（mySmashRewardPending）を厳密に再利用し、同一の本番専用markerへ差し替えるだけ。検証・統合環境混在拒否、setup/active/旧式/受領証未作成を同一SQL内で証明。対象会員、対象外、未精算、差額、整合性のみ集計。上限100対象／150会員、その他既存入力境界、相関読取保守的作業枠30万・実測max500,000 rows。実D1事前上界は未証明。fresh D1/Worker70%・既存reserve（50,000read/2,000write、Worker1,000）と本診断500,000read余地を別に確保し、不明・不足・429/Retry-Afterで停止。
- 同一tokenの直前/直後REST global bracket、既存mutationRateの読み取りPOST扱い、固定APAC /query に一度だけSELECT。許可・稼働版再照合、受信行形状/集計/rowsWritten=0/実測/無料枠を厳密確認。出力は集計・消費量・固定SHA/ハッシュのみ。個人情報なし。INTENT後に結果不明・照合失敗は非再送、追加調査は別途承認。診断結果は差額実行許可ではない。
- 架空SQLiteで実DDL・対象/対象外/不足/重複証跡・100/101境界・本番marker/誤環境を確認。架空provider/owner permit・期限/actor/run・V30/APAC binding・無料枠・対象変動・POST一回・不明応答/書込み/行数超過・個人非出力を確認。実DB未実行。

## 後続（診断結果に応じて別承認）
- 有資格者への正の差額を既存immutable受領証とticket journalで一度だけ補正。最大5名ずつ。未精算や不整合があれば原因調査、正常な対象外残高は変更しない。対象/差額の再計算、確認、排他、再実行防止、無料枠内確保、履歴・残高整合性を維持。通常V30との競合を避けるため新アプリ配備と実移行の順序を明確にする。グローバル切替は全残差と対象外の厳密照合後。
- 互換復旧候補 56e3f6e87de7834b2b3247b7eb5b9c1a0212f39f を実ビルド・独立評価し、配備対象・実行手順を証明する。移行後に旧V30そのままの切戻しは禁止。実付与、本番配備、復旧準備の対象外評価は別承認。

### 2026-12-28 #2 安全停止と修正候補
- 本人許可 8128904687、run 52162774283 / diagnose 161299658035、offline/authorize 成功。固定 main 722cb03657e219fcdd85162e472a15b75cc3a7c8 で `PROD_BONUS_DIAG_ACTIVE_VERSION_BINDINGS` 停止。INTENT/RESULTなし、SELECT送信前、実D1読み取り・書込みなし。本番V30不変。旧run/permitの再利用・再実行禁止。
- V30配備で使用する `sameNormalizedBindings` は D1 の `id` / `database_id` の同一値表現を厳密に正規化する。診断側は `id` に限定していた。応答値の実観測はないため、この表現差は原因候補（確定ではない）。既存正規化を再利用し、完全一致する単一D1、重複/矛盾/環境混入拒否、既存全ピン検証を維持する。エラーを非機密の照合項目別コードに分離。
- 架空APIの別名表現・矛盾・追加D1・環境混入およびSELECT前停止、既存本番/検証診断試験合格。次はCI/独立評価、別の未編集owner permitと新runでのみ、改めて単回読み取りの承認を得る。実付与、配備、LINE通信、環境変更なし。

### 2026-12-28 #5 環境分離誤判定の是正候補
- #1272統合 main477b9deed542c87d06a95794d9f5f9862ac99033、本人許可8130007651、run52169219019/job161320291788。offline/authorize合格後 `PROD_BONUS_DIAG_ACTIVE_VERSION_BINDINGS_ISOLATION`、直前の版・DB・revision・origin・業務フラグ・補正境界の検査は通過、INTENT/RESULTなし、SELECT0、実DB未読・未書込。旧run/permit再使用禁止。
- V30配備時の正本 `scripts/app-native-production-normal-package.cjs:publicBindingPlan` には歴史的名称の `ZS_APP_STAGE_MEMBER_ENABLED`、`ZS_APP_STAGE_DELETE_ENABLED`、`ZS_APP_STAGE_GUEST_ENABLED`、`ZS_APP_STAGE_RECEIPT_ENABLED` が正規のplain_text trueとして含まれる。現用版の識別子・配備ハッシュ固定は合格しており、全stage prefix拒否は正規設定を誤判定する設計だった。4件の名称・型・trueの集合完全一致を既存正規化で厳密要求し、その他stageフラグ/接続先、旧DB、架空専用、複数DB・重複を拒否。安全条件の無効化なし。実際の応答値は出力していない。
- 前回の簡略化しすぎた架空version fixtureを、実production publicBindingPlanによる生成（架空入力）に置換。必須4件の欠落、false、別値、型違い、非許可stage設定・架空専用、既存のDB別名矛盾、単回・無料枠・REST・権限・結果不明拒否の試験。既存本番/検証診断回帰PASS。CI合格後の独立評価・追加許可・新規run以外には実行しない。本番配備、付与、LINE通信なし。

### 2026-12-28 #7 成功・GEN5 原因分類
- #1273 main 9a43093479e2c9a0ca39348740263e42f39bca43、本人permit8136696373、run52209873553/job161451306815。固定V30/環境/無料枠/REST合格、SELECT1、rowsRead16163、rowsWritten0。対象48・差額なし29・確定差額3枚1名・保留18名、対象外0。3枚は全員分ではない。旧許可を再使用しない。
- 本人11:41 JST承認8137022547。旧base集計/判定式をそのまま残し、個人識別子・値を出さない集計拡張：practiceNetInvalid、bonusNetInvalid、oldBonusMismatch、rewardDiff（通常照合pending1）、rewardUnknown（通常照合pending2）、receiptMissing/receiptDuplicate（現行確定会計のcanonical receipt件数0/複数）、proofOther（その他の証明異常）。非排他的な人数であるため合計は保留人数と一致しないことがある。reasonUnion は保留人数と一致、reasonOverlap は複数該当者、reasonMismatch は0必須。過去の証跡の真偽や欠落原因を推測しない。旧5回の残高不整合と正規の未反映を区別する。新permit kind zs-prod-bonus-reason-diagnosis-permit-v1、approvalRecord 8137022547。V30 sourceRun/版/対象/本番Environment/排他/上限/非再送/プライバシーを継承。既存診断機能以外の変更なし。
- 実DDL・架空SQLiteで正常・不足/重複receipt・通常差分・未知source・net異常と複数理由、旧集計完全一致、100/101・scope拒否、余分な出力/分類不一致の拒否、旧許可拒否・通信不明/書込み/読取上限を確認。既存CIと独立レビューの合格後に診断専用統合。本人が操作可能な時に新規許可を作成し、単回SELECTのみ。今回結果による補正設計・実付与・本番配備は別承認。
