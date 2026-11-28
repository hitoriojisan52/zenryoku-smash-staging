# 現在の開発作業（既存標準アプリのD1移行）
更新：2026/11/28。基準 main `787246b63c2d0199a116063d3e157e76ba5ee8d3`（#722）。

## 最優先：現在の再開点
- 2026/11/28 ユーザー指示：性能改善に先立ち横断的技術負債整理を優先。126 workflow定義、262 tests配下ファイル、237 docs配下ファイル、55 scripts配下ファイルを基準SHAで棚卸し。第一差分は新D1生成時の未使用旧エラー関数除去（旧GAS/Pages原本・共通エラー辞書・安全制御は不変）、既存エラー回帰に生成物の構文・単一実装確認を追加。PR CI・配備・実機未確認。次は生成パッチ依存関係、実行経路別CI重複、撤回済み仕様の実参照、API/D1アクセスを確認。歴史資料・保護PR・退役ガードは無条件削除しない。実データ/本番/47 GAS_ONLYは不変。
- #722 main Worker業務46129250942（offline-safety・manual-new-business-stage-only成功、receipt-discovery系skip）・Pages46129250287成功。#721時の失敗は履歴。実機未確認。
- #721 統合済、PR CI5/5、Pages46128060662成功、Worker46128061299は配備前Chromium再検証で失敗・未反映。ユーザーのOK報告は新Workerの配備成功と区別する。横断見直し継続：共通エラー閉じ直後の非同期状態競合を実dialog状態で判定、領収書添付部分失敗の収支保存済み案内を固定コード化、移行ツールの重複/申請履歴/操作照合、ビジター入力、通知配信先、カード編集の理由伝達を補完。保存結果不明時のjournalと再送禁止を維持。参加連絡の明確な拒否理由と保存成功後の読込失敗を分離し、会員管理の保存後読込失敗も共通表示へ接続。CI/配備/実機確認待ち。
- #718/#719 本番環境移行ツール：LINE ID・氏名必須、カナ任意、本人照合チェック必須、一般会員の個別直接登録、承認・登録通知なし。開発者限定、重複/監査/結果不明保護。#719 main86abcfe7 Worker46121725778/Pages46121724958成功、ユーザー実機2/2 OK（#718実機5/5済）。実登録なし・本番別承認。旧/移行先LINEプロバイダー一致は未確認。
- #708 認証性能改善：最新head c2c55eee CI5/5、業務46121769887 job140908680320、main0d46c15b統合済。LIFFセッション検索2→1、開発者表示照会2→1。本人/期限/失効/CSRF/書込fence不変。Worker46122584806（確認時実行中）/Pages46122584263成功。実機・時間計測未確認。[証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7236141329)。
- #717 参加連絡から閲覧専用一覧：Worker46118590873/Pages46118590423成功。閉じるで元の下書き保持、未フォローでも認証済有効会員。実機未確認。[確認項目](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7235560418)。
- #716 日程追加/未確定修正は常に未確定。25日JST 0時月次イベントのみ自動確定、後発追加/修正を除外、他日・旧15分・即時確定なし。既存手動確定・日次未定/正午通知維持。Worker46117502040/Pages46117501617成功、実機・次回定時実行未確認。[確定仕様](D1_APPROVED_SCHEDULE_25TH_AUTO_AND_LINE_INQUIRY_POLICY.md)。
- 別LINEテスター総合テスト：既存161項目チェックリスト・対象者の通常申請/承認/権限付与と架空専用データ準備の計画は[記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7232312804)。テスター実施結果・専用データ準備完了は未確認。確定済み実機を機械的に再試験しない。
- N/R80：#709/#710全80画像配備・照合済（採用41、候補5、仮34）。#711 初回専用flag、#712配備成功。本人の停止状態で「N/Rカード80種へ更新」待ち、実DB更新完了未確認。所持/履歴/チケット保持、旧36ID/新44ID、結果不明非再送。確定画像はreceipt/hash保全overlayのみ。別チャット制作 #685/#700（#700直接統合禁止）を無条件統合しない。称号閾値変更未確定。

