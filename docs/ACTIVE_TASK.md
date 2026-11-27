# 現在の開発作業（既存標準アプリのD1移行）
更新：2026/11/27。基準アプリ main 0bcbd6b0（#678、Worker/LINE45947887753・Pages45947887418成功）。

## 最優先：現在の再開点（過去節の未配備記述より優先）
- #683 main da5e1644、回帰CI5/5、Pages45979681542成功、Worker45979682622結果未確認。複数LR・重み付き抽選/追加/停止/確率編集候補を feat/smash-managed-lr-weights に保存（既存receipt、schema変更なし）。任意画像・効果を含む共通管理カード、UR独立管理、公開・正式指定/停止統合は未完。CI・配備未確認。
- #682 main cc0c9920、Worker45970715654/Pages45970713588成功。最新指示：タイトル1行、初回ガチャ/チケット非表示、トグル最上段、指定説明、画像方式選択、効果追加、SRのみカナ署名、了承UI撤去、3枚交換（旧receipt保全）、管理者UR作成、固定カード画像編集、複数LR・確率、公開範囲/正式指定廃止、個別停止統合。先行ブランチ feat/gacha-settings-exchange-v6 にUIと交換/状態文言候補。管理者UR/固定カード任意画像/LR複数/公開/正式指定と停止統合は未実装。CI・配備未確認。
- #681 main 2e8e83ff、CI5/5、Worker45963485175/Pages45963484968成功確認済。追加ガチャUI指示：完了通知抑制、次回練習参加ボーナス、最新20件、初回設定、画像/サンプル排他・効果・プレビュー、排出トグル、管理背景、白青赤金虹・作成者カナ。現行の原子的profile receiptにeffect/明示掲載了承追加する候補（スキーマ変更なし）。既存了承はカナ公開に流用しない。CC BY素材クレジット保持。作業ブランチ feat/gacha-card-settings-20261127。初回CI3/5、旧ページング回帰と模擬DOM setAttribute不足を修正。配備・実機未確認。
- #680 main d20b554c、Worker45956704120/Pages45956703569成功。最新実機指示：NEW廃止、自由マイカード名称/画像、集金タイトル/領収書、権限通知配置・件数、大会順、履歴文字、参加者出欠/区分/カナ・備考、閲覧対戦表の灰色は共通仕様準拠と確認・維持。作業ブランチ fix/device-feedback-20261127 に候補保存。参加区分はmember/student選択と集金済/担当区分保護、旧区分省略互換を実装。NEW旧APIは本人認証後404、wallet項目廃止、既存mark行/スキーマ保全。#681先行CI4/5、offline-safetyの架空ブラウザ応答に新categoryを追加し再検証。配備・実機未確認。
- #679 main 8b731713、CI5/5、通常タイトルA・活動1列・先行表示改修を統合。Worker45956083596 / Pages45956082684の結果未確認。#680は現mainに追随、ガチャ濃紺・水色・金、パックタップ、チケット下、N/R・現行LR名称/既存画像編集、監査照合、画像選択ギャラリー、診断導線整理。新規生成画像24種（ImageGen f9b5f313-4f1a-4788-9792-2007f8aca3d3、192px WebP、計243642 bytes）をGitHubに保存し、S01〜S24既存IDで配信、SHA検証・版付き静的パス・旧SVG fallbackを実装。任意画像登録・サンプル管理は未完。最新差分CI/実機未確認。
- 最新承認：通常タイトルA（スポーツロゴ風）、他は提案通り（ガチャ濃紺・水色・金、パックタップ、チケット下、管理機能・生成画像）。#679に通常タイトル候補と既存装飾に合わせた厳密なテスト修正。#680はガチャ候補、管理機能は別途継続。CI/配備/実機未確認。
- 最新ユーザー指示：通常一覧カードは全端末1列、運用管理最大2列、閲覧参加者は参加→欠席→未定、参加番号を保持、カナ順と名前インデント。ホーム題名2行（全力☆スマッシュ/集金管理）、領収書表示→登録→金額。収支表広幅表形式、タイトル色/機能アイコン/メニュー色統一、大会実績カード、権限通知スクロール/トグル/3区分折りたたみ、横幅の共通化。先行実装PRのCI未確認。既存の番号付与と会計・権限・通知更新ロジックは保持。全画面の実機確認未実施。ガチャ・コート専用のグリッドは従来仕様を維持（カード1列指示の適用範囲は要確認）。
- #676 main f72394b2、CI5/5、Worker45941835091 remote140317826246・Pages45941834808成功、SMASH_LIVE_READY/SCHEDULE_READY、[実機5/5 OK](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7210361914)。#675他4項目と合わせ広幅/カード受入済。
- #677 Worker [45944472906](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45944472906)・Pages45944472349（Worker・Pages成功）。Sky専用画像：ChatGPT生成12種のWebPをGitHubに保存、13画面見出し/運用管理メニュー先行適用、V8の6画像候補合成と正確な領域/文言のオフライン検証。LINEへの新規作成・割当更新は未実施。画像ソース/CI/実機・配備を区別。
- 最新ユーザー指摘：専用アイコンの白背景・浮いて見える問題。#678を実LINE配備する前に透過アルファWebPへ交換、白台座CSSを廃止。人物カード共通化の検討記録 #517 comment7210425038 を再掲し、現行区分・出欠の意味を維持したまま閲覧名簿の区分を独立タグ化、ビジター申請独立ページの36dvh制限・単独幅制限を解除する候補。残りジャンル別詳細・ステータス色の変更は未確定。CI/配備/実機未確認。
- Skyリッチメニュー候補（内部V9）：既存V8同一配置/同一導線、24定義/alias・6画像のみ追加、旧63定義/48aliasを維持。専用検証1名のみ、default/bulk/旧削除/本番なし。既存の検証包括承認およびD案承認の範囲。初回main pushの安全ゲート・画像読戻し後のみ割当、結果不明時再送禁止。候補実装段階。
- **最新ユーザー承認：D案 Sky Premium Sport を正式採用。** [承認記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7208639334)。水色・立体アイコン・光沢・スポーツ装飾、通知位置/次操作消去・タブレット対応。通常3面、最後1時間自由練習（自動終了等は未承認）。先行共通CSS #674 CI5/5・Worker45932969082・Pages45932968821成功、[ユーザー実機7/7](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7209402091)。追加指示：広幅単純拡大による余白を抑える。現金・集金・参加者/日程/ビジター・マイ☆スマッシュの段組と確認済み一時通知の消去を追加実装候補、CI/配備未確認。生成専用アイコン・V8グラフィック・通知拡張・残りの画面別最適化は未完。旧業務・権限・ガチャA v18保持。
- **最新ユーザー指示（2026/11/27）：性能改善より全体デザイン統一を優先。** [詳細引継ぎ・検討案](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7207906143)。マイ☆スマッシュを含む全画面、LINEリッチメニューも対象。ITに疎い方でも直感的に操作できる、シンプルかつスタイリッシュなUI。V8構成・権限別導線・隠し起動を維持しグラフィック刷新（ChatGPT画像生成）。次チャットで現行画面棚卸し、2〜3テーマ、共通UIルール、代表画面・リッチメニュー視覚案、影響と適用順を具体提案。当時の未承認候補は上記最新承認により置換。業務仕様、安全条件、A案v18ガチャ保持。追加性能改修は保留。
- #672 main a7e42d6a、CI5/5、[Worker45909997893](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45909997893) remote140216001547 success、Pages45909996720 success。SMASH_LIVE_READY/SCHEDULE_READY確認、初期会計・会員保持。集金overview改修配備済、実機計測未実施。通知の読取診断 dates0,active1,developer1,target0,runs0,locked0,fixture absent,notificationCron false,sendEnabled false。本人個別フォローOFFが停止原因。通知の架空日程/Cron/送信有効化未実施、現状11/28通知は届かない。本人設定を無断変更せず、承認範囲と再準備を次に判断。旧run再実行禁止。
- #671 main 83e0aaea、CI5/5、Pages45908939106成功。Worker [45908940182](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45908940182) remote140212548879 は23:09:06Z NOTIFICATION_VALIDATION_PREREQUISITEで停止。ソース照合でupload/架空日程書込/Cron追加より前の事前条件。無条件再実行禁止。既存通知OFF/深夜Cronの実表面と衝突原因（12/1既存日程、現役開発者、本人フォロー設定、履歴、後続確定収支の各集計）を次の通常配備に読取診断として結合。ユーザーは11/28確認まで他の後続を優先する指示。準備未完了のため11/28受信を現時点で保証しない。
- 性能改修：集金ホームoverviewの毎回全会計行取得を選択練習の1行＋D1内確定順序判定へ置換。前日付の全未確定非opening、同日練習のrow_id順、同日立替/その他は後続扱いを維持。本人/権限/版/保存・UIは不変。既存SQLite回帰＋旧JS比較で確認し、通常配備後に実機通信計測。実速度未測定。
- #670 main 6a91c9d7、CI5/5、[Worker45907217157](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45907217157) remote140206903018 success、Pages45907215910 success。SMASH_LIVE_READY（実D1のjournal・抽選/交換receipt・所持枚数・初期カタログ整合、匿名拒否）。[ユーザー実機](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663#issuecomment-7205106694) 付与理由・一時停止/再開OK、#669と合わせガチャ9/9＋理由表示成功。再試験不要、最終停止状態の直接照合は未実施。一般公開・本番未承認。
- 通知後続：現行配備はgroup OFF、通知run空、深夜Cron1件のみを前提としており、実配信時に要変更。本人1名・指定日（25日除外）・専用検証チャネルだけの個別フォロー候補を先に実装。既存認証/配信CAS/利用枠/3日前の未回答選定を利用し、新規利用申請・グループ配信を許可しない、従来ビジター業務通知は維持。[明示承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7205187555)を受領。11/28正午JST、12/1架空日程（固定ID・会場）、既存開発者本人1名、最大1通のみ。既存深夜Cronを保持し正午10分内処理を追加。実際の送信は日付一致・本人marker・未回答・現役開発者・group OFF・利用枠の条件成立時のみ。一般公開・グループ・新規利用申請送信なし。架空日程追加以外の既存行はsnapshotで保護。配備・実Cron/実配信は未確認。別LINEテスター保留。
- #669 main d48f8fb7、PR CI3/3、Worker [45903958551](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45903958551) remote140196339965 success、Pages45903958017 success、SMASH_VALIDATION_READY（初期未開始/停止・開発者限定・全既存データ保全）。[ユーザー実機8/9 OK](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663#issuecomment-7204920435)：開始、カード、抽選、NEW、付与、重複交換成功、一時停止/再開のみ未確認。実際の開始済・抽選済データ保全。当時の残りは#670で実機・実D1照合成功。本番/一般公開/完全廃止不可、47 GAS_ONLY維持。
- #668 V8：ユーザー実機6/6 OK（[最新結果](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663#issuecomment-7204179192)）。PR CI5/5、Pages45882816865、Worker/LINE45882817946 remote140126443159 success、V8_READY（24定義/24alias、1名割当、旧保持、defaultなし）。2×6配置・Full参加者一覧・その他管理機能・隠し起動・権限別・予備キーワード確認済み。A案v18も確認済み。再試験不要。当時は開発者限定・mutation無効・program inactive。現状は上記#669優先。
- #657 main c7149117 統合・CI5/5成功。Worker [45902940453](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45902940453) remote140193099093 success、Pages45902940070 success、preview READY・初期会計/会員不変。交換receiptのカード別数量保存・集計照合、画像読取SHA、NEW・抽選・取消journal・欠落付与の架空回帰成功。検証限定write flag準備済み。
- [2026/11/27 ユーザー明示承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663#issuecomment-7204538893)：専用検証環境のガチャ書込有効化、チケット開始、架空実操作検証のみ承認。本番・一般公開なし。既存1名開発者限定、公開変更・完全廃止禁止。承認定数を設定、初回専用main pushに限定してflag2件追加。既存schema/空個人行/初期37種/現役開発者1名・業務snapshot一致・匿名拒否を照合。配備時はprogram inactive/draw paused、本人認証後の正規画面で開始・架空カード/初回5枚・正式管理者指定・再開・抽選/NEW・直接付与・交換（重複条件成立時）・一時停止を確認。開始epoch不可逆、検証記録保持、実会員/会計/旧環境不変更、SQL直書き・セッション偽造禁止。実機前に該当runの全体/remote成功・SMASH_VALIDATION_READY確認。
- [最新ユーザー実機結果とV8確定](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663#issuecomment-7201418782)：V7 1〜6/8 OK、7未確認。メンバー・当番担当・管理者で5回非起動（開発者限定公開と整合）、A案v18 OK。V8 2×6配置、参加者一覧Full、当番/管理者その他管理機能、旧機能保持。候補実装・CI・配備・実機を別判定。
- #666 V7権限タブ・隠し起動：main 8f77d814、PR CI5/5・Pages45879293795成功、Worker/LINE [45879295357](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45879295357) 全体成功、remote job140114545812成功、V7_READY（24定義/24alias、1名割当、旧保持、defaultなし）・会員/初期会計保全確認。配備後の[実機チェックリスト](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663#issuecomment-7201016692)。配備成功確認済み、専用LINE実機1〜6/8 OK、7未確認（上記最新結果）。
- V7一般1/当番2/管理者3タブ、24定義/alias・6画像、メンバー5回タップ（公開対象のみ）、既存Tall・キーワード・権限・旧V1〜V6保持。個別業務画面の既存ダイアログは閉じると運用管理ホーム。開発者専用操作ログは保護。高速連打/厳密時間リセットは未保証。
- #665 main c05b6308、Pages45875912269/Worker45875913073成功。承認済A案v18ガチャを通常固定、旧Bは開発者比較のみ。LIFF実機A案v18 OK。抽選/所持/公開/稼働変更なし。
- 最新ユーザー指示：配備待ちで応答を区切る場合も、配備確認先・開始条件・実機チェックリスト・報告方法を必ず同時提示し、成功後は追加応答なしで確認できるようにする。[恒久ルール](DEVELOPMENT_CONTINUITY_POLICY.md#20261127-最新ユーザー指示配備待ちで区切る場合の実機チェックリスト)、[手順](DEPLOYMENT_AND_USER_ACTIONS.md#配備待ち時の確認ルール20261127)。

## 確定方針
- GitHub正本、機能完成優先、必要な回帰のみ、同じチャットで継続。仕様優先順位は [SPEC_PRIORITY_POLICY.md](SPEC_PRIORITY_POLICY.md)。承認境界は [DEVELOPMENT_CONTINUITY_POLICY.md](DEVELOPMENT_CONTINUITY_POLICY.md)。
- 独立検証環境の技術操作は[包括承認済](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7131464170)、[11/25最新](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7149504458)。仕様判断、実データ/実会員/実残高、旧環境、本番、旧47 API切替は個別承認。旧Sheets/Form非移行・47 GAS_ONLY維持、認証/権限/監査・結果不明の再送禁止を保持。
- 専用LINE「全力☆スマッシュ D1検証」、専用Full LIFF https://liff.line.me/2012771887-50YzlwL5 。別LINEテスター保留。初期架空残高1000円、既存11/28日程、12/31架空日程・既存領収書を保護。

## 完了済み（実機済みは再試験不要）
- 初期管理者・日程登録/確定/自動受付/削除、QR/削除履歴、本人出欠、ビジター申請・管理、参加者一覧、対戦表作成/進行/削除復旧、会計追加/修正/確定解除/残金再計算、領収書PNG/PDF表示・保存・差替、現金画面・権限通知設定の個別確認等。詳細は[業務Issue #517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)の各実機報告と[旧ACTIVE_TASK全文](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/8f77d814d60038386192399e58a308f3cb104c3b/docs/ACTIVE_TASK.md)（履歴、未確認の区別を保持）。
- #625〜#628：専用LINE権限別割当、Tall参加者一覧、Full各画面、実機済。#634〜#636：権限/通知設定直接起動修正・実機6/6。LINE利用状況・通知履歴・開発者権限/パスフレーズ・初回本人認証の既存実機結果保持。通知の実送信/Cron/グループ承認は未完了。
- #645〜#654：マイ☆スマッシュの独立ガチャ、37種カード、画像/NEW、開発者在庫確認、タイトル/称号、プレビュー等。実機済項目は[#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)参照。#651以降のA採用に至る演出経緯は[#663](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663)。最新#665でA固定。#660までのD1プレビューは開発者のみ・mutation無効・program inactive。実データ投入/実チケット付与なし。

## 作業再開
- 全体デザイン統一の具体案・ユーザー判断から再開する。通知設定の不一致解消、11/28以降の会計実機は独立保留。追加性能改善・計測はデザイン優先。

## 未完了・次の作業
1. ガチャ主要業務完了（検証環境限定）。LINE個別フォローは限定承認済み・実配備事前条件で停止。グループ/新規利用申請実送信未承認。配備ゲートの原因を照合して進める。一般公開・正式稼働は別承認。#662 B比較Draftは承認済A採用のため統合不要、#624先行Draftも無条件統合しない。旧保護PR #42/#96/#100/#102・Issues #219/#227/#419/#514/#517保持。
2. 11/28以降の適格開催日で集金ON/OFF・金額復帰・現金確認。開催日前制限・既存日程保護、帳簿確定/削除/追加投入不要。別LINEテスター保留（開発中Tester付与なし、公開は別承認）、長期認証7日idle/30日絶対期限の実時間境界、除外者/停止コートの原因別エラー実機のみ保留。通常Cron受付自動監査は既存成功、実送信/Cron/グループ連携の承認と実機は別判定。
3. 全体UI統一を最優先（上記最新指示）。その後、速度の定量計測・総合回帰、業務完成・正式稼働準備、本番個別承認。旧アプリからの業務データ移行禁止。

## 懸念（No-Go・保護条件）
- 実環境成功と実機成功を混同しない。データ、権限、会計、旧環境、秘密値保護。既存の実行ID/承認/履歴を尊重する。過去の「未適用」「未配備」は当時の記録であり、最新GitHubを優先。
- 仕様：[権限・LINEメニュー](roles-and-rich-menu-v161.md)、[マイ☆スマッシュ](MY_SMASH_SPEC.md)、[正式稼働前改修](D1_RELEASE_REFINEMENTS_20261125.md)、[機能完成計画](FEATURE_DELIVERY_PLAN.md)。重要履歴：[SESSION_HANDOFF.md](SESSION_HANDOFF.md)、[11/27までのACTIVE_TASK全文・固定コミット](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/8f77d814d60038386192399e58a308f3cb104c3b/docs/ACTIVE_TASK.md)。過去第1〜124工程のアーカイブも維持。

- 作業候補追加：参加区分はmember/student（既存担当区分・集金済みロック）、本人の任意担当指定は要仕様判断。NEW HTTP経路本人認証後404・wallet項目停止、物理削除なし。CI未確認。
