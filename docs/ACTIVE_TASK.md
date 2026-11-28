# 現在の開発作業（既存標準アプリのD1移行）
更新：2026/11/28。基準 main b36afc278ef057bc4bcececbbd22becf982efa9e（#713）。

## 最優先：現在の再開点
- #719 main86abcfe7 CI5/5成功、Worker46121725778/Pages46121724958配備確認待ち。変更部分の実機のみ残り。後続 #708 を最新mainへ追従させ、OIDC優先/LIFF fallbackのセッション検索を1 D1往復、開発者表示の2照会を1照会に集約する候補を再開。既存の移行ツールAPI・権限/CSRF/書込フェンス・失効/長期セッション条件を維持。CI/配備/実機・実時間計測未確認。
- 2026/11/28 #718 main8de31b8c Worker46120262003/Pages46120261302成功、ユーザー実機チェック全5項目OK（実登録は未実施）。追加指示：移行ツールのカナ任意（空文字保存、入力時は既存カナ検証）、配信グループ名設定左・本番環境移行ツール右の同一行。通常の利用申請、権限、本人照合、重複/通知/監査保護は変更なし。CI/配備/変更部分実機未確認。#717 main5bdb8ea3 Worker46118590873/Pages46118590423成功、参加者一覧導線実機未確認。実会員登録・本番は別承認。
- 2026/11/28 最新main 18f7de10 (#716) Worker 46117502040 / Pages 46117501617 成功、日程自動確定の実機未確認。最新ユーザー指示：参加連絡・予定修正の閉じる左に参加者一覧、未フォローでも認証済有効会員は既存閲覧専用APIで表示、一覧閉じるで元の参加連絡（下書き保持）へ。既存単独一覧/管理一覧/旧環境・権限は維持。生成HTML/Chromium回帰追加、CI・配備・実機未確認。移行ツールの直前具体仕様は現時点で確認できず、旧Sheets非移行・実データ保護を維持し別途照合する。
- 最新ユーザー確定：手動日程追加/未確定修正は受付期間内でも未確定。日程自動確定は25日JST 0時の月次イベントのみ、他日/旧15分/追加・修正直後は禁止。翌月末まで、同一月次イベントの後発追加/修正は除外。既存手動確定/収支原子性/日次未回答/正午通知/確定済データ/旧環境維持。auth-bff hook撤去、cron gate・既存回帰・確定仕様反映。CI/配備/実機未確認。#715 main0fbf8bc2 CI5/5・Worker46097366063/Pages46097365503成功、実機未確認。#713 Worker46093810271/Pages46093809337成功。
- 最新ユーザー指示：活性プルダウンが灰色に見える問題。D1 Sky共通CSSで全13画面に、選択可能=白・非活性=灰色（native/aria-disabled、ガチャ個別背景も対象）、既存権限/活性条件/値/選択肢/サイズ/カードタグ維持。旧GAS/Pages原本不変更。既存Chromium回帰で実生成HTML各selectの両状態・復元を確認。CI/配備/実機未確認。#713 CI6/6成功、main b36afc27統合済、Worker46093810271/Pages46093809337開始。
- #714 未登録者向けSkyリッチメニュー：main1ebc7ea4、旧V1同一全面新規登録・既存認証入口・旧V1 fallback、独立画像/定義/alias、default/bulk/削除/本番変更なし。初回配備結果を確認し、実LINE配備成功・未登録者実機を別判定。#713は#714のソース・ワークフローを全保持する。過去記録は[main固定コミット](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/1ebc7ea4b618c88a695ad00f44c7ac103117db4e/docs/ACTIVE_TASK.md)。
- #713：単独練習日程マスタだけにLINE共有を追加した#712の漏れを修正。運用管理メニュー内ダイアログ・単独LIFFの両方でテキストコピー→LINE共有→更新の順。共通処理、管理者・読込完了・画面有効状態、クリック時SDK読込、認証済LIFF管理者限定の既存LIFF ID/CSP、取消・結果不明の非再送。認証・業務DB・コピー・公式配信・旧環境不変。head effa99e8 の業務/Chromium回帰46086760544（job140798027334）成功、両実HTML 360pxとSDK stub成功。head575b5d61 CI6/6成功。ユーザーは単独日程の共有ボタン利用不可を報告後、shareTargetPicker有効化案内に対し「OKです。統合を進めて下さい。」と回答。単独側の確認OKと受け止め、実際の送信到達・設定値は未確認。#714との競合はACTIVE_TASKのみ。両変更を保持し再CI→統合→通常配備→運用管理メニュー経由の実機確認。
- ユーザー確定：複数導線・類似機能の影響を改修前に洗い出し、共通化と主要導線それぞれの回帰を実施（DEVELOPMENT_CONTINUITY_POLICY.md）。友だち追加あいさつ文面はDEPLOYMENT_AND_USER_ACTIONS.mdに保存、専用検証LINE Official Account Managerで編集待ち（Webhook follow返信追加なし、二重応答防止）。旧/本番変更なし。
- #706 配信グループ設定：ユーザー実機6/6完了（[7226216335](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7226216335)、[7230915359](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7230915359)）。登録済み/配信ON、権限・通知設定ON、稼働状況正常。次回2026/12/25 12:00 JST（配信条件成立時）実配信・受信未確認、登録再実施不要、遡及・試験送信なし。#705 個別フォロー独立flag/Cron有効化済（Worker46050941830）、実受信未確認。
- #711 参加連絡：時間区分、折りたたみ参加区分、回答状況バー直下の3日以内未回答警告、未定警告⚠️。CI5/5・Worker46060187250成功。実機未確認。
- N/R80：#709/#710 全80画像配備・照合、採用41（N29/R12）候補5・仮34。#711 main f4e7d03b 初回専用有効化成功（SMASH_NR_REFRESH_READY、旧36 ID保持・44追加）。#712 Worker46062141363/Pages46062140614成功、全80実配信とflag維持確認。実DB更新は開発者本人の停止状態で「N/Rカード80種へ更新」待ち（ユーザー承認済）。所持/履歴/チケット保持・原子処理・結果不明非再送。更新後の確定画像は初回receipt/hash保全のoverlayのみ。画像制作 branch #685 N head afc5a721、R head9d7db244、#700独立候補は直接統合禁止。称号閾値変更未確定。
- #707 固定ヘッダー実機3/3完了、#699 集金4/4、#698 稼働状況5/5、#703 警告アイコン5/5済。再確認不要。#708 D1認証・開発者権限表示重複照会削減Draft head77b6433f、保留中。mainとの競合確認後に再開。

## 確定方針
- GitHub正本、機能完成優先、必要な回帰のみ、同じチャットで継続。仕様優先順位は [SPEC_PRIORITY_POLICY.md](SPEC_PRIORITY_POLICY.md)。承認境界は [DEVELOPMENT_CONTINUITY_POLICY.md](DEVELOPMENT_CONTINUITY_POLICY.md)。
- 独立検証環境の技術操作は[包括承認済](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7131464170)、[11/25最新](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7149504458)。仕様判断、実データ/実会員/実残高、旧環境、本番、旧47 API切替は個別承認。旧Sheets/Form非移行・47 GAS_ONLY維持、認証/権限/監査・結果不明の再送禁止。
- 専用LINE「全力☆スマッシュ D1検証」、専用Full LIFF https://liff.line.me/2012771887-50YzlwL5 。別LINEテスター保留。既存初期残高・日程・領収書を保護。
- 配備待ちで区切る場合も配備確認先・開始条件・実機チェックリスト・報告方法を提示（[手順](DEPLOYMENT_AND_USER_ACTIONS.md#配備待ち時の確認ルール20261127)）。

## 完了済み（実機済みは再試験不要）
- 初期管理者、日程、QR/削除履歴、本人出欠、ビジター、参加者、対戦表、会計、領収書PNG/PDF、現金、権限通知、LINEリッチメニュー等の確認記録は[業務Issue #517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)参照。マイ☆スマッシュ演出A採用は[#663](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663)、#665固定。実機確認済項目を再依頼しない。

## 作業再開
- 日程追加時の自動確定撤去・25日月次限定のCI確認、全成功後に統合・通常配備。#713/#715は実機待ち。

## 未完了・次の作業
1. プルダウン修正のCI・統合・配備と実機、#713配備・運用管理メニューのLINE共有実機、未フォロー者の直接アクセス（登録済/未登録/承認待ち）。単独側OK報告、設定値/送信到達は未確認。実機送信は検証先を本人が選択。
2. N/R80本人更新確認、仮39画像の採用順次配備。#708性能候補を最新mainと照合。既存#662比較Draft/#624先行Draft/#42/#96/#100/#102は無条件統合しない。
3. 通知実受信、別LINEテスター、長期認証7日idle/30日絶対期限の境界、総合回帰/性能計測、正式稼働準備。旧47 GAS_ONLY/本番の承認境界不変。

## 懸念（No-Go）・履歴・仕様
- 旧ACTIVE_TASK全記録は[直前の固定コミット](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/effa99e80e2e27bec341a79dcdbade8b6f6166cc/docs/ACTIVE_TASK.md)にそのまま保持（古い未配備・未登録記述は当時のもの）。[11/27までの履歴](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/8f77d814d60038386192399e58a308f3cb104c3b/docs/ACTIVE_TASK.md)・[SESSION_HANDOFF.md](SESSION_HANDOFF.md)・過去第1〜124工程アーカイブも保持。
- [権限・LINEメニュー](roles-and-rich-menu-v161.md)、[マイ☆スマッシュ](MY_SMASH_SPEC.md)、[正式稼働前改修](D1_RELEASE_REFINEMENTS_20261125.md)、[機能完成計画](FEATURE_DELIVERY_PLAN.md)、[通知](D1_LINE_NOTIFICATION_SPEC.md)。未確認を成功扱いしない。旧環境・実データ・秘密値を保護。
