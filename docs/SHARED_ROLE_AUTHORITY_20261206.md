# 共通パスフレーズによる権限切替（GEN141 設計・候補）

承認：Issue #517 [7444837096](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7444837096)。
基準：a6306b0c78af7a5d0ba35cbb4fc461e4e8b49357。従来の限定初期開発者登録は保留し、PR971 / GEN140 の実差分・証跡は保持。以前拒否された本番接続実行器の再送・迂回は行わない。

## 完成条件
- 有効な登録済み利用者全員が、共通の通常またはマスターパスフレーズを正しく認証して、自身のメンバー・当番担当・管理者・開発者権限を切り替えられる。別の開発者候補登録は不要。LINE本人・現会員・対象本人・セッション/CSRF・新鮮な本人証明をサーバーで検査する。
- 未登録者・退会者・別人の変更・誤った秘密・期限切れ・競合・再送は拒否。認証情報の平文をLINEトーク、URL、ログ、監査、Git、バックアップに載せない。入力は既存本人認証済み画面を優先し、旧トーク認証を共通モードへの迂回路にしない。
- 現行通常8桁/固定マスター、現行の個人5回/15分ロック、3分の切替要求期限を基準とする。共通秘密に対する複数会員からの分散試行を原子的な全体予算で制限する。具体的な全体制限はDoS/通常利用/無料枠の評価後に決定し、現行の保護を弱めない。
- 最初の共通認証情報設定は既存初期管理者本人が、新鮮なLIFF認証と初期状態のサーバー照合を受けて一度だけ行う。任意会員・単なる管理者・開発者の先着設定は禁止。指定本人の初期管理者と0円開始残高は既に登録済みなので再登録しない。共通秘密未設定時は通常権限切替を拒否する。
- 現行の固定マスター非取得/通常PIN変更・表示の仕様を尊重。共通化で通常PIN変更の影響が全員に及ぶため、現行開発者+fresh LIFF/CSRFだけで変更できる仕様と、マスター再証明を追加する案の差を明確に評価する。後者は既存UXの変更となるため必要な仕様判断を取得する。マスターを通常PIN変更で上書きしない。通常PIN変更で旧要求/旧PINを失効させ、既に付与された権限の一括解除は別の明示操作/仕様とする。
- 既存の最終管理者保護を維持。現行仕様には「固定マスター設定済み開発者本人による認証済み自己切替」の限定的な管理者0名例外（developer-master-candidate.sql / D1_RELEASE_REFINEMENTS_20261125.md）がある。共通化での回復可能性・他会員の退会操作との衝突を評価し、例外を自動拡張しない。例外を維持するには原子的な本人自己切替と復元可能な共通認証設定の証明が必須。未成立なら拒否。最後の管理者の退会・他者による降格は禁止。
- 権限切替は本人・旧権限・新権限・日時・操作ID・版・許否を監査。秘密/ハッシュ/認証入力は記録しない。変更と監査の原子性、最後の管理者保護、既存の当番所属/料金/参加区分分離、通知先権限失効、結果不明時非再送を維持。
- 通常のメンバー/当番担当への切替後に、過去に切替を利用しただけの理由で退会・会員管理・正式管理者区分に新たな制約を生じさせない。既存の特別に保護された旧開発者の資格/履歴は自動削除・自動移行しない。

## 現行実装との衝突と採用する構造
- developer-authority.mjs の account は app_developer_accounts に結合し、事前登録と個人別のphrase_hashを前提とする。共通ハッシュを各会員行にコピーする方式は採らない。
- developer-candidate.sql は登録履歴の存在で本人ID変更、物理退会、通常権限変更を拒否する。member-read/write も同表の存在で保護判定する。全会員へ旧開発者行を追加すると会員管理の障害となる。
- 共通認証情報（環境単位、1組）と本人の切替状態（会員単位）を分離する。現行 members.is_admin を管理者正本とし、開発者/当番権限の有効判定を一つの共通サーバー判定へ集約する。新方式の状態レコードだけでは開発者権限を認めない。現在の有効会員・現在の役割・認証済み切替・版を合わせて判定する。
- 新状態行は会員に従属し、通常退会時は削除される。旧アカウント・旧PIN/master・旧監査のテーブルは保全する。旧開発者保護を維持したまま、明示的に評価/移行された新方式だけを切り替える。旧方式と新方式が同時に有効となる設定は拒否する。
- 現行の監査、member/manual-register、my-smash/read/admin/store/managed-card、notification-group-binding、effective-role、auth session、rich menu、LINE role command、member-read/write、退会復元、最後の管理者トリガを横断回帰対象とする。特に MySmash の正式管理者区分やUR条件を「切替履歴あり」によって勝手に変えない。
- 現候補DDLは会員状態の分離と整合性保護だけを検証する。共通認証情報の保存方式、切替API、設定API、現行権限参照との結線は未実装。現行Worker/CI配備経路/本番 schema inventory は未変更。未承認の機能有効化・本番書込は行わない。

## 認証情報と負荷
OWASP Authentication / Password Storage Cheat Sheet に沿い、fresh再認証、TLS、サーバー側試行制限、秘密の非記録、KDF/pepper分離を評価する。既存通常PIN表示に必要な暗号化と検証用の一方向処理は分離。マスターは表示/復号しない。新規秘密値をGitやチャットへ提出させない。無料WorkerのCPU制約があるため暗号KDFは実測に基づき選ぶ。実測なしに安全強度を下げたり、有料化したりしない。
参考：https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
https://developers.cloudflare.com/workers/runtime-apis/web-crypto/
https://developers.cloudflare.com/workers/platform/limits/

## 配備・移行
1. 架空データで旧開発者保護・新会員状態分離・会員削除・監査不変を確認する。
2. 共通認証/原子的切替/設定/全導線を実装し、全回帰・ブラウザ・独立品質評価。既存資格、正式管理者、退会/復元、誤認証、同時操作、ロック/期限、結果不明、旧版との不整合を評価する。
3. 検証環境の対象/通常quota/排他/実行条件を確認し、必要なschema追加と機能反映を行う。実機確認はまとめて行う。
4. 本番は現Version5/60表/既存初期登録を保護したまま、通常版更新として計画する。新方式に必要な本番schema/配備/初回設定/公開は従来の個別承認・安全条件に従う。旧限定登録の実行機構を再起動しない。旧47 GAS_ONLY、旧運用・通知・LINE切替・実データ・秘密の保護は不変。

状態：GEN141の設計/オフライン状態分離候補。実装・検証・配備完成ではない。安全停止中の旧本番操作とは独立の開発であり、公開許可や回避措置ではない。

