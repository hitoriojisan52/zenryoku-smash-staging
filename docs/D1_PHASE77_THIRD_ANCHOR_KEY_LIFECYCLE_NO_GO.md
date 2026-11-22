# 第77工程：第5独立架空アンカーによる二系統同時復元検知と鍵ライフサイクルNo-Go

基準：第76工程最終検証main `624ae74731b6b0477a626155a58101eae2879f7c`、[Issue #375](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/375) 。既存Phase75／76のモデルと確定仕様を保護。実サービス/Secrets/本番には接続しない。

## 完全架空モデルの狙い

- 第75で検出不能だったapp+WORMの**同じ古い世代への同時巻戻し**を、第5の独立架空SQLiteの「WORM head世代・公開fixture hash」照合で検出する**可能性のデモ**をする。アプリ、fake Drive、fake WORM、架空権限ストア、第5アンカーの5系統にatomic snapshotはない。
- 旧架空権限はPhase76の別subject・セッション/epoch/管理者fenceを必須とし、caller自称役割で迂回不能。新規の実認証/復元ルートは作らない。
- 鍵は**識別子/epoch/有効・退役/侵害フラグだけ**の架空台帳。発行・ローテーション時刻の順序、旧鍵の新時点への再利用、侵害済み鍵の検証失敗を確認する。鍵素材・実署名・KMS・Secrets・鍵保管者は存在しない。
- 第5アンカーが一致しても `HOLD_FAKE_ANCHOR_ALIGNED_BUT_NOT_TRUSTED`、旧世代復元なら `HOLD_APP_WORM_MAY_BOTH_BE_ROLLED_BACK`、失効鍵・改変・見失いは別々のHOLD。**絶対に実復旧GOにしない。**

## 本物の設計で未解決の事項

| 分野 | 本工程で確定しないこと |
| --- | --- |
| 独立性 | 第三の外部信頼根、運用主体・鍵保管者、非巻戻し保証、二人以上の承認 |
| 鍵 | 本物の署名/暗号鍵の発行・保管・更新・侵害時失効、旧記録の検証可能性 |
| 外部複合障害 | App / D1 / 外部WORM / Driveの読取・書込世代の一致、独立バックアップ、跨環境の原子性 |
| 業務復旧 | RPO/RTO、会計確定/退会/領収書と単回claim、結果不明操作の手動復旧条件 |
| PII・保持 | 領収書/日程削除preimageの閲覧主体、必要最小限保持、例外対応と正式な期限 |

**停止条件：** 完全架空アンカーや鍵epochが整合していても自動復元、claim解除、二度目POST、監査証拠・個人情報削除は全件false。本番や実D1/Worker/GAS、Drive/LINE/LIFF、実管理者/残高/Secrets、旧Sheets/Form→D1移送は禁止。既存47 API `GAS_ONLY`、確定 #341=A/#333=A/#318=B/#319=A、保護PR #42/#96/#100/#102と親Issue #219/#227を維持。

専用[オフライン回帰](../tests/check-d1-phase77-third-anchor-key-no-go-offline.py)と[GitHub Actions](../.github/workflows/d1-phase77-external-anchor-offline.yml) はPhase76〜59、会計確定順/退会/47 APIと合わせて評価する。GitHub Pages/CIは実Cloudflare/実LINEや災害復旧を保証しない。
