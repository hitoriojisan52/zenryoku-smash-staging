# 現在の開発作業（既存標準アプリのD1移行）
更新：2026/11/25。基準 main da70d45d（#579・独立本人出欠実機5/5成功）。過去詳細は[以前のACTIVE_TASK](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/a726e808e1fbc1779265602b37f5ff188982ac5c/docs/ACTIVE_TASK.md)、Issue #517、SESSION_HANDOFF.md参照。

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
## 未完了
- 次はその他収支の架空行追加・修正・再取得・削除と残金復帰、確定/解除は当該行の順序条件を満たす場合だけ。集金ON/OFF・現金確認は適格開催日以降（11/28・12/31は現在未来日、既存日程の改変や安全条件解除をしない）。会員ライフサイクル・権限別メニューは別LINEテスター保留。通常Cronは実自動受付監査2件確認済み、tick直接証跡のみ未確認。総合性能/レイアウト・ユーザー細部修正、正式切替/本番。本人出欠・管理者5メニュー・対戦表削除復旧・領収書の成功項目は再実機不要。

## 懸念（No-Go／承認境界）
- 未統合PR #42/#96/#100/#102、Issues #219/#227/#419/#514/#517保持。旧退役workflow再実行禁止。結果不明の書込は再実行しない。
- [環境配備](APP_NATIVE_BUSINESS_STAGE_SETUP.md)／[機能計画](FEATURE_DELIVERY_PLAN.md)／[継続方針](DEVELOPMENT_CONTINUITY_POLICY.md)／[デプロイ方針](DEPLOYMENT_AND_USER_ACTIONS.md)。