## 確定方針
- GitHub正本、業務機能完成優先、必要な回帰のみ。同じチャットで継続。[仕様優先](SPEC_PRIORITY_POLICY.md)／[承認境界](DEVELOPMENT_CONTINUITY_POLICY.md)。
- 独立検証環境の技術操作は[包括承認済](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7131464170)、[11/25最新](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7149504458)。仕様判断、実データ/実会員/実残高、旧環境、本番、旧47 API切替は個別承認。旧Sheets/Form非移行、47 GAS_ONLY、認証/権限/監査・結果不明再送禁止。
- 専用LINE「全力☆スマッシュ D1検証」Full LIFF https://liff.line.me/2012771887-50YzlwL5 。既存初期残高・日程・領収書を保護。
- 複数導線・類似機能の影響洗い出しと主要導線回帰。配備待ち時は[操作案内](DEPLOYMENT_AND_USER_ACTIONS.md#配備待ち時の確認ルール20261127)に従う。

## 完了済み（実機済みは再試験不要）
- 初期管理者、日程、QR/削除履歴、本人出欠、ビジター、参加者、対戦表、会計、領収書PNG/PDF、現金、権限通知、LINEリッチメニュー等の個別実機は[業務Issue #517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)参照。マイ☆スマッシュ演出A採用は[#663](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663)、#665固定。
- #707固定ヘッダー3/3、#699集金4/4、#698稼働状況5/5、#703警告5/5、#706配信グループ6/6、#718/#719移行ツール7/7画面確認済。個々の書込/定時実績・本番は別判定。
- #706配信先登録・配信ON・設定正常、#705個別フォロー独立flag/Cron有効化済。次回2026/12/25 12:00 JST（条件成立時）のグループ実配信/個別フォロー実受信は未確認。登録再実施・遡及/試験送信不要。

## 作業再開
- #708配備完了確認→必要な読取実機・通信時間測定。#717の一覧導線を含む未確認点のみ確認。総合テストの準備状況を照合し、実データ保護を満たす対象で進める。

## 未完了・次の作業
1. #708実機/性能、#717一覧導線、#716手動追加未確定と次回月次実行、#715活性白/非活性灰（配備済）、#713管理メニューLINE共有（単独側OK、送信到達未確認）、#711参加連絡警告、#714未登録者メニュー実機。未フォローの既存登録済/未登録/承認待ち確認は可能な範囲で、フォロー解除や不要な登録を求めない。
2. 別LINEテスター総合テスト、実通知受信、7日idle/30日絶対期限実機、性能比較、正式稼働準備。友だち追加あいさつ編集は[既存案内](DEPLOYMENT_AND_USER_ACTIONS.md)（変更確認なし、Webhook重複返信なし）。
3. N/R80本人更新・確定画像の採用/配備を別制作チャットと照合。#662/#624/#42/#96/#100/#102は保護して無条件統合しない。
4. 本番用環境・同一LINEプロバイダー・初期情報の新規登録・正式切替は対象と操作ごとの個別承認後のみ。

## 懸念（No-Go）・履歴・仕様
- [直前ACTIVE_TASK保存版](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/0d46c15b8a70a9478ad4f9142aa10fe843ed6198/docs/ACTIVE_TASK.md)、[11/27までの履歴](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/8f77d814d60038386192399e58a308f3cb104c3b/docs/ACTIVE_TASK.md)、[SESSION_HANDOFF.md](SESSION_HANDOFF.md)・過去第1〜124工程アーカイブを保持。過去の未配備等は当時の記録。
- [権限・LINEメニュー](roles-and-rich-menu-v161.md)、[マイ☆スマッシュ](MY_SMASH_SPEC.md)、[正式稼働前改修](D1_RELEASE_REFINEMENTS_20261125.md)、[機能完成計画](FEATURE_DELIVERY_PLAN.md)、[通知](D1_LINE_NOTIFICATION_SPEC.md)。未確認を成功扱いしない。旧環境・実データ・秘密値を保護。

- PR #721 追加Chromium回帰で直接起動版の生成順序に起因する未反映を検出。共通ルールの変換を独立画面の複製前へ移動し両導線の静的検査を追加。修正後CI待ち。
