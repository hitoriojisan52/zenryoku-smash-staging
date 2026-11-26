# 現在の開発作業（既存標準アプリのD1移行）
更新：2026/11/26。基準 main 59a9fa52（#660配備成功）。

## 最優先：現在の再開点（過去節の未配備記述より優先）
- 2026/11/27 #666 main 8f77d814、PR CI5/5・Pages45879293795成功、Worker/LINE V7配備45879295357 実行中（offline-safety成功、remote job140114545812実行中）。配備成功後の実機チェックリストはIssue #663の最新コメント。最新ユーザー指示：配備待ちで応答を区切る場合も配備確認先と成功後の実機チェックリストを必ず同時報告し、追加応答なしで確認できるようにする。[恒久ルール](DEVELOPMENT_CONTINUITY_POLICY.md#20261127-最新ユーザー指示配備待ちで区切る場合の実機チェックリスト)。
- 2026/11/27 #663：#665 main c05b6308 Pages45875912269/Worker45875913073成功、LIFF実機未確認。ユーザー承認V7権限タブ1/2/3、メンバー5回隠し起動。候補24定義/alias・6画像・既存個別経路とnativeダイアログを接続、公開範囲・権限・旧V6/キーワード保持。CI・LINE実配備・実機未確認。旧47 GAS_ONLY/本番/実データ/ガチャmutation不変。
- 2026/11/27 #663/#664：A案v18ユーザー承認、main e64e9664 統合済・PR CI6/6、Pages45875224963成功、Worker45875226008初回照会時実行中。実アプリ結合候補：通常A固定（旧B保存設定を無視）、旧Bは開発者の明示比較のみ、決めろッ！！/TAP、待機姿勢、素材クレジット、回帰更新。承認済描画本体・抽選/認証/チケット/DB・旧47 GAS_ONLY・旧Sheets非移行・mutation無効/program inactive・本番不変。CI・検証配備・LIFF実機は未確認。別Draft #662/#657/#624は変更しない。詳細はIssue #663。
- #660 main59a9fa52、Pages45832196775/Worker45832198152成功、SMASH_STORE_PREVIEW_READY（開発者のみ、mutation無効、program inactive）・初期会計/会員不変。最新ユーザー指示：B連続アニメ、SR以上はTAP前の微細な前兆。共通1＋5の30fps/360×540/400226bytesを3D関節/軌跡/カメラで事前生成、生成ソース保存、両モードCSS前兆（N/Rなし、SR+段階光、動き軽減で無効）、抽選/DB/flags/実データ/本番不変。実機で滑らかさ/画質/同期/前兆を確認する。#657別Draft未変更。
- #659 main5972e144、Pages45826841649/Worker45826841292成功（mutation無効・program inactive、初期会計/会員不変）。最新承認：利用者の通常B/軽量A選択、無機質マネキン・提供背面ロゴ、全レア共通フォーム→TAP後分岐、全5レアB映像・着弾カード同期。共通＋5動画計457146bytes、端末選択記憶・Aで動画未取得、全レア一律の準備判定。試作CGカット＋カメラ移動（連続人体アニメ未実現）。CI・実配備・実機別判定。#657は別Draft、実データ・本番・稼働変更なし。
- #658 main9b9cef15 CI5/5、Pages45823558319/Worker45823559401成功。ユーザー実機『少し良くなったがイメージから遠い』、B試作承認（マネキン・着弾とカード同期・戻せる）。UR/LR無音事前生成MP4（320×480/24fps、181900+232887bytes、連続人体モーションではなくCGカット＋カメラ移動）、共通/N/R/SR A、開発者A/B比較、事前準備・失敗時A・版付きキャッシュ。CI/Worker配備/実機別判定。#657独立Draft未統合、mutation/実データ/本番非変更。
- ユーザー承認：全レアの端末内リアルタイム3DCG、動画/CDNなし、抽選後演出通信0、スマホ負荷調整。#656 main8798de8d CI5/5・Pages45820054984/Worker45820051825成功（#517 comment7192234908）。今回候補はWebGL2手続き型メッシュ・立体深度/ライティング、シャトル追従カメラ、レア別スロー/粒子/着弾、事前GPU準備・Canvas2D fallback。CI/実配備/実機・画質・通信量/速度は別判定。#657独立Draftの実稼働整合性を無断統合せず、mutation無効・program inactive、旧47 GAS_ONLY/旧Sheets非移行/本番非変更。
- #653/#654 [実機8/8合格・3DCG風変更](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7191954450)、#655 main37cd9721統合、Pages45819114405成功、Worker45819115968確認待ち。新候補：外部依存なしCanvas2Dへの3D座標投影・関節マネキン/コート/相手ロブ/打つ直前タップ/5種別軌道と跳躍、専用skip、無音、抽選結果不変。CI/配備後実機。実稼働前に安全ゲート・D1結合、旧47 GAS_ONLY、実データ・本番変更なし。
- #651 main ddfd0337 CI5/5、空画像/NEW2表＋読取flag通常配備中。過去会話検索により称号30名称/条件（v4/v5前後）復元。実績訂正後の永久保持は未指定のため現在実績から都度表示の候補、交流ペア人数・ガチャ累積抽選/LR、N/R36のみ。タイトルAPI/通算の独立lazy画面・既存対戦page再利用、集計途中は未確定表示。ガチャ確定結果のレア度演出/スキップ/LRロゴ/音初期OFF/動き軽減と、開発者限定・無送信の演出確認を追加。CI待ち。
- #648実機6/6 [合格](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7190984253)、#649/#650 main e69ac9ae、Pages45811452039・Worker45811453442 success。次：承認済独立検証の空画像/NEW schema2表と読取flagを厳密追加、変更flagなし・program inactive、既存業務snapshot不変確認。実画像・実チケット・本番未操作。称号30完全表未確認、演出/開発者カード修正/実稼働残。
- #647 main 1cee1d46 CI5/5、Pages45808067829・Worker45808069125 success。[画像実機5/5・お気に入り撤回](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7190589975)。#648 はNEWのみへ縮小（お気に入りDB/API/UIを未配備候補から除去）、所有者限定・版付き・再取得で再点灯なし、チケット/所持数非変更。別flag/schema未有効。開発者限定所持状況（会員別・カード別・チケット履歴、絞込・50件ずつ、理由付き手動付与、退会匿名化）読み取りUI/API候補追加。既存store schemaで通常配備可。次：CI・配備、対象実機、称号、画像/NEWの実保存・実稼働ゲート。
- #646 main 7d745ab7、CI5/5、Pages45806196290・Worker45806198919 success、[実機5/5 OK](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7190276924)。#647 画像候補：サーバー/SQLite・client mock再CI5/5成功、端末内プレビュー（開発者・変更無効時限定）と将来の別image flagで本人/所持画像表示・原子保存を結合。画像保存/読取実環境flagとDDLは未適用、通常更新は端末内のみ。実画像/チケット変更禁止。次：CI、通常配備、架空画像で実ブラウザ確認。お気に入り/NEW・称号・開発者監査・実稼働残。
- #645 main 922239fc、Worker45803881330・Pages45803881147成功。開発者限定read preview、静的37種、実チケット・個人カード・変更API無効。[実機11/11・カード候補承認・独立ガチャ画面指示](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7190030030)。#638実機8/8済み。ガチャ独立ページへの変更を実装、メニュー→専用画面→ホーム→LINE、別store flag・認証・公開範囲・操作無効を保持。次はCI/通常Worker反映、変更導線のみ実機。カード名称/デザイン承認済、後続差替え可。画像候補 branch feat/my-smash-card-image-20261126 @8366aa6d 未結合・未検証（今回のmainと照合して継続）。称号・お気に入り/NEW・所持監査・実稼働ゲート残。旧47 GAS_ONLY、旧Sheets非移行、既存会計/権限/LINE/本番保護。
- #636 main 2c11bb59、Worker45762060933/Pages45762059563成功。#635の5項目＋参加連絡直接起動実機6/6問題なし（[確認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7184063141)）。残件は11/28以降集金/現金、別LINEテスター、長期実時間境界、実配信/Cron/グループ承認、全体デザイン統一・性能・総合・本番。
- #635 main 5467528c：PR CI5/5、Worker45759497351 job139705999728・Pages45759496739成功。ACCESS_READY/NOTIFICATION_SETTINGS_READY/LINE_QUOTA_READY/10経路transport/既存会員・初期残高保全確認。実機再確認待ち。[証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7183524089)。多数配信の履歴が全件初回時刻になる不具合を修正候補化（個別処理時刻・旧記録互換・回帰）。実送信・新Cron・グループ登録なし。Cloudflare FreeのCron CPU 10ms実測は未確認。
- #634 main f8e05cac：Worker45747533131 job139667246144・Pages45747531765成功。ユーザー実機報告：LINE通知履歴の横幅・更新ボタン配置要調整、権限・通知設定直接起動は処理エラー。原因はaccess.htmlが生成live.jsのD1判定とtransportの経路許可から漏れていたこと。両方修正、タイトルの旧名称上書きも修正。通知履歴は既存全ビジターと同じ幅・同一行右更新。CI・反映・対象実機再確認を継続。他の確認項目は未報告として扱う。送信/Cron/本番変更なし。
- #633 main b78b8eabc：CI5/5、Worker [45744659704](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45744659704) job139657773329・Pages45744659080成功。NOTIFICATION_SETTINGS_READY、LINE_QUOTA_READY、既存Cron・業務保持。権限・通知設定、履歴、誘導等は実機未確認。実送信・新Cron未有効化。多数配信候補：既存D1日別行を用いた正午10分内35件ずつのCAS継続・再判定、未送信のみ。架空回帰待ち。
- #631 main 9db03b23、CI5/5・Pages成功。Worker run45740897758 / job139645493215 は DDL成功・既存業務不変後に SCHEDULE_SURFACE_INVALID。原因は assertBindings が notificationFromSurface に cron を渡さず既存の多段権限フラグ照合が失敗したこと。PR #632 main 97d60443 で修正し、通常更新（DDL再実行なし）[run45743632912](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45743632912) 成功（NOTIFICATION_SETTINGS_READY、配信ソース・未認証拒否・既存Cron不変）。送信停止・正午Cron未追加を維持。ユーザー追加承認：利用申請自動誘導、個別宛名、共通管理者通知2種、権限・通知設定への改名、申請通知の画面導線・履歴。確定仕様参照。
- [ユーザー追加確認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7179335631)：立替精算費目・長期認証・パスフレーズロック問題なし。長期7/30日実時間境界は未経過。別LINEテスターはTester未付与、開発中認証不可。公開は不可逆のため別承認待ち。今回のユーザー指示で開発者専用LINE利用状況（読み取りのみ）を追加、CI/配備/実機判定後に全体デザイン統一検討へ。
- [#628](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/628) head d0d4b4aa CI5/5、main 2e787992、[Worker45728877014](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45728877014) job139605699228・[Pages45728875406](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45728875406) 成功（09:30 JST）。Tall専用LIFF1件、既存Full保持、匿名データ拒否、V5新3定義/画像3/有効会員1割当/旧保持/defaultなし、既存保護確認。[ユーザー実機7/7 OK](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7179152682)：Tall、初回/再起動速度、横幅/更新、日程/4タブ、トークに戻る、他Full、全ビジター配置。再試験不要、速度の定量秒数のみ未測定。
- [#625](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/625) head e8233355 CI5/5、main 188e5385、[Worker 45692000880](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45692000880) job139479839450・[Pages 45691999354](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45691999354) success。実ログでV4新3定義/画像3・有効会員1割当、旧定義保持・default変更なし、9経路実配信、既存認証/会計/領収書保護確認。DDL・業務データ変更・旧47 GAS_ONLY切替・本番なし。
- 専用LINE「全力☆スマッシュ D1検証」で#625実機10/10成功（[報告](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7178625225)）。旧確認項目：[確認項目・実配備証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7173319420)。当番/開発者メニュー、ビジター4状態と承認済削除非活性、管理参加者3状態・LINE閲覧4タブ、収支表示/領収書、月コピー、操作ログ、過去未確定集金選択、既存パス機能。再試験不要。実データ追加・確定・削除・秘密値報告不要。#623マスター機能は7/7実機済み、再登録不要。
- #624は先行Draft（mainとdiverged、別実装差分あり）。#625が最新承認・配備済みのため無条件に統合しない。旧保護PR #42/#96/#100/#102・Issues #219/#227/#419/#514/#517を保持。
- 残件：適格開催日（11/28以降）で集金ON/OFF・金額復帰・現金（開催日前は正常に非活性。日程改変/保護解除不要）、別LINEテスターは保留、長期認証7/30日実時間境界、LINE利用状況実機・共通デザイン検討・性能計測、正式稼働は別承認。

過去経緯：過去詳細は[以前のACTIVE_TASK](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/a726e808e1fbc1779265602b37f5ff188982ac5c/docs/ACTIVE_TASK.md)、Issue #517、SESSION_HANDOFF.md参照。

## 確定方針
- GitHubを開発の正本とし、ユーザー判断・実機確認以外は原則自動化。
- [21:26独立検証環境構築包括承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7131464170)、[23:04専用GAS本人認可成功](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7133805901)。既存業務/UI・安全基準・旧47 GAS_ONLY維持、旧Sheets/Form移行なし、実データ/既存運用環境/本番/仕様変更は個別承認。
- 専用LIFF https://liff.line.me/2012771887-50YzlwL5 。別LINEテスター保留。既存11/28日程・初期架空残高1000円保持。

## 完了済み
- 初期管理者/日程登録・確定・自動受付・削除（#542/#544/#546/#547/#549/#550）本人実機成功。QR/削除履歴 #558/#559 6/6実機成功。会員/出欠/ビジター/集金・現金/収支・立替/対戦表 #551〜555 配備済み、未確認項目あり。
- 領収書 #560 main a726e808、実Actions 45410926937 全4job成功。署名GAS、D1六trigger、Worker/画面接続。23:48 [実機7/8](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7134995989)：架空100円立替、PNG表示、PDF差替・金額保持成功、PDF表示のみ空白。全領収書処理が体感遅い。試験行/ファイル保全、再登録不要。

- #564 main 528c4b7b、Worker/GAS/Pages成功、実PNG/PDFのSHA照合・2ファイル保全、pending=0。PDF表示修正版ユーザー実機3/3成功、速度多少改善。[実機報告](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7135584494)。サーバー取得各1回 PNG 2604ms/PDF 4197ms。
 
- #565 main 08159c24、Worker 45422926607 成功、ユーザー集金管理ホーム領収書実機問題なし。通常領収書業務実機済み。[ユーザー指示](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7135837637)：性能/レイアウト追加改善は全機能実装後にまとめる。業務不足/重大安全不具合は優先。
 
## 作業再開
- 管理者専用の領収書保存結果不明のREAD ONLY一覧/個別照合を既存管理者メニューに接続。D1 pending claimのHMAC・版、外部marker/bytes SHA/ACL、最新権限と行状態再照合。ファイルが見つからない場合も未保存と断定しない。自動再送/添付/削除/復元なし、Drive ID/URL/bytes非公開。実環境で意図的に不明結果を発生させない。PR #566 CI5/5、Worker 45424684327/Pages 45424682204 成功。実環境の既存領収書 custody live=2/files=5/pending=0、未認証拒否・日程保全。ユーザー実機3/3成功（空一覧・更新・閉じる）。
- 検証用メニューの利用申請ボタンがD1起動後無効のままになっていたため、既存確定仕様（単独画面、検証メニューからの導線可）に従いnative限定で復帰、絶対パスへの遷移・認証/権限を維持。#567 実配備成功、実機遷移失敗。[報告](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7136199842)。真因は旧boot内でだけsetupRegistration_を呼びnative bootが未接続。native bootから実関数を実行する回帰を追加。会員本人・他の会員の申請/役割変更は行わない。
- 試合削除の管理者専用READ ONLY履歴を追加：D1 archive chunks/SHA・全revision/操作監査/閲覧リンク参照照合、現役対戦表存在時の上書き不可・日程削除時の不可を表示。復元書込・リンク再有効化なし。#568 CI5/5、Worker/Pages成功、[ユーザー実機6/6成功](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7136526812)。
- 管理者明示復旧：最新削除のみ、現役不在・日程/参加者一致、SHA/HMAC/監査・操作世代照合、全履歴再挿入と新規版・復旧監査を単一D1 batch。削除アーカイブ/旧リンク/会計/出欠不変。復旧確認画面、結果不明の操作ID照合、再作成時の版番号再利用防止。PR #569 CI5/5、Worker 45430005045、Pages 45430001986 成功。12/31架空日程で本人実機の対戦表削除・復旧成功（下記）。
- #570–573：初回実投入はD1安全確認SQLのSIZE_LIMIT（34,415 bytes）。read-onlyで未投入確認→同値のCTE集約（30,705 bytes、CI3/3）→#573 main bc82af47、[実Actions 45439224443](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45439224443)・Pages 45439222898成功。専用D1に12/31【架空検証】対戦表・集金テスト日程1件と架空ビジター申請4件を投入済み（単一batch ACK、事後HMAC・全保護照合）。既存日程/開始残高1000円/領収書live=2 files=5 pending=0保持、LINE偽装なし。通常Cronによる受付確定は未確認。[ユーザー実機7/7成功](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7138514568)：日程、ビジター4件承認、参加者一覧、対戦表作成・進行・削除・復旧。項目4は開催日前の非活性正常、集金ON/OFFと金額復帰のみ適格日程で別途確認。残高確定・日程削除・追加投入不要。[実行証跡・チェックポイント](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7138009905)。
- LINE B/C: 専用Workerの署名済みWebhook（既存LINE B formatter再利用、Cは登録済み会員・1対1のみ、確定済み未開催日程・参加者のみ、氏名/区分略称/1行備考）。Messaging APIとLINE Loginは別資格情報、同一provider確認必須。固定bot destination、raw HMAC、結果不明の再送なし、業務書込なし。#574 CI5/5、Worker 45444838914・Pages 45444835519成功、閉鎖ゲート確認済み。旧公式アカウント・リッチメニュー・Webhookは変更しない。Cの旧詳細はv7と最新共通区分/カナ順を踏襲、未登録者/グループへ個人情報を出さない。短時間有効トークンを署名済みコマンドで自動発行する。専用botの名前を「全力☆スマッシュ D1検証」に固定、同一providerで新規公式アカウントを作成しMessaging APIを有効化。GitHub Environment app-native-business-stage に variable ZS_APP_STAGE_MESSAGING_CHANNEL_ID、secret ZS_APP_STAGE_MESSAGING_SECRET のみ追加（秘密値チャット禁止）。既存Webhook URLは未設定のまま。ユーザー完了報告後、承認済み専用チャネルに限り初回main push activationでbot名/ID/未設定または同一URLを照合し、専用Worker binding追加・署名空イベント疎通→URL設定→読取照合を行う。Webhook利用ONと実機B/Cは後続確認。既存botは変更禁止。
- 団体専用メール/LINEビジネスID作成・既存providerと検証LINE Login Admin追加済み。今後本番は団体主体で環境を構築し、個人依存を解消する方針をユーザー相談として記録（実構築/切替は別承認）。ユーザー報告：専用公式アカウント作成・同一provider Messaging API・GitHubのvariable/secret追加完了。次は承認済み専用チャネルactivation、署名疎通・正確なURL登録。Webhook利用ONは公式コンソールの設定、実機B/Cは未実施。
- #575 CI3/3成功、main 47fb2456。実run [45459689486](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45459689486) offline成功、remote job138678670132 failure: MESSAGING_CONFIG。環境変数 ZS_APP_STAGE_MESSAGING_CHANNEL_ID が空、Secretは存在確認のみ（正当性未確認）。readConfigで停止し、Cloudflare/LINE操作・D1書込なし。ユーザーに同一Environment内のVariable名称・値・保存状態だけ確認依頼、Secret再登録不要。Pages 45459688193 は成功。修正後は初回限定activationを再準備（前回書込なし確定）。[実行結果](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7140683685)。
- ユーザーが前回不足のMessaging Channel ID variableを修正済みと報告。#576で設定エラー診断を欠落・形式・禁止チャネル別に分離（秘密値非表示）。前回はreadConfig停止で外部書込なしのためCI成功後に専用初回activationを実施可能。署名疎通・Webhook URL・有効化状態は実run結果で確認する。
- [#576実環境結果](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7140912212)：専用LINE署名疎通・Webhook URL登録成功、[Actions 45461036669](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45461036669) 2実行job成功・2意図的skip、旧環境/D1業務データ不変。 [ユーザー実機4/4](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7141055101)：Webhook ON・友だち追加・日程確認・参加者一覧成功、別途標準応答あり。専用OAの応答メッセージOFFのみユーザー確認、Webhook ON保持。
- 役割別リッチメニューは確定仕様 roles-and-rich-menu-v161.md（未承認1/一般4/当番・管理5）。先行する専用LIFF導線改修：認証完了後の固定entryを選択、本人出欠は既存画面の認証済みboot後に起動。任意URL・role指定不可、旧アプリ変更なし。実メニュー作成/割当/更新は個別承認後、既存公式アカウント変更禁止。PR/CI/反映結果は確認後に判定する。
- [ユーザー承認・確認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7141279348)：応答メッセージOFF、不要応答解消成功。専用検証botのリッチメニュー作成・割当・自動切替実環境検証を承認。正式稼働前にあいさつメッセージの文面修正を行う（本番承認別）。#577 Worker 45463004078・Pages 45463002675 成功。
- 専用LINEリッチメニュー：3種固定メニューとPNG（日本語フォント使用）、新規友だち/直接メッセージ・会員申請状態/承認・役割変更・退会の成功後に最新D1権限を読みユーザー単位割当。既存不明メニューは上書きせず、デフォルトメニューは非友だちにも表示されるため設定しない。初回は専用bot/LIFF/active webhook/本人管理者1件・既存メニューなしを照合、画像SHAと割当を読取確認。書込結果不明の自動再送なし。D1変更なし、メニュー同期は業務結果と独立・失敗時の次回本人操作で再照合。退会後ID保持/永続outboxは追加せず、外部失敗後の無操作時の自動再収束は未保証（APIは即時拒否）。実run・実機は確認後に判定。
- [#578実環境成功](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7141913893)：LINE3種・画像3・管理者割当1、Worker 45464968010/Pages 45464965157成功。[ユーザー実機6/6](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7142116805)：全5ボタンと表示成功。最新明示変更はLINE本人参加連絡を管理画面経由でなく独立画面にし、閉じるでトークへ戻ること。
- 独立本人出欠画面：固定LIFF entry=attendanceをattendance.htmlに変更、LIFF本人セッション/有効会員・既存attendance mine/submit/lookup・操作ID/版/ロックを再利用。管理画面boot/収支取得なし。管理画面内の既存本人出欠ダイアログは維持。閉じるはLIFF closeWindow、外部ブラウザの閉鎖不能時は安全な閉画面（管理画面へ遷移しない）。メニュー再登録/LIFF追加/D1変更なし。[#579 実環境成功](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7147489224)・[本人実機5/5成功](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7147723061)。リリース前の細かな修正要望はユーザーから後続提示予定、正式移行前に反映・確認する。
- [収支追加実機エラー・共通エラー仕様](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7147900440)：その他収支100円追加時の汎用エラー。過去エラーコード未取得のため原因未確定。D1専用共通エラー赤枠・原因別タイトルと固定問い合わせコード、収支入力/日付/金額/版/確定順/残高保護の固定診断詳細、結果不明の再送禁止を維持。生成UI→実transport→HTTP→SQLite同日その他収支追加・修正・削除・空欄支出0円回帰を追加。既存GAS/Pages用ソース・データ・本番は変更しない。次に実配備・実機で再確認。
- [最新共通UI確定](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7148268441)：#581実配備成功、ユーザー実機エラーは未来日拒否と判明（選択日・時計差は未確認）。8型ポップアップ・外枠/ボタン色・コード非表示・本文のみ通常/赤インラインを確定。共通仕様 ui-system-message-policy-v1693.md を更新、D1生成画面に明示型と色を適用。業務制限/データ不変。反映後の実機再確認待ち。
- [ボタン先頭記号・エラー消去仕様](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7148456243)：#582実配備成功。入口固定アイコン・更新🔄・画面閉じる✕・新規追加＋、実行/行操作/確認ポップアップ文字のみ。上部赤本文はエラー閉じた次のユーザー実操作で消去し、業務保護は維持。共通UI仕様とD1生成画面・実操作イベント回帰を更新。実機確認は反映後。
- [全体収支実機5/6・変更ボタン不具合](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7148681766)：追加・再表示・確定・解除・削除残金復帰成功。修正時に非表示立替額0円（min=1）がHTML送信を阻止する原因候補。D1生成画面で非対象欄をdisabled、実Chromiumのフォーム送信回帰を追加（前回はreportValidity固定）。既存API・権限・確定順・残高・領収書保護不変。実機再確認は修正のみ＋架空行準備/片付け。#583 Worker/Pages成功。
- [変更ボタン再報告・金額初期値](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7148798403)：#584 Worker/Pages成功後も本人は変更不可、今回の原因・端末受領版未確定。非対象欄の値も空にし、明示入力検証（不正時共通エラー、書込なし）と生成live.js内容ハッシュURL・実配信バイト照合を追加。新規集金額/支出/立替精算額は空欄・placeholder=0、修正は保存値。既存安全条件維持。Chromium実クリック・不正表示・HTTP回帰後、実機修正確認。
- #585 Worker 45520547087/Pages 45520545489成功。ユーザー最新仕様：フォーム入力不備は以前の入力欄付近の表示（ポップアップ不要）。収支編集の明示reportValidity・非対象欄保護・空欄placeholderを維持し、共通エラー呼出を除去。Chromiumで必須費目・0円・立替minの入力欄フォーカス/理由/ポップアップなし/書込なし・訂正後送信を確認。利用申請・ビジター・日程・参加者・管理内本人出欠の独自ローカル入力チェックも対象欄付近へ。変更ボタン実機は未確認。
- [収支変更実機成功・ビジター独立画面](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7149329927)：#586 Worker成功。ビジター独立entry=visitor、既存フォーム/所有者カード/APIを共用、承認審査は運用管理だけ。メンバー以上・閉じるLINEトーク。現メニューは維持し実LINEメニュー差替え個別承認後。実機未確認。
- [メニューv2配置・承認境界](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7149504458)：#587独立画面の実配備成功。一般3列2段、当番/管理3列3段、上段左2マス参加連絡・右ビジター、2段目参加者一覧/日程確認/対戦表、3段目全幅運用管理。v1保持、v2作成/画像確認/Worker互換/有効会員割当。検証設定個別承認不要、本番個別承認必須。旧環境・業務データ保護維持。実機確認は実配備後。
- [#588実配備成功・ビジター起動不具合](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7149683446)：Worker45525669875、2画像・有効会員1割当読戻し成功。独立visitor.htmlでtransport初期化許可リスト漏れを発見、修正。従来Chromiumのtransport模擬により漏れ。実transportの独立pathname＋認証HTTP＋SQLiteで本人申請/修正/削除、管理者本人一覧、禁止操作を検証し、配信バイト・5画面初期化確認を既存実環境ゲートに追加。メニュー再登録不要、業務データ変更なし。
## 未完了
- 次は独立ビジター起動不具合の修正版配備・実機再確認（メニューv2実配備済み）。全体収支の変更ボタン実機成功、残金再計算の実機明示結果は未報告・HTTP回帰成功。既に成功した追加・再表示・確定・解除・削除は再試験不要（修正確認のための架空行準備/片付けのみ）。集金ON/OFF・現金確認は適格開催日以降（11/28・12/31は現在未来日、既存日程の改変や安全条件解除をしない）。会員ライフサイクル・権限別メニューは別LINEテスター保留。通常Cronは実自動受付監査2件確認済み、tick直接証跡のみ未確認。総合性能/レイアウト・ユーザー細部修正、正式切替/本番。本人出欠・管理者5メニュー・対戦表削除復旧・領収書の成功項目は再実機不要。

## 懸念（No-Go／承認境界）
- 未統合PR #42/#96/#100/#102、Issues #219/#227/#419/#514/#517保持。旧退役workflow再実行禁止。結果不明の書込は再実行しない。
- [環境配備](APP_NATIVE_BUSINESS_STAGE_SETUP.md)／[機能計画](FEATURE_DELIVERY_PLAN.md)／[継続方針](DEVELOPMENT_CONTINUITY_POLICY.md)／[デプロイ方針](DEPLOYMENT_AND_USER_ACTIONS.md)。

## 2026/11/25 ビジター実機報告と最新改修
- ユーザーの実機画面で起動・開催日・本人申請の表示と新規申請を確認。更新ボタン重複、承認待ち修正不可、空備考行、入力例、全カナ入力の検証を指摘。独立/運用管理内を共通修正。承認待ちは本人の氏名・カナ・備考のみ、日程/申請状態/参加者/集金不変。承認後は従来の出欠修正と保護維持。カナ任意欄は空可、入力時はNFKC・空白除去後カタカナ/長音/中点に限定。初期管理者・利用申請・会員修正・ビジター申請/修正・参加者のビジター修正を対象、旧GAS/データ不変。CI/実配備/実機は結果確認後に判定。

## 2026/11/25 ビジター3画面共通化・管理者修正・通知
- #590 main a1ab4da6 のWorker45530773258とPages45530772860成功。ユーザーの追加指示：修正青、カナ非空時表示、申請/独立/管理カード統一、管理者修正、申請時管理者・審査時申請者LINE通知と連絡事項。最新仕様は roles-and-rich-menu-v161.md。通知は現役管理者全員と申請者本人、任意500文字、既存監査に保存。外部送信はcommit後1回、失敗でも保存不変、画面警告/連絡事項確認、LINE受理と端末受信を区別。旧GAS・本番・設定・実データ・DDL変更なし。CI/実配備/実機の結果はIssue #517で追記。別テスター保留、集金/現金確認は適格開催日以降。

## 2026/11/25 ビジター追加実機結果・入力表示修正
- #591 main 3b47cbf9、Worker45536018836/Pages45536018039成功。ユーザー実機：青修正、カナ/備考、3画面カード統一の3項目成功。管理者通知、新規管理者修正、審査連絡事項、承認/却下通知の5項目は未確認または不具合（原因/個別実行状況未報告、失敗断定不可）。最新追加指示：氏名カナを必須氏名と同じ標準吹き出し、一覧に氏名カナラベル、ビジター修正末尾説明削除。D1生成UIのみ、既存業務保護/LINE通知/サーバー不変。新規検証環境配備後に該当3変更と残る5実機項目を確認。

## 2026/11/25 正式稼働前改修（ユーザー全8項目A承認・追加指示）
- [確定仕様](D1_RELEASE_REFINEMENTS_20261125.md)を正本とする。基準main 3c5cb73e、#592ビジター11/11および全体収支の残金再計算は実機済み（Issue #517最新報告）。別テスター・適格開催日での集金/現金は保留。
- PR #594：LINE日程応答の旧書式（受付中/時間/場所/非空備考）、参加者一覧の時間・番号・人数表示廃止、集金順共通化と参加者管理番号、本人参加連絡の初期未選択・日程共通表記・回答状況、現金確認の非活性理由、全体収支管理表名称・確定順説明、当番メニュー配置、移行中案内/認証画面リンクの一部削除。回帰CI確認後のみ統合。未定の実保存/日次変更、長期認証、月別日程、管理メニューへの戻り、対戦表固定化・コート・閲覧導線、開発者権限・強制切替・リッチメニュー・全体デザイン統一は後続。旧GAS・本番・実データ・実環境設定不変更。

## 対戦表固定化（作業中、次PR）
- 作成時に保存済みrevision.peopleを表示/進行/QRの正本として使用、live参加者の変更を反映しない。作成時の最新roster CAS・版・監査は維持。不完全なarchiveのみ従来の参加者ロックを維持。既存復旧時のroster一致保護を緩和しない。試合開始前白・コート未選択の専用エラー・人数に応じた初期コート上限。HTTP/SQLiteとUI回帰、実配備・実機は結果確認後。残る月別日程/戻り/認証/Cron/未定/権限/メニューは後続。

## 練習日程マスタ月別・運用管理内の戻り導線
- #594 main 142f3d0c Worker45586956414/Pages45586956434 成功、#595 main 65ce2b0f CI5/5成功（実配備は別確認）。今回、管理者専用month絞り込み（LINE日程は従来どおり未開催）、当月初期・前後移動・追加後該当月、過去月は参照のみ。管理内ダイアログを閉じたら元メニューへ戻る（対戦表の別ページ導線・独立入口は後続）。旧GAS・実データ・本番・既存権限保護不変。CI・配備・実機は別判定。
## 2026/11/25 本人参加連絡カード方式（最新ユーザー承認）
- #596 CI5/5修正済み、main 633197e2統合。カード方式でプルダウンを廃止、参加/未定/欠席の順、未定も回答済み集計に含め件数明示。未定は原子的な版付き監査receiptとattending=0で保存、当日0時JSTにサーバー投影で欠席化、本人編集・集金・対戦表・管理一覧の安全条件維持。別の自動変更監査/日次Cronは後続。既存UI回帰とHTTP/SQLite検証を追加。実機は未確認。旧GAS・本番・実データ変更なし。

- #597 main b8766df5: CI5/5、Chromiumカード操作・保存/未定・76px選択・再表示/LINE閉じ、HTTP/SQLite回帰成功。Worker45591333392初回は既存ChromiumのDevTools起動検出20秒で停止（配備未実行）、再実行のオフライン成功・配備skipはrun_attempt==1の安全条件どおり。新規プロファイルDevToolsActivePortの読み取り/起動終了検知/上限付き接続確認で起動フレークを改善する。既存配備安全条件・業務コードは変更しない。Pages45591331125成功、実機未確認。

## 2026/11/25 本人参加連絡実機成功・日次処理
- #597/#598 main76b4b774、Worker45592507234/Pages45592506210成功。ユーザー実機10/10成功（Issue #517 comment7159635982）。本人参加連絡カードUI実機確認済み。今回の残改修：日次UTC15時への専用Cron切替、未定の別監査（原本・0時前の後続変更/削除を照合、出欠/会計上書きなし）、対象日程の登録/修正直後の1件自動受付。CI/実配備/実tickは区別。旧環境・実データ・DDL・本番不変。

## 2026/11/25 対戦表の閲覧専用入口・閉じる導線
- #599 main5a1e98fa Worker45595491724/Pages45595490683成功。単一UTC15:00日次Cron読戻し確認済み、実tick未確認。今回LINE既存entry=match→match-view.html（全権限閲覧のみ、閲覧QRの既存権限維持）、運用管理→match.html（当番/管理者のみ、閉じる→管理メニュー）。閲覧画面のtransportは変更API拒否、サーバー従来権限を維持。共通表示・凍結済み対戦表・進行安全性維持。旧GAS・実業務データ・本番不変。CI/配備/実機は結果確認後。

## 2026/11/25 実機16項目成功・追加UI修正
- #600 main5c2baf57 Worker45598322428/Pages45598321313成功、ユーザー16/16問題なし（Issue #517 comment7160658232）。最新指示：対戦表操作名称、作成時のみコート自動調整/警告位置、4ボタン絵文字、実データ存在月のみ前後/選択（収支opening除外・初期空月許容）、LINE C人数復帰/間隔除去、現金警告上部。最新確定仕様D1_RELEASE_REFINEMENTS_20261125.md。変更差分のCI/配備/実機確認を別判定。旧環境/本番/データ不変。

## 2026/11/25 実機12項目成功・対戦表通知とLINE名簿の追補
- #601 main ca6d72c7 Worker45602291048/Pages45602290119成功。実機12/12成功（Issue #517 comment7161380679）。今回：警告/エラー/不足案内を同一上部領域、作成時の実選択尊重と必要時のみ超過補正・成功警告、LINE C半角括弧/参加者番号の先頭空白なし。旧GAS/本番/業務データ・権限/会計保護不変。CI/配備/差分実機は別確認。

## 2026/11/25 実機5項目成功・対戦表の設定とエラー修正
- #602 main c0a23808 Worker45607161310/Pages45607157766成功。実機5/5（Issue #517 comment7162288126）。今回、開始/次の絵文字、再生成青、作成前設定全非活性/参加者・固定グループ空欄、サーバー固定グループ成立性と再生成安全拒否、原因別固定エラーenumを実装。既存GASエンジン本体のパリティ・旧環境・本番・業務データ不変。CI/実配備/差分実機は別判定。

## 2026/11/25 生成済み試合の確定仕様再照合
- #603 main f8a453cf Worker45613825643/Pages45613825170成功（20:28ではなく21:28 JST配備後確認）。11/16設計stage4 §5 B・統合stage7 §5.2–5.3に照合、固定グループの変更のみでは開始・進行を拒否しない。実除外者・停止コート・重複は維持。新規補充・再生成に最新設定を適用。今回native engineの直前チェックのみ修正し旧GAS本体・生成ロジック・実データ・本番不変。CI/実配備/実機別判定。

## 2026/11/25 日程表示統一・ビジター申請時連絡事項
- #604 main ee96930a CI5/5・Pages45615306570成功、Workerのpush対象にmatch-engine.mjs漏れを確認（#604実配備未実施）。今回の改修に同ファイルと関連実使用モジュールをpush対象へ追加、承認済み検証Worker配備で累積修正反映。全8日程プルダウン統一・全時間範囲～、LINE B/C・入力互換。申請確認連絡事項500文字、receipt原子保存・現役管理者LINE通知、本人/管理者カード、旧データ互換。旧GAS・本番・実データ・DB構造不変。CI/実配備/実機は別判定。

## 2026/11/25 独立ビジター管理入口（確定済み正式稼働前仕様）
- #605 main 7270b3ea Worker45618702467/Pages45618700862成功、配備後ログで6経路・未認証拒否・保全確認。#603/#604/#605差分実機未確認（Issue #517 comment7163674487）。次は管理者LINEメニュー4段化の前提として独立visitorAdmin入口を追加、既存管理者審査UI/API/操作ID・結果不明照合を再利用。本人申請と管理操作を分離、LIFF本人＋現役管理者をサーバーで確認、メニュー実割当変更なし。日程独立入口・開発者権限・長期認証は後続。旧環境・本番・実データ不変。CI・配備・実機は別判定。

## 2026/11/25 独立日程マスタ
- #606 Worker45623358350・Pages45623356773成功。[実機22/23成功・保留1](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7164225738)。除外者/停止コートの原因別エラー実機のみ保留、追加修正なし。今回、管理者本人LIFFの固定entry=scheduleMaster、共通月選択/日程カード/編集/確定/削除previewと同じAPI・操作receiptを再利用。管理ホームの読込なし、閉じるLINEトーク。旧環境・本番・D1構造/実データ・LINEメニュー割当不変更。CI/実配備/実機は別判定。次は管理者メニュー4段化、開発者権限・長期認証等。

## 2026/11/25 管理者リッチメニュー4段化
- #607 main de41315b、CI5/5。独立日程マスタのWorker45627069909とPages45627068904は結果確認後に判定。新v3は管理者にのみ4段8領域（独立日程マスタ/ビジター管理含む）を追加、一般・当番・旧v1/v2は保持。既存承認済み専用botに限り既存5定義・既存割当・defaultなしを照合し、1画像作成/読戻し、Worker配備後に管理者のみリンク。未知/部分作成/結果不明時停止、非管理者割当・実業務データ・旧環境/本番不変。開発者権限未実装、将来は管理者同様is_adminで同一メニューを利用。実配備/実機は別判定。

## 2026/11/25 本人参加連絡の未回答初期選択
- #608 main c158631c、Worker45627527708・Pages45627525814成功。v3画像1/管理者割当1・旧v1/v2保持・defaultなし・8経路/会計会員保全確認（Issue #517 comment7164640539）。一般/当番の実割当対象0、実機未確認。最新ユーザー指示：カード方式の未回答初期値はすべて未選択。選択まで回答非活性、送信処理も拒否、キャンセル後も未選択。回答済・ローカル下書き・当日未定禁止・保存/監査/版/再送保護は維持。確定仕様更新、旧GAS/本番/データ/DDL不変。CI・配備・実機は別判定。

## 2026/11/25 独立画面レイアウト修正
- #609 main 38d0237a、CI5/5、Worker45630914189/Pages45630913295成功。配備8経路/会員会計領収書保全確認。最新指示：本人参加連絡の更新を氏名行右端、独立visitorAdminの下部空白原因のdialog由来63dvh/親高さ制限を独立画面のみ解除。既存管理内ダイアログ・未回答初期未選択・権限/保存・旧環境/本番/実データ/DDL不変。既存Chromium回帰で氏名行・独立画面末尾スクロール/更新/閉じるを確認。CI/配備/実機は別判定。

## 最新実機結果と会計フォーム共通化
- #607～#610 16/16実機OK、追加要望なし。[Issue #517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7165364817)。#610 main 181c2325、Worker45633167238/Pages45633166231成功。独立日程画面の確認ダイアログ起動と書込成功は区別。#603～#606の原因別エラー1件は保留のまま。
- 今回、最新ビジターUIを基準に会計入力フォームの枠/余白/説明/絵文字タイトルを共通化。既存入力制約・操作・権限・金額・領収書保存は不変。本人出欠は実機確認済みカード仕様優先。CI/配備/実機は別判定。
- 次：長期アプリセッション7日idle/30日絶対期限、LINE本人再照合/アカウント切替、開発者権限/本人LINE単回切替・保護対象と監査。現行auth-bffは15分session/30分OIDC・60分LIFF browser、provider期限とのmin。単純なcookie延長では不可。専用D1の追加永続化と安全ゲートの候補を実装し、実DDL・認証設定・許可本人登録は個別承認前に実行しない。

## 長期アプリセッション候補（未適用）
- #611フォーム統一 main 52839ad8。候補はAPP_NATIVE_LONG_SESSION_ENABLED=trueの場合のみ既存OIDC/LIFFの検証済み本人から、browserに単一のcurrent session windowを原子的に発行する。7日idle/30日絶対、再交換で起点維持、アカウント変更で旧cookie/旧access hash失効、member binding/CSRF/既存provider検証/書込時fence維持。browser cookieのみ絶対期限後7日非認証猶予（再検証のため。同cookieだけで業務不可）。session cookieは絶対期限、サーバーidle拒否。旧auth/liff session行のexpires_atは従来providerと900秒等のminを維持し、長期windowだけが追加権限の期限を管理する。旧Worker/flag無効時には長いcookieを短期期限後に受け付けない。実DDL/設定/本番未変更。既存セッションはflag有効化時に本人再認証が必要。長期flagは未設定、候補Draft PRに保存し、CI/レビュー後に検証D1の1表追加と有効化を個別承認する。性能への影響（認証アクセス毎にD1更新）、LIFF端末とLINEアカウント変更は実機で要確認。

## 長期認証の検証環境適用承認
- ユーザー明示承認（Issue #517 comment7165616165）。専用D1のapp_session_windows 1表だけ、既存業務全表のprivate snapshot前後一致、既存receipt保全・日程/会計/会員・Cron/LINE/設定照合後に専用Worker flagを1回有効化。通常update-scheduleも新schema/flagを保持。部分状態/結果不明/変更検出は停止、無条件再実行・DROP禁止。PR CI成功後のmain初回限定activation。LINE実機・性能は未確認。旧環境/本番/開発者権限は変更しない。

## 長期認証実配備の読取制限対処
- #612 main 6b7442c3 CI5/5、Pages45636883992成功、Worker45636884920 remote139284870800停止（D1 EXPRESSION_LIMIT commandBytes6303、LONG_SCHEMA_READYなし）。コード順序上、DDL前の全表snapshot読み取りで停止。再適用はユーザー承認済みの同一操作に限定、正本schema/flagの未適用状態を再照合し、4表以下ごとの決定的snapshotと変更前2回の一致、変更後の全表比較を行う。未知状態や部分適用は停止、DDLの無条件再実行なし。

## 長期認証実配備成功・会計項目表示
- #613 main 92438cba、Worker45639289958 remote139293499818 / Pages45639288247 成功（2026/11/25 23:59 JST）。LONG_PREFLIGHT_READY、LONG_SCHEMA_READY、LONG_SESSION_READY、8経路、領収書保全、全業務表不変を確認。独立検証D1長期flag有効。実LINE再認証/性能未確認。#611実機7/7 OK（Issue #517 comment7166239893）。追加指示の収支項目をkind別に整形、日程マスタ読取情報を追加、領収書別行、既存データ・書込API不変。旧環境/本番変更なし。次は実機差分と長期認証、開発者権限候補（実権限/DDL別承認）。

## 2026/11/26 出欠表示色の変更
- #614 main 41e17e8c、Worker45641332371 remote139300789767・Pages45641331800成功、通常配備で長期flag・8経路・会員会計領収書保全を確認。収支項目表示と長期認証は実機未確認。最新ユーザー指示：本人参加連絡の参加=緑、未定=青、欠席=赤。選択済みボタン/保存済みバッジを統一、未選択/未回答は中立色、当日0時欠席化の注意文は黄を維持。CSSのみ機能変更、保存・権限・監査・API・DB・旧環境/本番不変。Chromium色検証追加。

## 2026/11/26 実機確認と出欠カード枠
- #615実機問題なし・配備成功、#614/#612/#613 実機6OK/1保留（立替精算費目）、NG0。[Issue #517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7167060444)。長期認証の実日数境界は未確認。開発者2表/保護trigger/本人確認済み管理者1名登録を承認済み。今回のカード枠は展開時の現在選択に追従、未選択は通常枠、閉じたカードは従来通り。保存API/DB不変。#616 Draftの安全な初回登録・適用手順は別途継続。

## 開発者権限候補（未適用）
- #615 main 5f6afdf7 Worker45642434158 remote139304555626/Pages45642432614成功。ユーザー参加連絡問題なし（Issue #517 comment7166701090）。収支項目・長期認証実機未確認。開発者候補はmember_idとLINE本人の結合、昇格フラグ/版、キーフレーズHMAC、署名済1対1イベントと3分単回確認、原子role/audit、最終管理者保護、管理内変更/退会禁止、開発者限定API。実当番所属を保護し一般切替拒否。候補2表/trigger、実schema/本人登録/phrase安全設定/flagは未適用、別承認・初期登録方法が必要。UI接続は後続。旧環境/本番変更なし。Draft PR CI未確認。

- 開発者候補UIを接続：専用メニュー3機能、通常管理者への非表示/クライアント拒否、旧検証メニューと権限切換非表示、保護対象プルダウン/退会非活性。認証サーバーのdeveloper-only/transaction fence優先。未確定の切替結果は再送禁止案内。実環境登録/配備は行わない。安全な初回キーフレーズ登録・回収方法と適用手順は未完成。

- 2026/11/26 承認済み（Issue #517 comment7167060444）。登録待ち行はphrase NULL/elevated=0/version=0、本人の新鮮なLIFF証明（5分以内）＋既存CSRF/member/session fence＋登録待ち行一致で、一度限り生成128bitキーのHMACと昇格を原子保存。鍵は端末DOM/HTTPS POSTのみ、監査に秘密なし。結果不明は再送禁止。実登録は本人操作、配備時の対象限定・実DDL安全ゲートは次の差分で完成。実権限未変更。

- 承認済み実適用ゲート：専用DB/Worker/LIFF/bot/Cron、長期flag、旧schema正確一致、本人確認済み現役管理者一意、既存業務表安定digest。2表/5triggerと登録待ち行のみ追加、既存業務表不変、専用flag有効化、未認証初回登録拒否。通常配備で新schema/flag保持、監査witness。曖昧状態・部分適用・候補複数/不在で停止。本人の初回登録までは開発者権限未付与。実機確認待ち。

- 2026/11/26 00:46再開：#617 main 98846a3d、CI5/5、Worker45647153720・Pages45647149057成功。#616候補の配備ゲートを保持し、mainのカード枠変更と確定仕様・Chromium回帰を統合。実DDL・flag・本人登録未実施。統合後のCI/安全確認を優先。

## 2026/11/26 開発者配備結果不明の復旧
- #618 CI5/5、main 7a6676b1 は CI済 head dafc8350 とtree完全一致、承認済みprefix確認。PR表示 open/merged=false、main Actions未観測（Issue #517 comment7167414058）。専用の復旧分岐を追加：元schema＋flagなしを厳密確認した場合のみ元承認済み初回適用を実行、全schema＋flagありは登録待ち・公開経路・配信バイト・保全をREAD ONLYで照合、部分状態/不明/登録済みは停止。旧環境・本番・既存業務データ不変、再DDL禁止。復旧CI/実配備/実機は別判定。

## 2026/11/26 開発者実機完了・総合性能確認
- #619 main ff6d9c23 Worker45654298650 job139347021218 / Pages45654297277 success。RECOVERY_ABSENT→PREFLIGHT/SCHEMA/DEVELOPER_READY、既存業務不変。本人初回登録・開発者3機能・管理者切替・復帰・最後の管理者保護5/5 OK（[実機結果](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7168953615)）。再登録不要。#616/#618は同一コードの履歴、再統合不要。旧環境/本番不変。
- 総合性能：旧GAS計測枠はD1呼出で早期returnするため不使用。専用検証の開発者のみ、既存枠で任意の端末内通信時間測定（auth/sessionと固定APIパス、fetch+JSON、最大40件、追加通信・永続化・ID/本文/秘密なし、初回登録除外）。計測値は実機取得前であり性能改善の実証ではない。別テスター後回し、11/28以降の集金/現金、費目・原因別エラー、長期実日数は未確認。正式稼働準備は別承認、旧47 GAS_ONLY維持。

## 2026/11/26 権限切替簡易化（候補、未配備）
- [最新確定](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7169507320)：8桁・3分、5回誤入力→15分、本人切替のみ管理者0名可、通常保護維持、開発者メニュー『パスフレーズ設定』入力マスクなし。別LINEの許可・実パス変更は本人操作/別承認。2表とDB最終管理者例外、HMAC・原子的状態/監査・旧方式失効・UI/API候補。APP_NATIVE_DEVELOPER_PIN_ENABLED 未設定で旧方式維持。配備schema/witness・0名時業務と通知・復旧・実当番所属の整合性、CI/実環境/実機は未完了。旧環境・本番変更なし。

- [追加確定](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7169746089)：B復旧コード・操作権限分離。復旧コードの端末生成/保存確認・単回消費・新PIN・本人限定、旧コード/要求失効、再発行前の降格保護、実所属行維持、共通有効権限判定・リッチメニューの候補を追加。配備前の実schema/flag安全ゲート・回帰CIは確認後に判定。

- #621 main ddfe223a、CI5/5、Pages45667710387成功。実Worker run45667710871 job139394406716：PIN_PREFLIGHT_READY・PIN_SCHEMA_READY（旧業務/開発者不変、2表空・新guard先設置）成功後、設定照合SCHEDULE_SURFACE_INVALIDで停止。assertBindingsでCronのない部分surfaceをpinFromSurfaceに渡した不具合を修正。完全新schema確認後、flagありならread-only、flagなしで未設定ならuploadのみの限定復旧。DDL再実行禁止。[証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7169997245)。

- [最新変更](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7170491508)：復旧コード撤回→固定マスター、通常PINの現値マスクなし表示/変更時再入力不要。旧HMAC復元不可のため初回のみ旧鍵証明と秘密マスター登録。秘密値をGitに含めない。旧復旧仕様は本変更の実配備まで旧検証環境に残る。開発ブランチ候補・CI/配備ゲート未確認。

## 2026/11/26 追加業務UI改善
- #623 main 1163edd4、Worker45673604015・Pages45673601791成功。ユーザー実機7/7 OK [確認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7171013387)。
- [追加確定](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7172910683) #625（実装・配備・実機済み。上記再開点参照）：メニュー、月コピー、収支表示、参加者3状態/閲覧専用、ビジター状態/開発者取消、操作ログ閲覧。共通デザイン延期。CI・実配備成功、LINE実機10/10成功。LINE参加者ボタンはV4専用メニューで直接LIFF起動に変更済み。既存V1〜3定義と画像を保持し、専用botのみに新3定義を作成、公開経路確認後に役割別個別割当。旧メッセージ経路はLIFFリンク返信互換。実配備成功。

## 2026/11/26 #625実機成功後の画面調整
- [ユーザー10/10 OK・追加指示](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7178625225)。全ビジター申請とLINE参加者一覧に限定し、日程プルダウン同一行右端に更新、左右余白縮小。本人認証・会員制限・API/DB・他画面は維持。Tallは個別LIFFと導線設定が必要。本人認証省略は個人情報保護と衝突するため未実施。#627 CI3/3・配備成功、#628と合わせて実機OK。

## 2026/11/26 Tall参加者一覧（最新承認）
- [承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7178707386)。#627 main 7132c79e、Worker45727947694/Pages45727946627成功。対象2画面の実機差分も確認済み。
- Tall専用LIFFを同一専用LINE Loginチャネルに1件だけ作成、既存Full保持。新しい固定画面は空のshell、LINE SDK init後のみアクセス。既存セッションの短期provider証明と現在のSDK access token HMAC・browser/sessionを一致照合、LINEへ有効性照会、現在会員/期限/失効/原子読取fenceを確認。warmはアプリAPI1回、coldは既存challenge/exchangeへ一度だけfallback（401のみ）。個人情報の匿名公開/キャッシュ/トークン保存なし。V5はV4画像・定義を保持し参加者URIのみ変更、公開witness後に専用botの役割別個別割当。業務表/旧47 GAS_ONLY/本番不変。CI5/5・実配備・LINE実機7/7成功（上記再開点）。秒数による定量性能は未測定。

- Draft PR #633 追加仕様：参加連絡未登録誘導、管理者申請画面導線、ビジター対象日程導線、権限・通知設定名称、宛名付き個別送信候補。管理者共通の独立2設定・UIを追加。既存監査の版付き設定記録を再利用し追加DDLなし。業務通知の新規確定後接続・送信前claim/結果履歴を追加。回帰・実配備・個別宛名の処理上限（候補35件/実行）の解消を継続。新しい利用申請送信と正午配信は未有効化。実送信は未実施。


## A案独立Draft専用チェックポイント（main未反映）
- 2026/11/26 #663 / Draft #664：連続骨格サーフェス・脚IK・照明・UR/LR演出・独立オフラインHTML比較候補。A案選択済み（#663/#517）。ユーザーの映像確認前の統合/共有環境配備禁止。詳細・CI・残件は #663 と #664 に記録。B #662 / 別作業 #657・業務API/実データ不変更。本追記は既存継続性CI必須条件を満たすための最小限の独立Draft記録であり、mainの現在作業を置換しない。

- 2026/11/27 #663：弓引き構え・投球型の骨盤先行/肘→手首・左右脚の入替をキーフレームとIKで改良。全身画角・飛翔追跡・透明残像・UR金/LR青紫光を更新。独立HTMLで初回CI6/6成功、実描画でフォロースルー時の追跡が早過ぎると判明。足入替まで人物カメラ保持、近距離全身画角、手首解放の早期化、UR/LRの局所光源を修正。更新版CI/実機映像評価待ち。main統合禁止。

- 2026/11/27 #663 / #664：ローカルv3〜v6の演出差分を統合したv7候補。ロブ中に平行足→左足軸・右足後退→半身（約71度）、タップ前後の全関節連続、準備中の右肘90度/肩以下・前腕とラケット同一直線、全打撃中右肘肩以下、実ラケット打点・ネット通過・左腰振り抜き・着弾後姿勢保持の吹き飛び・演出完了時カード表示。ユーザー確認前のmain統合/共有環境配備禁止。CI/実機未確認。

- 2026/11/27 #663/#664：v8〜v10候補。構えの右肘肩高・約45度、右耳付近へ右手とラケットを連動して上げる。共通オーラ増量・飛翔/着弾エフェクト強化・UR/LRの論理飛翔時間320/280ms。Canvas下部の技名を英語/段階的装飾に修正（カード内は日本語維持）。独立プレビューの決めろッ！！はTAP直上に拡大。座標/Canvas mock検証済み、CI/実機未確認。ユーザー確認前のmain統合/共有配備禁止。
- 2026/11/27 #663/#664：v11候補。待機の右肘をv10より後方へ約9cm（肩高、約46度、右耳から約18cm）。URは320msの打点停止→相手コート側追跡（飛翔480ms）、LRは660ms停止中に後方・側面・低い正面の3視点→相手コート側追跡（飛翔380ms）。物理時刻とカメラ時刻を分離。N/R/SRの演出時間、カード表示、英語技名、共通待機、抽選・データ処理を維持。WebGL2経路の座標検証済み、Canvas2Dは従来の簡易フォールバック。CI/実機未確認、main統合・共有配備禁止。
- 2026/11/27 #663/#664：v12〜v14候補を保存。UR打点800ms、LR 800ms×3（後方→低い正面→側面）、停止中も実時間でエフェクトを動かし、プレイヤーオーラ・チャージを維持、解放後240msの物理時刻で減衰。プレイヤー右手の握りを軸回り180度反転、関節・ラケット軌道はv13維持。停止中のシャトル本体は羽根込みで表示、飛翔軌跡は解放後。注意：v12〜v13の後方肘指示により旧v11の右耳距離・肘角度基準を満たさない（待機時約31.5cm、36.5度）。これらの既存回帰条件は緩和せず、未解決として保持する。v14新規の停止中オーラ座標ロジックは確認済み。最新CI/実機未確認。main統合・共有配備禁止。
- 2026/11/27 #663/#664：v15候補。停止中にスイング軌跡の3D発光・独立実時間火花を維持、打点回転粒子・飛翔光筋・着弾粒子増量。N白/R青/SR赤/UR金/LR虹（タップ前共通オーラ維持）、相手は初期から低肘固定姿勢。座標/火花時間変化の検証成功。v14の業務回帰CIは既知の右耳距離・肘角度条件により失敗しており今回も既存条件は維持、未解決。v15 CI/実機未確認。main統合・共有配備なし。
- 2026/11/27 #663/#664：v16候補。人物全身を囲む3層の発光軌跡と最大64個の火花・粒子を画面合成で追加（各カメラ停止中も実時間で動作、シャトル軌跡と独立）。共通青白オーラからレアリティ色へease補間、タップ前後のエフェクト座標・色・強度一致。SR論理飛翔430→360ms、WebGL演出上の打点〜着弾1700→1360ms。旧v15の右耳距離・肘角度回帰失敗は未解決、今回のテスト条件は維持。v16新規ロジック検証済み、実映像/端末性能/CI未確認。main統合・共有配備なし。
- 2026/11/27 #663/#664：v17〜v18候補を保存。全身オーラを着弾付近まで維持。既存右耳距離・肘角度回帰条件を維持し、待機時17.9cm/45.9度に是正（肘後方12.6cm、v16より引き幅が小さい点は映像評価対象）。人物中心に独立した放射状花火を追加。UR5/LR6か所、90/120本の火花、停止中は実時間で動作。全停止画角で明るい火花20本以上の座標確認、既存テストのオフライン実行成功。CI/実機映像未確認、main統合・共有配備なし。