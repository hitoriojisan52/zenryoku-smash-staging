# 第59工程：収支確定・確定解除の順序/版/現在権限/監査を同一架空SQLiteへ結合

2026-11-22。起点main `17a88e1ffc2687a9a293a781171f7ead864a88ec`、[Issue #323](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/323)、[第58工程§211](SESSION_HANDOFF.md)。本工程は**完全架空・OFFLINE ONLY**。既存の新D1最終schemaや会計計算式の変更を承認/実施するものではない。

## READ ONLYで確認した現行GASの根拠

- `gas-staging/コード.gs` `member_`/ `requireDuty_` + `dispatch_`：収支の書込 `ledger.change` は登録済み有効メンバーのうち当番担当/管理者だけ。操作ID・LockService・操作履歴を保護。`mutateLedger_`の`action=unlock`は管理者のみ。
- `ledgerChronologyCompare_` / `balanceRecalc_`：日付昇順、同日`opening:0, practice:1, reimbursement:2, other:3`、同区分なら`rowId`昇順。会計の残金はopeningを起点に`前行残金+集金額-支出額`。確定済行の残金を後から変えてはいけない。
- `ledgerPriorPending_`：**先行する未確定の非opening行が1つでもあれば、後行の確定は禁止**。開催日が未来なら確定禁止。重複操作に加え`expectedVersion`が現在値と違えば拒否。`ledgerLaterConfirmed_`：後続に確定行が存在すれば前行の確定解除は禁止（同日も同順序で判定）。
- [正式優先順位](SPEC_PRIORITY_POLICY.md)で、収支確定順序・残金・管理者限定確定解除は高優先の既存業務仕様として維持。

## 今回の新しい完全架空候補

- [架空SQL/トランザクションmodule](../d1-staging/phase59/fictional_ledger_atomic.py) は、第58工程 [fictional_access_matrix.py](../d1-staging/phase58/fictional_access_matrix.py)を**テストの1新規SQLite FILE上でだけ再利用**。既存20表候補や第51/55/57のstatusの意味は編集しない。`p59_ledger`/ `p59_ledger_result`の架空会計台帳を足すが、`migrations/`や実CloudflareのD1へは入れない。
- 明示操作`fictional_ledger_action`の1トランザクションは `BEGIN IMMEDIATE` → trusted SERVER verified subject/Session/CSRF/epoch→現在のteam/admin→操作IDの既存成果一致チェック→同一DBの全会計行ソート/開始opening/整数円/保存残高一貫性→対象版CAS→先行pending・後続confirmed／未来日ゲート→状態/version変更→監査・受領記録→残高/金額不変再照合→COMMIT。どこかで失敗すれば**全部ROLLBACK**。
- `action=confirm`は当番/管理者の現行権限で可、`action=unlock`は管理者限定。一般メンバーや、降格/当番チーム停止された古いセッションは、会計行/監査へ書く前に拒否。`opening`はconfirm/unlockのどちらも拒否。
- 操作ID/actor/`ledger.change`/rowId/action/expectedVersionの同値性を記録し、**同一操作の明示的な再照合**は過去結果だけ返し重複更新しない。別対象・別actor・別actionは拒否。`member.manage.withdraw`など非再送業務はこの汎用モデルへ混ぜない。クライアント側の自動POST再送は実装しない。
- balanceは架空整数額のみ（**実会計額は1円も取得しない**）。`confirm`/`unlock`で金額/残金が変わらないことを確認する。収支の新規作成/補正/集金/領収書/試合進行にこの架空モジュールの検証結果を一般化しない。

## 新規オフライン回帰

[専用テスト](../tests/check-d1-phase59-ledger-confirm-atomic-offline.py)：

1. 旧GAS `ledgerChronologyCompare_`、`ledgerPriorPending_`、`ledgerLaterConfirmed_`、`unlock admin`条件のソース文字列を確認する。架空opening 1000円、同日practice/reimbursement/otherの複数行、翌日、未来日の順で、それぞれ確定と逆順の解除を試す。
2. 先行未確定/同日別kind・`rowId`順序の逸脱、未来日、opening、古いversion、一般メンバーによる確定、当番によるunlock、後続確定済みでの前行unlockを拒否。
3. 監査受領INSERT/操作履歴INSERTを意図的に失敗させ、架空収支state/version/operation auditの**すべてがrollback**することを検証。保存残金・集金/支出額・openingは不変。
4. 8並列で**同じ操作ID**：1件だけversion増加、残り7件は同一成果のREAD ONLY照合。8並列で**違う操作ID・同一行・同じ旧version**：1件だけ更新、7件はversion conflict。別本人/対象で操作ID流用は禁止。
5. 当番チーム無効化・管理者降格後の旧セッション/epochでは、決算の書込も監査も禁止。過去会計/試合の実データを一切使用しない。

[専用PRオフラインCI](../.github/workflows/d1-phase59-ledger-atomic-offline.yml)でPhase58〜49の認可・監査、現47 GAS_ONLYと既存GAS収支/退会/試合の回帰を合わせて実行。

## 限界／No-Go

本モジュールは本物のCloudflare native D1 transaction、実LINE OIDC/nonce/PKCE/session Cookie、業務残高・Sheets、実管理者権限、実スマホ操作、実本番環境を**検証していない**。第58の`p58_`本人/epoch状態は**架空**で、Issue #319の正式A/B決定前の本番採用は許可しない。第56匿名HMAC保存 #318 は未承認。

- 旧Google Sheets/Form→D1移行は禁止、既存47業務APIはGAS_ONLYのまま。
- 元2 D1・検証業務Worker/GAS・LINE/LIFF・既存Pages画面とデプロイルート・本番・Secret・ID/URLは不変更。
- 実LINE認証・実初期管理者/実opening日付/金額、新D1最終schema/全API切替、暗号化長期backupとRPO/RTO、本番への適用は別事前承認。

## 次の作業

残る金銭関連の`payment.set`/補正・収支`ledger.change add/edit/delete`と関連する参加者/対戦表ロックを、現行GASの既存仕様と整合するトランザクション候補へ細分化する。追加された業務変更や本人情報の扱いに安全上の影響が出れば、採用/実適用前にユーザーへ差分説明と判断を求める。チャット切替は不要。