## GEN142 — 共通秘密の検証部品と実行環境評価
- 現行仕様の通常8桁/固定マスターを維持した候補。PBKDF2-HMAC-SHA256 600,000回、ランダムsalt、環境別サーバー専用pepper、目的/環境/種類/版を結合したHMAC verifier、Web Crypto verify。KDF未対応は拒否、弱い自動fallbackなし。平文・pepper・中間値をDBやログに返さない。既存通常PINの表示機能に必要な暗号化は別部品、マスター表示なし。新pepper設定・本番/検証DB・ルート接続なし。
- OWASP推奨とCloudflare FreeのHTTP CPU 10msの衝突を確認。ローカルNode22のPBKDF2同期処理（5回、架空値）10,000回2.09–2.59ms、100,000回21.72–25.92ms、600,000回123.59–142.82ms。ローカル値はCloudflareのCPU実測ではない。workerdの歴史的100,000回上限報告 https://github.com/cloudflare/workerd/issues/1346 を踏まえ、既存の固定Wrangler依存を用いたUnix socket・外部通信禁止の実workerd診断を追加。診断成功とKDF対応/無料枠成立を区別し、activationAllowed=falseを維持。
- 次：診断結果を基に無料枠で成立する標準的な認証設計を決定。8桁の共通秘密の低エントロピー・広い漏えい影響・旧PIN表示/変更仕様・初回設定/退会/最終管理者保護を同時に評価。KDFを黙って弱めない。追加費用・秘密仕様変更が必要ならユーザー判断、実権限切替API/全導線結線/実DDL/配備は未完。旧安全停止・本番版5保護維持。

## GEN143 — 内部SQLite Durable Object候補・分散試行制限
- 既存の600,000回KDFを変更せず、環境単位で1つの非公開RPC objectに分離する候補。SQLiteの原子的な試行予約、個人5失敗/15分、全体30試行/15分ローリング（暫定値、DoS/負荷評価後確定）、3分の有効期限、単回nonce。処理前に試行を消費し、結果不明/異常終了でも試行回数を復元しない。通常入力の誤りを含めて制限、正常時個人失敗を解除。共通秘密・生LINE IDをobjectのstorage/logに記録しない。公開fetchは常に404。BFFの本人/会員/セッション/CSRF/初期設定認可・D1版/権限preimage照合は別途必須。認証結果単独での権限変更は禁止。
- 架空データと固定版ローカルWorkerdのUnix socket、外部通信なし、SQLite localDiskで同時要求/重複/個人・全体制限/再起動後の制限維持を試験。実Cloudflare namespace/secret/Worker/D1等は未作成・未変更。内部bindingの公開・ルート接続なし。FreeのCPU・共有quota実測・DoS評価・認証設定/原子切替/既存全導線統合・独立評価は未完。既存Version5・旧安全停止の保護は不変。

## GEN144 — 初回設定・本人切替・通常PIN管理の一体候補
- 実DBとHTTP未接続のサービス候補。初期管理者のfresh LIFFだけで共通認証情報を初回設定、旧アカウント存在時は新方式を拒否。共通認証情報はsingletonに分離、固定masterの変更/削除禁止、通常PINの版/暗号化格納。既存BFFのorigin/CSRF/本人sessionBoundDb・AES-GCM実結線は別途必須。内部認証RPCとD1権限更新を分離し、短期要求を本人/セッション/旧権限/版に署名で結合。正しい共通認証で事前開発者登録なしの4権限自己切替、監査/通知解除を同一batch、失効/競合/再送/結果不明は拒否。旧管理者0名例外を自動拡張せず、最後の管理者降格禁止。通常PIN変更時master再証明は強い候補であり、実採用は仕様評価後。架空DB・架空セッション/暗号化adapterのみ。実API/全権限参照/旧モード移行/ブラウザ/実Free/独立評価/配備未完。

- GEN144追加：本人切替の初回状態作成時に正式管理者資格の基準を別列で保持し、本人切替では更新しない。一般からの一時的昇格でUR資格を得ない、正式管理者の一時降格で資格を失わないことを架空DBで確認する。正式任命/解除の更新、MySmash既存正式指定・抽選・カード初期化/停止への実結線は未完。現行の実際の管理者0名時のガチャ停止要件は別に維持する。新列は候補DDLの段階であり、実データには適用しない。

## GEN145 — 追加承認確定・最後の管理者本人の自己切替
承認 [7450423567](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7450423567)。通常PIN変更は開発者+master再認証必須。最後の管理者本人はmaster認証済み自己切替に限りメンバー/当番担当へ降格可、通常PINでは不可。最後の管理者退会・他者降格・古い証跡再利用は不可。既存legacy例外を非設定時だけ維持した別DDL候補を追加し、短期の取引内証跡を本人/現在のsession・権限版・認証版・master・対象権限に拘束、同一batchで消費/監査/失敗rollback、残留証跡は拒否。任意SQL実行者に対する認証境界ではなく、正規APIの誤操作防止。旧master guardの置換は架空DB内のみ。実AES-GCM形式の架空鍵でPIN保存/参照を検証し、masterで0名からの自己復帰を検証する。実BFF・業務権限参照・旧開発者移行・配備・無料枠確認は未完。旧本番安全停止と本番版5を維持。

- GEN145結線追加：既存developerCapabilities/developerAuthorized/developerFence/developerEnrollmentPendingの読み取り・取引fenceに信頼済みサーバーadapterのsharedモードを追加。実業務collection/ledger/receipt/match/participation/member-read/writeの当番権限判定を同一mode-aware SQLへ統一。旧modeは従来SQL、新modeは共通設定あり・旧登録なし・残留降格証跡なしで現在の有効な本人/権限だけを許容。架空DBで旧/新の権限判定・本人不一致・昇降格・fence・旧モード混在拒否を検証。実env・BFFへのsharedモード接続はまだ行わない。MySmash/通知・会員の正式任命・監査表示/LINE・UI・実移行は未完。

## GEN146 — 正式資格・ガチャ抽選・監査結線
GEN145最終CI5/5成功。新旧権限モードを保持したMySmash抽選pool/準備判定/正式資格集計のSQLを導入、通常の会員権限任命で既存一時切替状態を更新し、古い要求を失効。本人切替は正式資格を変更しない。共有モードでの新規managed UR資格は正式管理者基準の候補とし、既存の独立管理カード・正式指定との全整合は次の評価対象。監査v1/v2へ新操作名と安全な表示を追加、MySmashのsession scoped DBでtrusted modeを維持。既存公開ルート・実DB/配備未変更。管理画面の全権限判定・managedカード作成・旧モード移行・BFF/画面・実環境検証は未完。実機開始不可。

