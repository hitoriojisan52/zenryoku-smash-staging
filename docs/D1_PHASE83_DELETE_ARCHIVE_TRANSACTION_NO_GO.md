# 第83工程：日程削除時のビジター申請preimage・会計・FK保護（完全架空／No-Go）

基準：2026/11/22 第82工程最終main 289a8af845047ffa2e7b865520d56dcfe5ac8a82、[Issue #394](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/394)。実Cloudflare D1へは未接続。既存業務GAS/Worker/LINE/LIFFには変更なし。

## 現行GAS実コードで確認した削除契約

- gas-staging/コード.gs の scheduleDeletePlan_ は対象の opening または confirmed 収支行の削除を拒否し、balanceRecalc_ で残る確定済み収支の残高同値を照合する。
- scheduleArchivePrepare_ は削除前に日程原本、収支、関連8タブの行を削除preimageとして分割保存し、preparedを記録して SpreadsheetApp.flush() 後にデータ削除へ進む。8タブにはビジター申請も含む。
- scheduleDeleteExecute_ は一旦日程を非公開化し、関連する会計・出欠・集金・試合・ビジター申請等の行を削除、最後に日程行を削除して削除アーカイブをcompletedにする。途中失敗・結果不明時は別途手動監査復旧の対象。
- 現行 visitorMine_ は現在のビジター申請表にある本人の未撤回レコードを返す。削除後のアーカイブにある申請を、一般利用者のビジター履歴画面に自動で再表示する仕様ではない。第82工程のUI候補補充はAPIに申請行が返ったときだけ機能する。
- ガードされた確定順・既存残高・権限/操作ID・退会履歴の確定仕様を維持。旧Sheets/Formから新D1へ履歴データは一切移行しない。

## 架空モデルで確認する境界

既存D1候補schemaには practices と、それを参照する visitor_requests・ledger_rows・attendances 等のFKがある。日程親行だけの無断削除や、アーカイブ未保存の子行削除は No-Go。

[架空SQLiteトランザクション候補](../d1-staging/phase83/fictional_schedule_delete_preimage.py) と [専用回帰](../tests/check-d1-phase83-delete-preimage-offline.py) は :memory: 内の完全架空日程/会計/ビジター申請だけを使用。小さな一部の子行に限り、preimage保存→ビジター子行・会計子行削除→日程親行削除→操作監査記録の候補を BEGIN IMMEDIATE でまとめる。途中3か所の故障注入では全変更をrollbackし、参照中の別FK子（例：出欠記録）があれば親削除をFK違反で拒否してrollbackする。

- confirmed/opening収支、古いversion、不適切な架空担当者、有効期限等が未知の認証、後続confirmed収支は削除不可。後続confirmed収支への一律拒否は GAS balanceRecalc_ の同値計算ではなく保守的なNo-Goである。
- 成功時であっても real_go=false、real_recovery_go=false、pii_access=false、real_external_archive_verified=false。架空モデルは既存の他の出欠/集金/試合/領収書・外部Driveや真のWORM、鍵の真正性・権限発行元、D1の実トランザクション実行を証明しない。
- GASの複数タブ逐次削除/prepared→completedと、SQLiteの同一トランザクションの動作を同値とは認定しない。D1実本番へのトランザクション実装は別途ユーザーの事前承認が必要。
- 旧シートの削除行・過去申請をD1へ復元したり、アーカイブのPIIを新しい一般会員の画面に公開したりしない。

## 次の合否条件

Phase82/81/80/79/78の画面・既存GASソース同値、Phase77〜74架空監査No-Go、47 API GAS_ONLY、会計確定順・退会をCIで再確認。今回のオフラインテスト合格は実D1/Worker/GAS/LINE/Drive/実機検証の代わりにはならない。

**変更禁止**：旧Sheets/Form→D1移行0、現47 API GAS_ONLY、元2実D1、実業務Worker/GAS・Google Drive/LINE/LIFF/本人・管理者/初期残高/Secrets・本番には変更なし。保護PR #42/#96/#100/#102、親Issues #219/#227、公開範囲判断待ち Issue #384 を維持。削除・復元・結果不明再POST・claim解除・PII閲覧は別承認なしに実施しない。

## PR #395 オフラインCI確定証跡（2026/11/22）

最終head 69117b9082bc5c92b4f976fbfdd5d7e1570e624e：[Phase83 #45034205366](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45034205366)、[D1 schema #45034205334](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45034205334)、[continuity #45034205494](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45034205494) **3/3 completed/success**。検証main統合9561c0c7efcfb229267eb68522a025382c18ea1b。実D1/Worker/GAS/LINE・本番の動作成功ではない。
