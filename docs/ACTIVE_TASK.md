# 現在の開発作業（既存標準アプリのD1移行）
更新：2026/11/24 21:26以降。基準 main 670e3952（PR #559）。過去の詳細は[保存済みACTIVE_TASK](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/03014344b822e6f06b435dbe0107c82899be34df/docs/ACTIVE_TASK.md)、GitHubのPR/Issue #517、FEATURE_DELIVERY_PLAN、SESSION_HANDOFF.md を参照。

## 最新確定方針
- [ユーザー明示承認 2026/11/24 21:26](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7131464170)：独立検証環境の構築・設定・DB構造・機能有効化・デプロイ・自動化・安全な架空試験は包括承認済み。業務/UI仕様の判断、安全基準変更、実データ・既存運用環境・本番は個別承認。必須Environment承認と技術安全ゲートは維持。[継続方針](DEVELOPMENT_CONTINUITY_POLICY.md)。
- 既存標準画面/確定済み業務仕様を維持し、業務API・正本をWorker/D1に結合する。旧Sheets/Formからの移行禁止、旧47 API GAS_ONLY。初期管理者・初期値の検証データは開発側で準備、本番開始時は0円/日程等空/本人管理者1名、本番は別承認。別LINEテスターの実機はユーザー指示で保留。

## 完了済み
- 専用新Worker/D1、本人指定初期管理者、架空残高1000円（#542）、認証・標準ホーム・日程登録/修正/確定（#544/#546 実機7/7）、自動受付/日程削除（#547 実機7/7、#549/#550 実D1で独立2機能の監査照合成功）。同一日程の自動→削除連続証跡は未確認。既存11/28日程維持。既存ブラウザ認証Vivaldi成功、Chrome原因未確定。
- 専用LIFF入口：https://liff.line.me/2012771887-50YzlwL5 。会員/利用申請・退会/再加入 #551、出欠/ビジター #552、集金・現金 #553、全体収支/立替 #554、対戦表 #555 は専用Worker配備済み。後続の実機・実会計/試合書込は未確認。別LINEテスター保留。#555 main 358a7634・Worker 45373261930 成功。
- QR #556 PR CI6/6（db2535ad）、main 03014344にユーザー承認で統合。Pages 45393712825 成功。専用実配備 45393713363 のoffline-safety成功、実行mode enable-guest は配備後の空集合witness誤判定で失敗。既存日程・台帳の事前照合成功。

## 作業再開（#517）
- ユーザー初回認可22:59 `receipt_store_unavailable` Code.gs:41。Drive読取で親子とも同じ2ユーザーとリンク閲覧（検索不可）、親子でowner/writer逆転を確認。誤った完全ACL一致条件を修正。共有対象一致・各ACLの厳密なrole構成、親子個別role含むfingerprint固定、ファイルACLは同一対象と閲覧範囲・読取前後のACL不変を確認。共有設定/ファイル変更なし。初回認可は修正版配備後再確認。
- #561 main b8d4dfe0、PR CI3/3、実Actions 45406054211 3/3成功。専用GAS新規1件の作成・ソース照合・閉鎖Webアプリ配備完了。本人OAuth認可前。Google Drive APIを新GASの高度なDrive v3サービスとして明示有効化する。既存claspによる自動更新は専用タイトル1件・前版ソース/デプロイ一致を確認して同じデプロイのみ更新し、通常main変更で新規作成しない。旧GAS/Drive ACL等不変。
- [2026/11/24 22:37 clasp追加承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7133109037)。#560 Draft a34cd9a CI5/5（模擬Drive/SQLite）。専用補助GASだけを先行構築する。新規 standalone 一度限り、既存GAS/Drive/ACL変更なし。既存seedの用途分離HMAC鍵のSHA-256 commitmentのみGASソースに設定、実鍵はソース/ログに置かず本人OAuth認可後に初期化。作成結果不明は再作成禁止、Drive/ログで照合。
- #557 main bc5e999d、CI4/4、Worker #45394324633・Pages #45394321393 成功。初回guest有効化済みbindingを照合・保持し、通常update-scheduleで配備成功。既存台帳・日程・匿名拒否正常。実リンク発行/実機は未実施。
- #558 main 8f99078c、CI4/4・専用Worker 45396712876、Pages 45396711452 成功。日程削除後のQR発行監査と不可変アーカイブを双方向照合。実機未確認。
- 新候補：管理者専用の削除履歴READ ONLY確認を標準管理メニューに追加。日程・削除日時・各保全件数・SHA照合のみ、raw snapshot/PII/参照ID/トークンは返さない。復元・再実行・削除なし。QRのブラウザactor flag欠落を修正しブラウザtransport回帰を追加。初回CIは元live.jsとの完全一致テストがnative限定加工により失敗。差分2箇所のみを逆変換して原文一致する回帰に修正。再CI/配備未確認。
- 次は領収書アップロード・アプリ内表示（既承認Drive維持 #333=A、旧ファイル/ACL不変、1.5MB/4形式、収支と添付の部分失敗対策、削除時参照保全）。補助GAS等の実装を検討、仕様変更を勝手に確定しない。

## 未完了
- 領収書、管理者の手動復旧、会員・参加者・会計・試合の実機総合/性能比較、正式切替・本番。
- 既存LINEリッチメニュー/Webhook・旧47 APIの切替は未承認。

## 懸念（No-Go／承認境界）
- 既存2 D1/Worker/GAS/LINE/LIFF/実データ/本番は無断変更しない。旧Sheets/Form/領収書の移送禁止。旧退役第95〜99 workflow再実行禁止。必須承認と安全ゲートを保持。結果不明の変更は無条件再送しない。
- 未統合保護PR #42/#96/#100/#102、Issues #219/#227/#419/#514/#517保持。旧独立#514環境と専用継続環境を混同しない。
- [専用環境構築・配備履歴](APP_NATIVE_BUSINESS_STAGE_SETUP.md)／[機能計画](FEATURE_DELIVERY_PLAN.md)／[継続ルール](DEVELOPMENT_CONTINUITY_POLICY.md)／[デプロイ方針](DEPLOYMENT_AND_USER_ACTIONS.md)。