## GEN147 — マイ☆スマッシュ管理機能・自動カード初期化の整合
GEN146の全CI5/5成功。信頼済みshared adapter下のみ、管理画面の現在の開発者認可・正式資格表示・既存会員初期化・管理カードの照会/取引認可・UR有効化の判定を統一。仮の昇格で自動UR生成や本人UR作成の資格を得ない。旧formal actionは共通方式で無効化候補とし、通常の正式任命経由に統一（旧モードは不変）。実際の管理読み取り/カード一覧/未権限拒否を架空DBで検証。手動会員登録の既存取引ガードもmode対応（live実行なし）。NR更新、通知/LINE、BFF/画面、旧モード移行、旧個別管理カードの全整合は残る。実環境には接続しない。旧安全停止・Version5保護維持。

## GEN148 — 残る業務認可・メニュー選択の結合
GEN147最終CI5/5成功。信頼済みshared adapterに限り、既存リッチメニューの当番判定、通知グループ設定の本人確認/取引fence、N/Rカタログ更新の認可planを共通判定に接続。通常公開/検証環境/外部サービス設定は未変更。架空DBで表示先・MySmash discovery・通知設定の認可と誤本人拒否・N/R読み取り認可を検証。旧LINEトークでの秘密入力停止と安全なLIFF導線、BFF/実DO binding、旧登録からの保全付き移行はまだ未完。既存のLINE承認範囲・外部送信条件は一切変更しない。

## GEN149 — 共通モード認可のfail-closed補正
GEN148全CI5/5成功（47604049803/49852/49842/49826/49798）。BFF結合前の確認で、sharedのready条件を状態行サブクエリ内に置くと、共通設定未作成・旧登録混在・残留降格証跡時にCOALESCEが従来の当番所属へfallbackする問題を発見。ready条件を全体に適用し、準備済み時だけ従来当番所属へのfallbackまたは本人overrideを認める。legacy mode不変。独立架空SQLite回帰に未設定/混在/残留証跡/正常/override/legacyの比較を追加。実BFF/LINE/DB/配備は未変更。次はBFF全ルート・固定内部binding・長期sessionとfresh LIFFの整合、旧登録保全付き移行、UI、回帰・独立評価・配備ゲート。実機不可。

## GEN150 — 既存BFFのHTTP接続候補（未公開）
GEN149の全5 CI成功。既存config/origin/Cookie/CSRF/LINE本人session/同一取引内session fence/AES-GCMを再利用し、候補HTTP関数で状態/初回設定/切替開始・確定/PIN参照・変更を固定のprivate DO bindingへ接続。旧開発者feature有効時は候補を拒否、通常routerからは未dispatch。架空SQLite上に真正形式のCookie/暗号化subject/CSRFを生成するHTTP回帰を追加し、同一origin/鮮度/別人入力拒否/権限変更/再送/検証後session失効/通常router非公開を確認する。実Worker/DO/D1/secret/LINE/本番変更なし。残：実BFF通常routeと全権限参照/旧feature flag分離、長期session fresh再認証UI、旧LINE秘密経路停止、旧登録の保全付き移行、全画面/独立評価/実Free条件・検証配備。

## GEN151 — 監査対象の明示・全回帰の修正
GEN150専用CI成功、全体CIの固定ルート監査inventoryが追加6候補APIを検知し失敗。監査仕様として分類：setupはdeveloper.shared_setup、confirmの実変更はdeveloper.shared_role、pin-changeの実変更はdeveloper.shared_pin_change。3件はサービス内で業務変更と同一batchに監査記録。status/pin-statusは読取（認証済み本人/開発者のみ）、beginは短期署名要求発行で業務状態変更なしのため成功操作履歴への追加なし。秘密値・署名要求内容を操作履歴へ記録しない。認証失敗/試行制限の検証と業務成功監査を区別する。固定inventoryには6件すべて追加し検知を維持、3種の表示/秘密非表示と架空DBの実監査行を回帰追加。通常公開router非接続・既存保護不変。全CI結果は別途確認し、未成功の状態で配備しない。

## GEN152 — 旧登録を保持する移行準備候補（offline）
GEN151最終CI5/5成功。旧登録・切替要求・PIN状態・試行イベント・固定master・MySmash正式指定を元テーブルに保持したまま、現行の実権限/正式資格を新状態へ原子的に投影する候補。旧認証情報をコピー/削除せず、旧版・予約状態・個人試行失敗/ロック・処理中/未期限要求・master版不一致・正式指定孤児・初期管理者不整合を点検。未解消の試行予算は自動リセットしない。準備markerの挿入と投影は同一文、既存6表の新規/更新/削除をmarker以降拒否し、旧会員identity/退会/権限保護と旧監査を維持。架空DBのみで正常・拒否・rollback・実データ構造・旧行の完全一致を試験。markerは権限を付与しない。旧Workerの読取認可はDDLだけで失効しないため、旧経路停止・全参照の切替・対象版/排他証明・旧登録からの新setup/本人切替guard・旧managed URの既存資格維持・試行予算移行または安全な待機・実Free/独立評価を完了するまで実行不可。旧既存情報の無断変更/自動昇格/実配備なし。現行shared readyの旧登録混在拒否は維持。

## GEN153 — 保全済み旧登録と共通切替サービスの結合候補
GEN152全CI5/5成功。marker/旧登録数/全旧登録の進んだ共有権限版が一致する時だけ新方式の準備を認め、残留証跡・混在を拒否。旧登録済みの初期管理者本人が現在developerでもfresh LIFFによる共通初回設定を候補上許可し、他者は禁止。旧会員の本人切替は新しい取引内短期証跡を旧role guardに結び、同一batchで消費・監査・失敗rollback。旧処理中requestによる例外はmarker後永久閉鎖、旧会員identity/退会/他者権限変更の保護を維持。旧MySmash正式指定は固定し、旧managed UR資格を失わせない候補（新規一時昇格には付与しない）。実アプリ通常routerは未公開、旧Workerの読取認可・LINE旧秘密入力経路の失効は未完成、全導線へのtrusted mode伝播・旧管理カード変更の全回帰・実環境の排他/CPU/quota/独立評価・配備を終えるまで実適用不可。既存旧方式DB/本番/秘密/LINEは未変更。

GEN153検証補正：実時刻のミリ秒端数を含む短期要求の秒単位証跡期限に切り上げを使用すると、既存unixepoch()+180の上限を最大1秒越える。両証跡の期限を切り捨てに修正（期限を延長しない）、架空試験で端数999msを強制し回帰する。固定の安全条件は不変。

