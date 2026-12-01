# 本番専用構成の準備（オフライン限定、2026-12-01）

承認: [#517 ユーザー実機4/4・構築準備](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7313803413)。CP95再利用。実環境作成/設定/反映/本人登録/実データ/切替は未承認。

- `scripts/app-native-production-target.cjs` は非秘密の対象識別情報だけを受け取る純粋な準備モジュール。実環境から確認した保護対象一覧と本番のAccount/DB UUID/Origin/LINE Login・Messaging/Full・Tall LIFF/領収書GAS・Driveの重複を拒否し、既存2 LINEチャネルを保護する。実在のIDを確認したわけではない。未取得や未照合の一覧は合格と扱わない。設定名は候補であり資源作成なし。
- 同一mainからWorker HTTP/Cronの完全一致origin/専用marker・専用revision、2 client transportのorigin、marker SQLを厳密な置換点で生成する。stage用の固定ガードと既存ソースは変更しない。変更点に不一致があれば生成拒否。stageの1000円/架空管理者初期化関数を本番候補から除去。既定exportは全fetch 503、scheduled拒否、候補の内部handlerもexportしない。大会関連の過去結果照会を含む公開を止める。本番大会機能は休止。これは配備可能な完成版ではない。候補は実サービスで使用禁止。
- `node tests/check-app-native-production-target.cjs`：架空manifest・実ソースから対象衝突/不正origin/旧LINE/欠測/ソース変更/初期条件/HTTPとCron閉鎖を検証する。既存stageテストの置換ではない。
- 空DB候補は既存の実SQLを順に適用し、本番marker、通常業務の表/trigger一覧、符号付き集金migration、外部キー、整合性、業務行0、非個人初期設定のみを架空SQLiteで照合する。大会entry schemaと旧カードcatalog seedは含めない（採用済みN/R更新・本番公開状態は別判定）。既存オフラインCIで実行し、実環境には接続しない。
- 本番初期化候補: 生成BFFも本番origin・revision・Login channel完全一致を要求。setup mode未指定は拒否、activeのみ既存OIDC本人/CSRF/単回登録・明示0円、recoveryは本人の読取照会のみ。実SQL・mock LINEで拒否/登録/結果不明を検証。既定Worker exportは閉鎖のまま。
- 次: 初期化候補CI確認・初期化専用Worker公開経路、非個人カタログ、LINE/LIFF・GAS/Driveの本番接続、検証専用権限や通知の境界、既存全導線/復旧、独立GitHub Environmentの明示承認・最新SHA・排他・無料枠と対象の実メタデータ照合を実装する。実本番を承認するまでは配備workflowを追加/起動しない。検証用資源への配備は#745 QUOTA_GUARD維持。
