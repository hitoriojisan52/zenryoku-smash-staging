# 現在の開発作業（既存標準アプリのD1移行）
更新：2026-11-24。基準 main 184e1a6c（PR #547）。詳細履歴はGitHubのGit履歴と #219/#517、FEATURE_DELIVERY_PLAN、SESSION_HANDOFF.md を参照。

## 最新確定方針
2026/11/24 ユーザー明示合意：D1マイグレーションの成果は旧GAS版の標準アプリ画面・操作・確定業務機能を維持し、業務処理/正本をWorker/D1へ置換したアプリ。既存HTML/CSS/JSを直接再利用し、認証/通信アダプターとサーバーAPIを中心に変更する。検証専用画面の新設・同種架空検証・初期設定再依頼を原則停止。完了済みD1基盤と認証を再利用し、変更箇所と具体的リスクのみ回帰。テストデータは開発側で準備。ユーザー実機確認は基本（認証・標準ホーム・運用管理・日程）、会員/参加者、会計、試合、総合の関連機能単位にまとめる（固定工程数ではない）。既存47 GAS_ONLY・旧データ非移行・個別承認・業務安全性は不変。
- 本番開始：残高0円、日程等マスタ空、本人1名のみ管理者。以後標準アプリから新規登録。本番実行は別承認。

## 完了済み
- 専用継続開発Worker/D1構築・接続、LINEブラウザ認証実機成功（Vivaldi。Chromeは認証エラー、原因未確定）。再読込・再訪問・ログアウト等の実機確認済み。LIFF自動認証・標準画面・日程登録/修正・再訪問も実機7/7成功（#546）。初期設定再依頼不要。
- PR #542 main b2d2e8fd、[自動初期登録 #45347142573](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45347142573) 成功：本人指定管理者1件・架空opening1000円・監査2件整合、他業務表空、初期設定画面閉鎖。登録後の本人権限画面も実機確認済み。
- PR #543 main 208692af、CI 5/5・[Worker #45347759286](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45347759286) とPages #45347758041 成功：日程一覧・追加・確定・照合の5 APIと候補画面を専用stage配備。未認証拒否、初期設定閉鎖、初期台帳/会員不変。後続PR #544で標準画面の実機・業務書込確認済み。
- PR #544 main a336d694、CI 8/8、[Worker #45353931974](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45353931974)・Pages #45353930678成功。ユーザー実機7/7成功（LINE認証・会員権限・標準ホーム・管理者メニュー・日程一覧・追加/確定・再訪問維持）。架空日程2026/11/28、備考空欄。[受入証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7125983812)。同じ確認の再依頼不要。
- 独立native技術検証（#514、PR #530）実行済み。完了済み試験、旧deploy/recover/resume、退役第95〜99 workflowの再実行禁止。

