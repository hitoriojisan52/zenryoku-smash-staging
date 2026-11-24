# 現在の開発作業（既存標準アプリのD1移行）
更新：2026-11-24。基準 main c9511807（PR #545）。詳細履歴はGitHubのGit履歴と #219/#517、FEATURE_DELIVERY_PLAN、SESSION_HANDOFF.md を参照。

## 最新確定方針
2026/11/24 ユーザー明示合意：D1マイグレーションの成果は旧GAS版の標準アプリ画面・操作・確定業務機能を維持し、業務処理/正本をWorker/D1へ置換したアプリ。既存HTML/CSS/JSを直接再利用し、認証/通信アダプターとサーバーAPIを中心に変更する。検証専用画面の新設・同種架空検証・初期設定再依頼を原則停止。完了済みD1基盤と認証を再利用し、変更箇所と具体的リスクのみ回帰。テストデータは開発側で準備。ユーザー実機確認は基本（認証・標準ホーム・運用管理・日程）、会員/参加者、会計、試合、総合の関連機能単位にまとめる（固定工程数ではない）。既存47 GAS_ONLY・旧データ非移行・個別承認・業務安全性は不変。
- 本番開始：残高0円、日程等マスタ空、本人1名のみ管理者。以後標準アプリから新規登録。本番実行は別承認。

## 完了済み
- 専用継続開発Worker/D1構築・接続、LINEブラウザ認証実機成功（Vivaldi。Chromeは認証エラー、原因未確定）。再読込・再訪問・ログアウト等の実機確認済み。LIFF自動認証は標準画面との結合時に確認する。初期設定再依頼不要。
- PR #542 main b2d2e8fd、[自動初期登録 #45347142573](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45347142573) 成功：本人指定管理者1件・架空opening1000円・監査2件整合、他業務表空、初期設定画面閉鎖。登録後の本人権限画面も実機確認済み。
- PR #543 main 208692af、CI 5/5・[Worker #45347759286](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45347759286) とPages #45347758041 成功：日程一覧・追加・確定・照合の5 APIと候補画面を専用stage配備。未認証拒否、初期設定閉鎖、初期台帳/会員不変。後続PR #544で標準画面の実機・業務書込確認済み。
- PR #544 main a336d694、CI 8/8、[Worker #45353931974](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45353931974)・Pages #45353930678成功。ユーザー実機7/7成功（LINE認証・会員権限・標準ホーム・管理者メニュー・日程一覧・追加/確定・再訪問維持）。架空日程2026/11/28、備考空欄。[受入証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7125983812)。同じ確認の再依頼不要。
- 独立native技術検証（#514、PR #530）実行済み。完了済み試験、旧deploy/recover/resume、退役第95〜99 workflowの再実行禁止。

## 作業再開（#517）
- 日程修正：PR #545 main c9511807、CI 6/6、[Worker #45355398940](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45355398940)・Pages成功。未確定・当日以降、関連データなし、日付重複/版CAS/管理者・session fence/監査原子化、READ ONLY照合を既存UIへ結合。修正実機は未確認。2026/11/28の登録済み日程・初期残高維持。
- 日程削除候補：同一native D1のプレビューHMAC・全対象原状態CAS・不変アーカイブSHA・関連行削除・会計残高再計算・監査を一括batch化。追加DDL候補とUI/APIをdefault-offで結合。実環境DDL適用・削除有効化・実レコード削除は別承認。領収書参照/試合準備中・版SHA不一致は未結合のため拒否。25日自動受付：既存native auto APIを専用stage scheduled入口に結合するdefault-off候補。15分間隔案、JST25日境界・翌月末・重複防止・架空実SQLite回帰。実Cron登録・bindingは別承認。次：削除DDL/架空削除とCronの個別承認、LIFF候補PR #546との競合整理、LINE B・標準ホームの業務データ・会員/参加者等を結合。標準アプリで関連機能が揃ってからユーザー実機確認をまとめる。
## 未完了
- 既存アプリ全画面D1結合、会員/出欠/ビジター/会計/試合、LIFF自動認証、性能比較・総合・本番。

## 懸念（No-Go／承認境界と保護）
- 旧Sheets/Formの業務データ移行禁止、既存47業務API全GAS_ONLY。専用検証環境の架空データ利用と本人初期管理者登録は承認済み。既存2 D1/Worker/GAS/LINE/LIFF/URL/ID/Secrets、実残高・他の実会員・本番・API切替・Cron本登録は個別承認。
- 未統合保護PR #42/#96/#100/#102保持、Issues #219/#227/#419/#514/#517保持。旧独立#514環境と専用継続環境を混同しない。本人コード/鍵はチャット・ログに出さない。
- [専用環境構築・配備履歴](APP_NATIVE_BUSINESS_STAGE_SETUP.md)／[機能計画](FEATURE_DELIVERY_PLAN.md)／[継続ルール](DEVELOPMENT_CONTINUITY_POLICY.md)／[次チャット指示](NEW_CHAT_START_PROMPT.md)。
