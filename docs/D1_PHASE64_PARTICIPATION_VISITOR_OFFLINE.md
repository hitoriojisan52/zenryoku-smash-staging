# 第64工程：出欠本人・ビジター申請・集金/対戦表ロック（架空単一DB原子回帰）

2026/11/22。第63工程と#333=Aに続くオフライン-only新D1業務候補。実LINE、実DB migration、現GAS/Worker/旧Sheets・Driveファイル、47 GAS_ONLY、本番に変更を加えない。

## 現GASとの照合
- `attendanceSubmit_` は未登録LINE本人でも自己出欠できるわけではなく、既存の承認済み活動会員だけ。サーバーで本人のmemberId/氏名・カテゴリを確定し、クライアントから値を受け取らない。既存の同日参加連絡は expectedVersion一致、初回はnullのみ、memo200文字以下、過去/試合セッション/削除復旧・確定会計行はロック。元会員IDと支払履歴が矛盾する場合は拒否。
- `visitorRequest_` は登録メンバーによる代理申請。固定のVR/PV IDと申請者所有権を検証。申請そのものは対戦表作成済でもpending可能だが、その承認はロック。収支確定済み/過去は不可。
- `visitorDecision_` は**管理者のみ** pending→approved、pending/approved→rejected。承認時にビジター出欠を1件生成。承認済みを却下するときは対戦表/参加者未完了アーカイブを確認し、集金済みの場合はチェック解除・現行料金区分に従う収支減算・残高を保護。
- `visitorModify_` は申請元の会員が承認待ち取下げ、承認済みのname/kana/memo/attendance修正だけ可能。ビジター区分/別の申請者は固定。集金済み→欠席でチェック解除と元会計額を引き戻す。管理者の参加者一覧編集は現GAS別経路なので本候補には未実装。
- `participantMatchLocked_` は試合セッションと試合削除アーカイブ未完了の両方をロック。収支確定順序・既存残高不変・退会/再加入・監査/二重送信も維持。

## 架空候補と検証
- `d1-staging/phase64/fictional-participation-visitor-schema.sql`＋ `fictional_participation_visitor.py`：Phase61架空session/fence、Phase62日程/収支行と**同じ一時SQLiteファイル**に架空出欠/ビジター申請/支払・matchロック/アーカイブ・操作監査を作る。`BEGIN IMMEDIATE`内で本人/役割epoch・操作ID+actor/target/payload・版・費用/会計残高と監査を確認。
- 対象は参加連絡の新規/更新、ビジターのpending申請・admin承認/却下・申請者修正、支払済→欠席の収支補正・同日順、試合/会計/未解決アーカイブによる拒否、監査障害全rollback、8並列1更新7同一結果READ ONLY再照合。試合生成・対戦表削除・実来場者/日程削除連動は**未実装**。
- 現GAS料金係数 `SM.fees` = member 800 / student 400 / visitor 1000 / duty 400 / shuttle 400、2/3/4時間係数6/8・7/8・1と100円切上げを**架空計算定数**としてソース照合。実会員/現金データには使用しない。

## 実装前の差分検討・No-Go
- 第64工程は現GASから読み取った**一部の操作状態と再計算**だけを架空化したもので、全収支機能の完全移行検証ではない。既存日程削除の多段アーカイブ/試合進行/visitor全例外/実47 API応答型・性能・UIは別工程で回帰。
- 新しい外部個人情報の保持、実LINE認証、D1本 schema/DDL適用、既存Sheets/旧Driveファイルの移送、実管理者・実残高・47 GAS_ONLY切替・本番を勝手に行わない。
- 次工程は日程削除の「先にsnapshot/非公開化→関係行削除→完了監査」を、現GASの失敗復旧の意味を壊さず架空D1一transactionで照合する。実認証・ストレージ・本番は別承認。