## 作業再開（#517）
- #547 main 184e1a6c、CI 6/6、Worker #45358792013・Pages/旧read-only smoke 成功。日程自動受付・削除ユーザー実機7/7成功（[Issue #517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7126990522)）。専用Cron 15分間隔・6保護trigger確認済み。実DBアーカイブSHA/自動受付監査/残高の直接照合を次の通常配備で実施。既存11/28日程維持。
- 次：LINE B向け日程応答を認証済D1 APIに結合。既存Webhook/リッチメニューの変更は別承認。会員権限管理は既存標準UIを再利用してまず管理者READ ONLY一覧を接続、申請・承認・修正・権限・退会は未接続で非活性。
- PR #545 main c9511807、CI 6/6、Worker #45355398940・Pages #45355398136・既存読取smoke #45355399000 成功。日程修正の実機はLIFFで確認済み。確定済2026/11/28は変更しない。
- LIFF正式入口は既存標準UIを再利用する。公式SDKで発行された生ID/access tokenを同一チャネル・同一subjectとしてWorkerで検証、独立の単回challengeと短期D1 session、tokenの別ブラウザ再利用拒否、CSRF・既存業務のsession fenceを保持する候補。独自OIDCのnonce/PKCE証跡は改変・偽装しない。LIFF SDKはアプリ指定のnonce/PKCEを公開していないため、盗まれた両bearer tokenの初回利用まで同等に阻止できるとはみなさない。専用LIFF新設・2表の非破壊追加・binding有効化は2026/11/24個別承認済み、#546/main c3691b68、CI 6/6、Worker #45357370976、Pages #45357369330、旧read-only smoke #45357370791 成功。専用LIFF https://liff.line.me/2012771887-50YzlwL5 でユーザー実機7/7成功（[受入証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7126407214)）。既存リッチメニュー変更なし。以後実機は専用LIFFを使用。
- 日程修正：未確定・当日以降、関連業務/アーカイブなし、日付重複拒否、現管理者・setup・session fence・版CAS・操作IDと監査の同一D1 batch、結果不明READ ONLY照合を既存標準UIへ結合。既存の日程と残高は維持。CI/配備/実機の証跡はPR/Issueを確認。
- 次：日程削除（関連データ・会計保護・アーカイブ、実レコード削除は別承認）、25日自動受付（Cron実設定は別承認）・LINE B、標準ホームの業務データ、会員/参加者等を既存ソースと確定仕様に沿って結合。標準アプリで関連機能が揃ってからユーザー実機確認をまとめる。
## 未完了
- 既存アプリ全画面D1結合、会員/出欠/ビジター/会計/試合、LINEリッチメニュー正式切替、性能比較・総合・本番。

## 懸念（No-Go／承認境界と保護）
- 旧Sheets/Formの業務データ移行禁止、既存47業務API全GAS_ONLY。専用検証環境の架空データ利用と本人初期管理者登録は承認済み。既存2 D1/Worker/GAS/LINE/LIFF/URL/ID/Secrets、実残高・他の実会員・本番・API切替・Cron本登録は個別承認。
- 未統合保護PR #42/#96/#100/#102保持、Issues #219/#227/#419/#514/#517保持。旧独立#514環境と専用継続環境を混同しない。本人コード/鍵はチャット・ログに出さない。
- [専用環境構築・配備履歴](APP_NATIVE_BUSINESS_STAGE_SETUP.md)／[機能計画](FEATURE_DELIVERY_PLAN.md)／[継続ルール](DEVELOPMENT_CONTINUITY_POLICY.md)／[次チャット指示](NEW_CHAT_START_PROMPT.md)。

- 2026/11/24 ユーザー明示承認：専用LINE LoginチャネルのLIFF新規1件、専用D1認証用2表の追加、専用Worker LIFF認証有効化・結合検証。既存環境/本番/リッチメニュー不変。#546で自動配備を実装。結果はActions・#517で確認、LINE実機7/7成功。

- #547：削除（アーカイブ・残高・監査・CAS）と25日自動受付のdefault-off候補を#546と結合調整。追加DDLの実適用・削除有効化・架空実レコード削除・Cron登録（15分間隔案）・自動受付の架空データ更新は別承認。現行11/28確定日程を変更・削除しない。LINE B/会員等は未完了。

- 2026/11/24 個別承認受領：専用検証D1の6保護trigger追加、専用Worker削除機能有効化、架空日程1件削除検証、15分間隔Cron登録と架空日程の自動受付検証。既存11/28・修正確認日程の削除禁止、受付期間に従った自動確定は承認済み。既存環境・本番・47 GAS_ONLY・旧データ非移行を維持。#547に自動配備を実装。LINE本人認証を迂回して削除は行わず、実機の新規架空日程のみ対象。実Cron実行・削除アーカイブの照合は登録成功と別判定。

- #548 main b3ad4f2e、CI 6/6成功。実配備 #45362685165 は新しい受入照合で SCHEDULE_AUTO_DELETE_WITNESS_NOT_FOUND によりアップロード前に停止。削除アーカイブSHA/削除監査の一致確認は通過したが、そのアーカイブの自動受付監査紐付けは未確認。原因分類のread-onlyモードで調査。既存Workerの#547配備は維持、データ修正・削除・再送なし。ユーザー報告7/7とDB受入証跡を区別する。