## GEN154 — 通常BFFのtrusted shared mode結線候補
GEN153最終5/5 CI成功。既存APP_NATIVE_SHARED_ROLE_ENABLEDがtrueのときだけ、通常BFFとsessionBoundDbの信頼済みアダプタへ共有認可を伝播。開発者業務機能フラグは旧登録/旧PIN/旧masterとは分離し、混在や不正なprivate DO binding/LIFF設定は拒否。共有6 APIを通常routerから呼出可能にし、旧4認証APIは404、旧LINE切替関数はshared flag時拒否。初期設定未完は既存本人認証・共有制御・logout・必要最小限のsession表示以外の業務APIと直接HTMLを503で拒否、通常業務batchにready fence、設定batchは既存厳格fresh session/CSRF/credential/ready guard維持。既存role文字列はUI互換のためadmin表示（developerAvailable別）、sharedRoleAvailable/Configuredを追加。旧フラグの環境・本番・Secrets/LINE設定は未変更。実際のLINE webhook/rich menuの共有モード伝播、退役済みWorkerアクセス証明、初期設定UI/長期セッション再認証、全導線・独立評価・実CPU/Free/検証配備は未完。未設定を模擬したHTTP拒否テストは架空SQLiteのreadiness fault injectionであり実配備ではない。

GEN154初回CIで旧PINモードの直接参照がraw D1 adapterへ変わり当番overrideが失われる回帰を検出。直接SQL参照はserver configからshared/旧PIN/通常の3値を明示し、既存sessionBoundDb伝播は維持。新fixtureの変数名衝突も修正。旧モード既存実装・テストを緩めない。

GEN154再検証で旧本番生成器の厳密source anchorがconfig拡張を拒否した。生成器の完全一致anchorを新しいconfig構造へ更新し、既存本番生成物にはAPP_NATIVE_SHARED_ROLE_ENABLED=trueを必ず拒否する追加guardを挿入、初期設定生成物も同じ。既存本番の限定承認/初期設定/配備guardを維持。新方式の本番有効化は別途承認済み移行packageのみ。

GEN154再補正：本番初期設定のOIDC生成器も通常routerの厳密guardを置換しているため、追加shared dispatchを含む完全一致anchorへ更新。owner専用初期設定生成物から共有dispatchを除去し、既存productionSessionAdmissionを維持。初期設定専用予算/認証/本番拒否は変更しない。

## GEN155 — 共通権限切替・初回設定・PIN管理の画面候補
GEN154全CI5/5成功。既存LIFF exchangeを再利用し、固定entry=sharedRoleから本人認証済み専用ページへ遷移する候補。shared flag/準備整合/LIFF session/有効本人のみHTML許可、query禁止・CSP/no-store。現権限、空欄初期選択、4権限切替開始/確認、初回設定、通常PIN表示/変更(master必須)を一画面にまとめ、共通色/上部メッセージ/右上閉じるを踏襲する候補。秘密/署名要求はURLやstorage/logに保持せず、送信前/非表示時クリア、結果不明は再送せず読み取りによる状態確認へ。HTTP/DOM模擬回帰を追加、実ブラウザ/独立UX評価は未実施。外側Worker allowlist/LINE返信・rich menu・既存開発者メニューからの導線・実配備は未結合。新方式は未公開、本番/旧運用保護維持。

## GEN156 — 共通Sky画面・LINE起動コマンド候補
GEN155全CI5/5成功。ユーザー追加確定7451769571：公式LINEに「権限切替」（4文字）→専用LIFFリンク→本人認証→画面内認証、旧トーク内認証無効。旧権限指定コマンドも新画面案内候補。全体レイアウトテーマ必須（2026-12-06追加指示）。既存Sky CSS/権限アイコンaccess/共通一時通知処理を再利用し、右上更新・閉じる、上部統一メッセージ、中立案内/実処理中/成功/注意/失敗の意味分離、保存成功後の再読込失敗を別表示。LINE返信候補は有効登録者、固定LIFF、準備整合、厳密コマンドのみ、秘密・権限変更なし。外Worker/直Webhook/cronは共有modeを明示拒否し未完成の外部経路を開かない。次は署名済Webhookの結線・リッチメニュー・既存アプリ導線・外Worker allowlistを一括整合し、旧本番guard維持、架空Webhookと実ブラウザ検証、独立評価・Free/配備ゲート。実環境変更なし。

## GEN157 — LINE署名検証済み起動・既存メニュー結合候補
GEN156全CI5/5成功。検証候補の外Workerは既存origin/marker/ready世代/会員/LINE・専用DO設定・旧3flagなし・保全準備を必須にし、専用HTMLと6APIをallowlist。署名・宛先・個人イベントを検証後だけ固定LIFF返信を実行し、未設定時は通常のLINE業務/グループ/メニュー操作を止める。旧トーク認証無効。共有DBモードをLINEとメニュー同期へ伝播し、同期前にreadiness/権限を再確認、切替確定後本人session再確認済み時だけ既存queueを利用。未設定LIFFは共有画面へ。旧本番生成器は外Worker・Webhook・BFF共有flag拒否、cronは引き続き停止。架空署名Webhook・固定リンク・重複/秘密/署名異常回帰を追加。現実のLINE・DO・D1・配備変更なし。残：全業務/通知/cronの共有認可監査、既存menu内導線、初回setupの閉じる/更新UX・実ブラウザ、独立評価、Free/安全ゲート・検証配備。

GEN157初回CI：署名Webhook回帰成功、既存本番normal生成器のsetupOnly→devEnabled間の切除にshared宣言が含まれhealthが503。宣言を保持されるdevEnabled以降に移動し既存本番guardは維持。外側Workerのhealth/LINE署名返信/旧API拒否の架空検査も追加。最終CIで確認する。

## GEN158 — 専用画面の閉じる・開発者設定導線・実ブラウザ回帰候補
GEN157全CI5/5成功。開発者メニューの従来パスフレーズ入口に対応する共有設定入口を共有modeかつ現開発者のみ表示。登録済み全員の正式起動は既存承認のLINE「権限切替」を維持。初回設定前は大会等の別entryを先に処理せず共有画面へ。閉じるは秘密入力画面から分離したSDK shellでLINEトークへ戻す候補（外部ブラウザは閉じる案内）。非表示中の非同期応答から署名要求/PINが復活しないようvisibility世代を検証、bfcache復帰時再照会。大会entry adapterのshared属性維持。既存Sky素材・権限・旧API保護を維持。実機/実配備未実施。定期処理・通知・実環境移行packageは後続。

GEN158ブラウザ追加：既存business-stage CIのChromium、生成済みSky CSS/スプライト/共通JSと同一CSPを用い、320/400/720/920 CSS px、ヘッダー同一行（400以上）、横溢れ、実アイコン、タイトル装飾、setup・切替・非表示秘密消去・結果不明再送なしを架空HTTPで確認する。実端末/実LINEではない。

