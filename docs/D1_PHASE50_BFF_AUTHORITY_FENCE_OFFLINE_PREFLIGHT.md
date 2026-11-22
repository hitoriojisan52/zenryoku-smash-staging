# 第50工程：同一オリジンBFFの架空監査入口／現在権限と単一D1の失効fence

2026-11-22。起点main `9fd358c52d3f73cf990ece5c91d6d1fb7ed6ef37`、[引継ぎ§198](SESSION_HANDOFF.md)、第49工程 PR #286/#287、[子Issue #288](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/288)、親 #219/#227。

## 踏襲する確定仕様

- 新アプリの仕様を基準とするD1新規構築、旧Sheets/旧GoogleフォームからD1への実/架空データ移行**禁止**。既存47業務API GAS_ONLY、既存GAS/業務Worker/元2 D1/LINE/LIFF/Pagesと本番を保護する。
- 第45工程：同一HTTPS origin上の`__Host-` Cookie、固定Origin + CSRF、nonce/PKCE架空状態。第47工程：元操作IDの本人・actor/epoch結合とREAD ONLY再発見。第48工程：手動監査確認は業務ロック解除でも再書込み許可でもない。第49工程：同一DB内の現在権限revision・失効を監査確認CASに再照合し、イベント失敗時は全rollback。
- 第50工程は**本物のBFF実装やLINE本人認証の許可ではない**。新route、実Cookie、D1 binding、Cloudflareデプロイ、実会員/初期残高や本番反映なし。

## 架空BFF契約

実装候補：`d1-staging/phase50/bff-audit-fence-offline.mjs`。固定 `https://audit.fixture.invalid`（RFC予約ドメイン）以外では必ず初期化を拒否。ネットワークlistener/Worker fetchハンドラーなし。

1. 唯一の監査確認入口を`POST /api/audit/manual/acknowledge`として模擬。URLにquery/hashなし、`sec-fetch-site: same-origin`、完全一致Origin、適切な`__Host-` browser/session Cookie各1個、CSRFトークンとserver sessionのハッシュを照合。CORS追加なし、応答`no-store`。不明な入力フィールド、元operationId、金額、日付、任意他人のactorを拒否。
2. サーバー専用の`verifySession`（模擬）で未期限切れ・非失効本人/セッションを検査、`authorize`（模擬）で操作別の`bootstrap/admin` actor+epoch+revisionを検査。入力されたLINE IDやroleを信じない。Scope/binding/sessionはHMACで導出し、その値を原子的な台帳アダプターへ渡す。
3. **最終権限はモックJSの事前照合では決めない**。第49工程の同一DB権限行を参照する原子的条件付きUPDATEと監査イベントinsertが必要。候補インターフェイス`acknowledgeAtomic`は`changed=1,auditInserted=1`のときだけ成功。409/監査不整合/timeout/結果不明では未確定停止、元操作POSTを再送せず、ロック解除しない。更新直後のセッション失効が判明した場合も成功をクライアントへ開示しない。
4. `authorityBoundary='same-atomic-fixture'`と`atomicAuthorityFence=true`の注入は**架空テストの依存関係表明**であり、実D1が同一DBであることのセキュリティ証拠にならない。実権限原本がGASや別D1にある限り、同期先の失効タイミングのズレをSQLだけで防ぐことは不可能。実接続は必ずNo-Go。

## 脅威と評価境界

| 攻撃・異常 | 架空期待動作 |
| --- | --- |
| cross-site/same-site、偽Origin、欠落したSec-Fetch-Site、別host/route/query | 403/404、安全停止 |
| CSRF誤り、同一Cookie重複、session/Browser不一致、失効・期限切れ | 401/403、安全停止 |
| 元operationId、任意actor、金額・日付を含む余分な入力 | 400、安全停止 |
| 認可ロール降格、別DB権限projection、epoch/revision変更 | 403/409、安全停止 |
| DB内失効/監査rollback/同時確認、結果不明 | 409/503、成功と見なさず二重書込なし |
| 検証済み同じ本人+元case+元inspection | 監査メタ記録のみ、業務ロックは解除しない |

架空Node BFFとSQLite FILEは**別々の検証**。両者を実Cloudflare native上で組み合わせた一貫した原子的commitを実証していない。実HTTP、Cookie属性ブラウザー挙動、OIDC nonce/PKCEの実LINE交換、物理通信断、Worker分散、RPO/RTO/長期暗号化バックアップと鍵運用は未実施。

## 次のユーザー仕様判断（実接続前、無断変更しない）

- **案A（推奨、安全な単一原本）**：将来の新アプリD1を唯一の業務・権限正本とし、`members`/退会・ロールepochと監査/セッションfenceを同じD1原子トランザクション境界で更新する設計へ統一。現GAS_ONLYは切替承認まで維持する。新D1の権限データは実管理者承認後に新規登録（旧Sheetsからコピーしない）。実LINE/OIDCを開始する承認とは別。
- **案B（要追加安全設計）**：独立監査D1と別の権限原本を維持する。二系統の失効同期では一瞬の古い権限が残り得るため、**通常の即時監査許可はNo-Go**。保留キュー+人手承認や別の強整合性プロトコルの設計/承認が必要。遅延条件を決めない限り配備しない。
- **案C（最も保守的）**：手動監査確認のメタ書込を一旦停止し、READ ONLYの対象照会も元当事者のみ・失効時禁止。会員管理と認証基盤の権限原本が確定するまで後続に延期。

**推奨Aの構成を架空設計として検討することと、実システムの権限原本変更/実D1 binding/新LINE認証/管理者・開始残高設定/本番反映を承認することは別。** 管理者交代時の他人による監査閲覧・委譲は追加承認まで禁止する。

## 回帰・証跡

`tests/check-d1-phase50-bff-audit-offline.mjs` と専用Workflowは外部通信0でBFF request境界、失効中CAS、同時8件、応答喪失、前工程Phase49〜Phase45・Phase44・41・会計確定順・退会・試合/47 GAS_ONLYを検査する。GitHub CIや配信の成功は**実行結果の確認後にのみ**記録。未確認は未確認と明記する。