## GEN159 — 定期業務・外部通知の共有認可接続候補
GEN158全CI5/5・実Chromium 320/400/720/920幅・Sky素材/操作回帰成功（47612952733 job145966659153）。Cronは既存時刻/独立承認flag/target/marker/setup世代を維持し、共有modeは専用binding/旧flag排他/会員/LINE/共有設定readyを追加、未設定は何も書かずskip、期限切れの旧通知fixtureは拒否。共有adapterを既存日程/欠席/通知/大会reward/メニュー定期処理へ渡し、通常の権限分離・既存残高/操作receipt/無料枠条件を変更しない。visitor/application/大会通知の共有readyを直接の外部送信入口でも確認。旧本番生成物はCron含め共有flag拒否維持。実Cron/実LINE/実DB変更なし。残：新DO/実schemaの隔離配備package・旧Worker退役/実使用量/独立評価/実環境確認。

## GEN160 — 実配備と分離した移行・Worker package候補
GEN159全CI5/5成功。既存検証Worker生成素材と最適化WebP、実Wrangler固定版を再利用し、SQLite DO export・private binding・new_sqlite_classes migration、対象revision一致/旧3flagなし/共有flag trueの起動fenceを追加するオフラインpackage。秘密は名前のみ、実DB ID/Tokenなし。D1はSQLiteから厳密なDDL定義を取得し、全schema preimage/postimage、5新表・旧2guard置換、旧登録の原子的投影、準備済bootstrap admin、旧行保存、再実行/中途失敗rollbackのbatch候補を架空DBで検証。現行通常配備器/実DB/実LINE/本番は変更しない。実対象schema・排他・旧Worker全経路停止と進行中処理drain・DO/Free実測・実移行器/安全なforward recovery・独立評価は未完。旧Workerに戻すだけではD1/DO状態は戻らないためmarker後は旧版復帰禁止。候補bundleと架空DB結果は配備許可ではない。

GEN160初回CI：専用package検証成功（47614015909 job145969912402、7,651,964 bytes/gzip4,028,001 bytes、実Wrangler dry-run・架空migration rollback/replay/旧行一致）。全体CI47614015889は共有画面のChromium CDP起動待ちで停止（以前のGEN158/159で画面成功済み）。実ブラウザ起動を新profile・CDP確認・診断・30秒×最大2起動に修正、画面操作の再試行やassert緩和なし。migrationの新trigger作成順も元SQLite順に保持。実Cloudflareのサイズ/CPU/利用枠・公開条件は未証明。

## GEN161 — 確定拒否の監査・秘密非記録
GEN160修正版CI全5/5成功（47614186457/469/461/536/526）。DOで試行予約した確定認証拒否と、通常PINを正しく認証しても最後の管理者保護で拒否した自己切替のみ、既存operation_auditに不変のdeveloper.shared_deniedを記録。本人fresh session/現権限・認証版の同一batch fence、HMAC receipt ID、固定action/旧新役割/版/理由のみ。秘密・署名nonce・LINE ID・ハッシュ原文は記録しない。未認証・不正入力/署名・再送/期限切れ・個人/全体ロック・通信不明では追加監査書込なし、DO予約上限内の最大1拒否行/試行。最後の管理者拒否は認証後に判定し、正しい通常PINのみlast_admin、誤認証はforbidden。監査書込失敗は業務変更なしのunavailable、再送なし。実環境の追加書込消費量・独立評価未測定。Cloudflare公式2026-09-04更新でFree含む非圧縮64MiB、圧縮制限廃止（https://developers.cloudflare.com/changelog/post/2026-09-04-increased-worker-size-limit/）。DO既定CPU30秒（https://developers.cloudflare.com/durable-objects/platform/limits/）。既存実bundleサイズは仕様内、実環境CPU/利用量とは別。実配備/実DB/本番未変更。

## GEN162 — 検証環境専用schema照合候補・継続予約方針
GEN161全CI5/5成功（47614795090/136/086/097/094）。既存stage schemaTextと確定追加schema、符号付き会計、領収書管理/復旧/任意添付、会計復旧、最終アクセス、大会entry current（存在/不在）を既存オフライン移行planで再現し、取得したschema-only inventoryの完全一致を必須とする検証専用plan候補。観測DDLを実行しない、本番marker・未知差分・重複・再実行拒否、架空保護行を確認。実stage観測・本番/実DB更新・独立評価未実施。ユーザー追加指示2026-12-06：1時間周期の自律予約は明示指示がない限り使用せず、必要な待機後のみ時刻指定単発予約。手動継続時は既存関連予約を停止/実行中確認して重複起動を防止。安全停止や共有利用枠回避目的の再起動禁止。既存周期予約停止済み。次はCI確認、実対象schema read-only観測と旧Worker停止/排他/Free証跡、既存承認範囲の安全な実配備器接続。未配備。

GEN162初回専用CI47615598064は検証stageの大会entry既存viewをinventory型から除外したため失敗。既存viewを厳密な同一schema照合対象へ追加（新規viewの作成/変更はmigration許可外のまま）、既存viewの改変拒否を追加。実DBへの書込なし。

## GEN163 — 検証環境の移行前read-only観測を既存実行器へ接続
GEN162最終CI全5/5成功。既存stage workflowのmain-only/初回dispatch/共有排他/Environment/最新main照合を保持したinspect-shared-roleを追加。専用既存stageのDB名/UUID・LINE/LIFF/既存全binding/secret名/cronを照合し、独立Analyticsの既存DDL70% gate、固定2 SELECT（schema inventory・準備/旧登録数上限/処理中/ロック集計）、D1読取メタデータ、前後active100%版を確認。GEN162計画の厳密schema照合に実観測を接続し、結果はdigest/集計/版/消費のみ、秘密・実会員行・生DDL非出力。欠測・対象不一致・版変更・失敗・繰返しを拒否。候補branchのoffline fixtureで回帰、実観測はmain統合・既存ゲート成立後の単回dispatchのみ。旧Worker停止は別工程：公式workers.dev/Version URLsは独立、Cron変更伝播最大15分/実行最大15分、HTTP継続は固定待ちのみでは証明不可。閉鎖・実行完了・旧版直接経路の証拠なしにDDL開始不可。参考 https://developers.cloudflare.com/workers/configuration/routing/workers-dev/ https://developers.cloudflare.com/workers/configuration/cron-triggers/ https://developers.cloudflare.com/workers/platform/limits/ 。実配備/実データ/本番変更なし。単発15:05予約は手動開始前に停止。

GEN163補正：既存main CLIのmodule.exports確定後にmainを起動し、読取専用moduleの循環requireで未初期化exportsを取得しない。明示要求ID SR-YYYYMMDD-識別子（UTC日付）を実行名に固定、main・当日・初回dispatch・既存actions:read・run履歴完全性・同一ID再実行・先行実行中をCF通信前に検証。GitHub履歴削除/結果不明/非原子的な履歴確認の限界を残し、既存共有排他を維持。実環境変更なし。

## GEN164 — 単回移行要求・結果不明の照合候補
GEN163最終CI5/5成功（47616724395/24456/24429/24427/24407）。既存stage planを再生成し観測digest/旧登録件数/lock/pendingを照合、同一DDL batch内でstage/ready/件数/lock/pendingと投影後の版・権限・正式資格・marker・config未設定・証跡なしを検証。D1 REST公式のstring paramsに合わせてCOUNT guardをCASTし、全bind stringで実SQLite試験。元のbody digestと件数を固定、ACK欠測/途中失敗は再送せず、固定2段read-only pre/postimage照合でも自動再送・旧版復帰・新方式有効化は許可しない。全HTTP503/cron no-opの無binding閉鎖artifactを架空実行し、配備/伝播/drain証明とは区別。公式 https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/ および https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/ 、実traffic比率はAnalytics遅延・samplingあり。実配備器の接続には対象/排他/旧版drain/Free/独立評価/承認の実証が必要。現接続にworkflow dispatch機能なし。実環境変更なし。

## GEN165 — 既存検証配備設定の厳密保全・単発予約の連鎖
GEN164全CI5/5成功。既存read-only inspectに旧全bindingの厳密照合済み設定から生成したbinding plan digest/件数を接続。旧3認証flagのみ除去、他の既存plain/D1設定を保持、秘密は元の厳密版IDからinherit（Cloudflare公式bindings_inherit=strict必須）、private SQLite DO class/migration、既存stage seedから環境固定・ドメイン分離した2新秘密を生成する候補。秘密値はログ・planに含めず、復旧時にpepper変更禁止。既存PDF assetsは固定配備器のassetConfig/完了tokenを再利用し、keep_bindings/keep_assetsで旧フラグや不明素材を暗黙継承しない。DO namespace/全binding/secret名の厳密readbackと混在拒否を回帰。候補metadataは実送信せず、旧版停止/drain・実quota・migration tag/namespace未作成証明・実配備器接続/実機・独立評価が残る。参照 https://developers.cloudflare.com/api/resources/workers/subresources/scripts/methods/update/ 。ユーザー追加指示：単発予約から開始した担当も実装/検証/保全後、必要な待機・後続があるなら適切な時刻の次回単発予約を設定、peekで有効/時刻/非周期を確認。手動指示・他担当との競合を照合、完了/不可欠ユーザー作業/解消不能制約で終了。過去15:18/15:26予約は新規実装・後続予約未実施、実効性未証明。定期予約禁止を維持。

GEN165自己レビュー補正：旧Worker active版の取得をsettings/secret/cron照合より前に移動し、schema読取後まで同版を確認。重複していた旧binding検査をplanStageBindingsに一本化。metadata作成時の固定追加binding形状を再確認し、digestを再計算した改変候補でも許可しない回帰。実環境未接続。


## GEN166 — 厳密版readbackと旧API継承の不整合修正（offline）
GEN165 HEAD ae7b8f717209c5625a24872c6e02c0c1f07da84b の全CI5/5を再取得。公式Workers API更新により旧scripts upload/versionsはinherit version_idのUUIDを拒否（10057）、strictでもlatestしか許容しないことを確認。閉鎖版後のlatest継承は秘密設定を誤るため禁止。版ID指定を認めるWorkers JSON version APIへ候補contractを限定しdeploy=falseを明示。beta endpointでstrict queryの公式記載がないため実継承失敗時の拒否、認可、observability設定/実値、固定素材、対象、migration状態を実証するまでは接続しない。閉鎖版のversion GET include=modulesに対する完全一致の候補検査（単一main module bytes、bindingなし、assetsなし、named export/DO migrationなし、期待ID）と改変/欠落拒否回帰を追加。版一致は全経路停止/実行中drain証明ではなく常にdeploymentAllowed=false/drainProven=false。実環境未接続、既存main/本番/LINE/D1/Secretsは不変。参照 https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/versions/methods/create/ https://developers.cloudflare.com/api/resources/workers/subresources/beta/subresources/workers/subresources/versions/methods/create/ https://developers.cloudflare.com/api/resources/workers/subresources/beta/subresources/workers/subresources/versions/methods/get/ 。残：全経路閉鎖・旧実行drain/既存実配備器との結線、quota、独立評価、検証配備、実機。本世代CIは別途確認。


## GEN167 — JSON版作成要求の組み立て・素材保全・非公開版readback（offline）
GEN166 HEAD 86a8178b792e979de14e902c7da4a3bdb951f0a4 全CI5/5成功（47620300547/528/520/517/541）。公式beta version APIのJSON schemaを再照合し、D1は必須database_id、旧multipartのassets.config._headersは独立したtext/plainの_headers moduleへ変換。既存PDFヘッダーをbyte単位で保全し、既存asset upload token/配備configを再利用する候補。stage固定bundle/版/bytes/digest/DO migration/preview無効設定を検査し、deploy=falseの固定JSON要求（main moduleと_headersのみ）を生成、未配備版の正確なID/両module digest/全binding metadata/PDF設定/新DO migration・未作成namespace・version URLs空を検査。secret値の確認・実経路停止・drain・実配備許可とは区別し、候補は常にfalse。bodyは秘密値を含むためログ/保全禁止、保全対象は実ソース差分のみ。架空fixtureの改変/欠落/公開URL/DO既存namespace拒否を追加。実API未接続、betaの返却形状/継承の厳密動作・observability・全経路/旧実行drain・quota・既存配備器・独立評価・検証配備は未完。公式 https://developers.cloudflare.com/api/resources/workers/subresources/beta/subresources/workers/subresources/versions/methods/create/ https://developers.cloudflare.com/api/resources/workers/subresources/beta/subresources/workers/subresources/versions/methods/get/ 。本世代CI別判定。本番/実データ/LINE/Secrets不変。


## GEN168 — 不変Worker ID・配備前参照観測、単発相対時間予約
GEN167全CI5/5成功（47620802800/02763/02688/02709/02704）。公式beta APIはWorker名でなく不変IDを返すため、既存stage inspectに固定アカウントの全Worker一覧（単一page100、完全性/重複/対象名・origin確認）と前後ID・参照数・Version URL・observability照合を結線。対象IDをbinding plan digestと版作成要求/期待証跡へ拘束し、名前代用/改変/ページ欠落/異なる対象/参照欠測/途中変更を拒否する回帰を追加。対象以外の一覧情報は出力しない。参照数は停止判断ではなく観測のみ。旧全経路停止、実行中drain、beta継承/実環境接続、独立評価、実配備は未証明。HTTP durationに固定上限なし、Version URLsはworkers.devとは独立。固定時間のみをdrain証明にしない。参考 https://developers.cloudflare.com/api/resources/workers/subresources/beta/subresources/workers/methods/list/ https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/ https://developers.cloudflare.com/workers/platform/limits/ 。本番・実データ・外部操作なし。ユーザー最新承認：後続予約は設定時点から原則10分後など相対時間の単発、サービス制限を遵守し、予約から起動する担当も必要なら次回予約を設定して同ルールを指示に継承する。詳細はDEVELOPMENT_CONTINUITY_POLICY.md。旧予約は手動開始に伴い停止済み。本世代のCI・次回予約の実際の状態は別途確認。


## GEN169 — 旧版DO状態・外部参照の移行前照合
GEN168全CI5/5成功（47621604836/754/748/854/834）。既存read-only inspectへ厳密active versionのbeta GET（module取得なし）、対象accountのDO namespace全一覧（上限100・欠測/部分拒否）をD1観測前後に追加。旧版ID/全binding/URL形状・migration tagなし・DO binding/exports/migrationsなし・対象script namespaceなしを確認、外部service/domain/queue/DO/dispatch参照が存在する場合は開始前拒否。既存の他Worker namespaceは変更しない。異常版、旧tag、残存namespace、途中作成、欠測、外部参照の架空回帰を追加、結果は対象集計のみ。公式 https://developers.cloudflare.com/api/resources/durable_objects/subresources/namespaces/methods/list/ https://developers.cloudflare.com/api/resources/workers/subresources/beta/subresources/workers/subresources/versions/methods/get/ 。Cloudflare公式HTTP wall time無制限、runtime更新の20分graceは通常deployの終了保証ではない（https://developers.cloudflare.com/workers/platform/limits/）。またDO lifecycle変更は単なるversions uploadで適用できない（https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/）、beta JSONのdeploy時適用仕様と実環境での動作は区別。旧全経路/drainは依然未証明。旧処理の無計測状態に後付けのタイマーやカウンタだけで終了保証は不可。以後は安全な代替移行設計（旧処理の書込/外部副作用を資源側で確実に遮断できるか、または既存承認外の隔離検証環境が必要か）を優先し、小規模候補追加の無限反復禁止。実環境変更・権限変更・本番・実データなし、独立評価/配備未実施。GEN169 CI別判定。


## GEN170 — 旧実行の資源遮断の限界・代替移行判定
GEN169全CI5/5成功（47622212412/439/466/409/426）、main a6306b0c78af7a5d0ba35cbb4fc461e4e8b49357・PR972旧HEAD e2d8a0dc49592f987a7c8ca3b0dc622a112a4575 照合。旧mainのline-messaging.mjsの訪問者通知 token取得→送信ブロックと候補legacy経路の同ブロックの完全一致を確認。旧権限認可は保全旧行から許可を返す。D1 read/write fenceや秘密を持たない閉鎖版だけでは、既に開始された旧処理の外部副作用を取り消せない。実stage schema・実移行batch・旧互換認可・実通知関数に対し、架空token取得中に移行し、旧DBの追加参照を全面拒否しても架空pushが行われる負の回帰を追加。ネットワーク送信なし、実LINE/実会員なし。これは旧実行の実際の残存を観測したものではなく、旧経路排他を省略できない実装上の反例。CI別確認。
代替案：A) 既存検証資源のin-place移行は、Cloudflareが旧実行・予約済み外部副作用終了を対象版単位で保証する証拠、または全資源を安全に隔離する承認済み手段が得られるまでNo-Go。旧DBの権限行削除・秘密再発行・LINE設定変更等で無断回避しない。B) 独立した検証専用Worker/D1/private DOに新方式を直接初期化し、架空の利用者・残高・専用秘密・外部送信stubだけで検証する。既存環境のDB/secret/LINE/Drive/cron/routeを一切継承しない。新規資源作成、費用、実LINE用の別テスト環境構成は個別承認・quota/NO_DATA・排他・配備先照合が必要。既存検証を残したまま、新方式の実環境認証/CPU/DO/画面評価を先行できる。ただし本番切替の安全性を証明するものではない。既存承認範囲でこれ以上のin-place実配備を進められない場合は、隔離検証の承認を具体的に求め、同種の候補や予約の無限反復を避ける。既存のPR971保留・本番Version5/60表・旧47 GAS_ONLY・実データ・初期登録・LINE保護は維持。


## GEN172 — 隔離検証環境承認・新規空DB構築候補
承認 #517 comment7453754223。GEN170 CI5/5再取得。既存DBを一切読まず、review済みstageReferenceと共通権限DDLをメモリSQLiteで再構成。固定架空管理者・会員各1名・0円残高・初期設定監査のみ追加、静的seedの件数allowlist、旧stage markerを除去し独立markerとrevisionへ置換。空DBからの完全schema/data replay、FK/integrity検査、既存DB/再実行拒否を専用offline CIへ接続。新規資源名候補 zenryoku-smash-shared-role-isolated / 同-d1。まだ実CF API/資源作成/実secret/実配備なし。次は private worker/DO・模擬本人認証（実LINE無効・外部fetch遮断）・実対象/無料枠/排他・実行手段の成立、独立品質評価。既存環境/本番/実データ/LINE/Secrets・in-place No-Goを維持。候補DDLをそのまま実D1へ送信しない。CI結果別確認。相対単発予約連鎖ルール維持。


## GEN173 — 隔離初期化順序の修正
GEN172 CI4/5、専用47623710552 job146000296931でP39_UNSAFE_INITIAL_ADMIN。一般会員が初期管理者確定より先に登録されていた。既存triggerを変更せず、初期管理者1名→admin_ready/監査→0円残高/ready/監査→一般会員の順序へ修正。空DB replayも静的既定値のみをtrigger作成前に挿入し、架空業務行は全trigger有効後に同じseed操作を実行する。一般会員の先行挿入時の全batch rollback、初期残高/監査の変更拒否を回帰追加。実環境未変更、CI未確定。隔離Worker/DO・模擬認証/外部遮断は次工程。承認7453754223および単発予約連鎖を維持。


## GEN174 — 隔離専用private BFF・架空本人認証候補
GEN173 全CI5/5再取得。承認7453754223。専用.invalid origin、固定revision、独立gate/auth/audit/service/pepperの完全binding allowlist、専用DB markerと固定架空2名・旧marker不存在を毎回検査するprivate handlerを追加。通常BFFのLIFF challenge/exchange/session/共有権限6 APIを再利用、LINEの3本人証明endpointのみ固定架空2名に対するメモリ内stub、それ以外拒否、実fetch/通常route/通知/cronを接続しない。専用CIで実BFFと架空SQLite/DO mockのchallenge交換、別本人/CSRF/不正gate・誤binding/旧marker拒否、setup/切替/再送拒否を検証予定。実DO export/ローカルworkerd統合・private bundle/実配備器/無料枠・対象・排他/独立評価は残る。実Cloudflare資源・既存環境・本番・LINE・Secrets未変更、in-place No-Go維持。UI実機確認は未可。


## GEN175 — 隔離専用bundleと実SQLite DO/local D1ランタイム統合候補
GEN174全CI5/5再取得（47624596989/993/985/992/978）。承認7453754223。既存固定Wranglerで隔離private BFFと実SharedCredentialObjectCandidateを単一bundleにdry-run。workers.dev/preview無効、dummy D1、専用SQLite DO migration tag、secret値を含まない設定。Miniflare（既存固定Wrangler依存）のlocal workerd/D1/SQLite DOへ実bundleとGEN173の空DB fixtureを接続する回帰を追加。localhost限定・global outbound拒否、空DB/不正gate/LINE/領収書経路拒否、実BFFの模擬本人認証→setup→自己切替→別人/再送拒否→5回誤認証lock→ランタイム再起動後もlockと権限維持、残高/拒否監査/外部通信0を検証予定。CI未確定。参考 https://github.com/cloudflare/workers-sdk/blob/main/packages/miniflare/README.md 。実CF・実DO namespace/D1/Worker作成、配備、独立評価、実機は未実施。既存環境/本番/LINE/Secrets/in-place No-Go維持。次：CI結果、必要修正、独立評価と隔離実行器・共有quota/排他/対象確認、既存承認内の実配備。予約連鎖ルール維持。


## GEN176 — Miniflare v5 統合起動設定修正
GEN175 CI4/5、専用47625259920失敗。job146005174470のログでGEN174 mock DO、GEN172 fixture、GEN143実DO単体は成功、GEN175 Miniflare constructor ERR_VALIDATION（旧flat options）で未起動と確認。固定Wrangler 4.166.0同梱Miniflareの公式v4-convert.ts/CHANGELOGに基づきconvertV4MiniflareOptions、resourcePersistencePath、専用upstream/registry無効/CF metadata無取得へ修正。変換後の単一module bytes、D1型、SQLite DO storage、外部遮断handler、永続rootをassert。既存の認証/lock/restart/監査/残高テストは緩めない。新CI未確定、実CF資源・既存環境・本番未変更。次はCI不備修正または独立品質評価・隔離実配備機構/実行能力/無料枠/非公開条件へ進む。承認7453754223継続、in-place No-Go維持。


## GEN177 — 隔離環境の新規資源作成契約
GEN176 全CI5/5成功、専用47625999072。既存承認7453754223維持。公式 beta Create Worker は名前・subdomain.enabled=false/previews_enabled=false・observability/logpush停止を作成時に指定可能。D1 createも新規名のみ。immutable ID/完全inventory/名前重複拒否/新規応答の外部参照ゼロ・未配備・非公開確認、fresh 70% quotaから固定50k reads/2k writes候補余裕を確保する純粋request builderを追加。既存名なら再送せずreconcile。実API/plan/排他/全inventory取得・独立GET・空schema・private invocationは未証明、deploymentAllowed=false。既存の専用workflow/権限に隔離用実行手段を安全に接続可能か確認し、秘密/本番/費用/既存環境保護を維持。新規API利用可否未確認のまま本番権限や旧runで代替しない。独立QA未実施。CI結果は別確認。公式 https://developers.cloudflare.com/api/resources/workers/subresources/beta/subresources/workers/methods/create/ および https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/create/ 。


## GEN179 — 実配備権限・読取接続
GEN177全CI5/5、17:21自動予約は実行済だが開発不能・連鎖なし。ユーザーは移行優先、必要権限の作業指示を希望。新規作成専用の短期account token（Workers Scripts Write/Workers Admin相当、D1 Write、Account Analytics Read。必要ならBilling Read）を既存tokenと分離し、対象accountのみ。チャットやrepoに値を記録しない。専用GitHub Environment/secret候補 ZS_ISOLATED_PROVISION_TOKEN、account var ZS_ISOLATED_ACCOUNT_ID。既存トークン変更なし。読取接続スクリプトは実GET inventoryの厳密page、既存quota GraphQL、衝突、NO_DATA拒否、固定診断のみ。成功しても作成権限・Free plan・共有排他・配備許可を証明しない。専用CIへ接続。実行経路未確立、既存main deploy triggerや旧安全停止を迂回しない。次は隔離専用の認証済み実行経路を確立し、読取検証・独立QA、正式な作成/初期化/配備・private invocationを接続。実資源未作成、本番変更なし。


## GEN182 — 専用読取接続結果とmain追従
ユーザーが専用Environment設定とmain制限を完了、PR973 main統合54e6ea96。実run47632999387 offline成功、read-only job146029646567 は ISOLATED_PREFLIGHT_RESPONSE で停止（認証・無料枠の完全確認未成立、具体形状未特定）。PR974のendpoint別固定診断・独立D1/quota読取の修正CI2/2成功、main635bf4150c73f4d846a90c9f6f64324f71170efdへ統合。mainからの4ファイル差分のみ取り込み、重複したpreflight/testはmain正本を使用し、専用CI維持。次はmainで新規dispatchを1回実行（既存run再実行禁止）、固定診断でAPI契約・quota確認。実資源未作成、既存環境/本番変更なし。PR972はdraft維持。


## GEN184 — 隔離資源作成成功、固定IDの初期化候補
作成証跡 #517 comment7455512445 / run47635757300 job146038463770、main8d9acd3fecfab6ddff8ac07c9cb340a196c57b50。新規Worker 5d5a776ed15e45bdbff8d7c4ad6d5ca7、D1 d8155e91-46bc-4399-9a40-4a4b01065df8。Free本人確認・D1 62/5、Worker推計10、非公開・ID独立GET成功。空schema未確認、再作成不可。初期化候補は作成済みの固定IDに限定し、空schema/metadata/非公開/最新main・fresh quotaを再確認。fixtureをREST文字列paramに変換（nullは固定INSERTのNULLリテラル）、メモリreplay、全schemaとfixture件数/保護条件を検証。単回batch、結果不明は再送禁止。実行CLI/workflowは未接続、本番/既存環境変更なし。mainのGEN183差分を追従。独立品質評価未実施。
