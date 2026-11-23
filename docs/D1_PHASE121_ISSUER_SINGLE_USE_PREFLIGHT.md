# D1 第121工程：架空issuer証拠の単回消費と v2 auth/監査の原子的境界

2026/11/23。起点：main `884a48731386a0a2ea3dadc5e949fc528016613c`、[Issue #504](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/504)、[第120確定](D1_PHASE120_TRUSTED_SNAPSHOT_PREFLIGHT.md)、[引継ぎ§309](SESSION_HANDOFF.md)。

**完全架空SQLite専用・外部接続0。実LINE、本人認証・Cookie/CSRF発行、Cloudflare native D1、実データ・本番への権限を付与しない。**

## 第120からの前進（今工程で変更するもの）

第120のserver-trusted辞書／HMAC鍵が単に内部引数で渡されるだけでは、現実の本人認証済みissuerから発行した「操作単位の再認証証拠の単回消費」が保証されない。新[Phase121架空issuer](../d1-staging/phase121/issuer-once-only-offline.py)と[未適用隔離SQL](../d1-staging/phase121/isolated-once-issuer-overlay.sql)で、**発行と消費を明確に区別**する。

1. **発行（まだ業務変更しない）**：架空の別issuerが、client `operation/operationId/payload` の厳格3項目、現role/epoch/session+browser/CSRF、5分以内の架空再認証とp116/p119全歴史を一つのSQLite snapshotで確認し、最大120秒の短期ticketを`p121_issuer_tickets`に登録。issue自体は別トランザクションだが、業務確定の事実ではない。ticketの`operationId`はUNIQUE、raw tokenはDBに保存しない（SHA-256ハッシュのみ保存）。このテストの固定tokenは**実サービスのCSPRNGトークン生成には代替しない**。
2. **scope と署名**：架空の固定audience `SYN_P121_SETUP_BFF` と `https://setup.synthetic.invalid` のoriginを両方厳格照合。issuerの**別の架空HMAC鍵ring**で ticket hash／操作ID／payload MAC／subject/actor／session/browser/CSRF／role epoch／audience/origin／発行期限／kid を署名。新書込ではticket発行鍵が**今もactive**でないと拒否。過去に消費した証拠の検査では `verify_only` を許すが `revoked` は拒否。発行済ticketの改ざん、別操作・別内容・別本人・期限切れ・issuer鍵失効はNoGo。
3. **消費＋業務更新の単一tx**：clientは変わらず厳格3項目だけ、token/権限は架空server fixtureから引き渡すものとする。Phase121は`BEGIN IMMEDIATE`で全歴史p116 keyed audit・p119 barrier・issuer署名/current role/session/reauthを再検証し、`p121_issuer_tickets.consumed_at`を`WHERE consumed_at IS NULL`のCASで**1行だけ**更新。直後からp119既存SQL planを実行し、admin→昇格/旧session失効/新session・v2 commitment/receipt/seal/監査、opening→v2監査を含む**同一SQLite commit**。ticketの消費とp116 receiptは遅延FKでも連結する。消費失敗/0行UPDATE/途中例外ならticket消費も業務もrollback。再試行／新operationId作り直しはしない。
4. **結果不明のREAD ONLY**：厳密な**7テーブル**のみを`mode=ro + query_only + BEGIN`で一貫検査し、全過去issuer ticket署名・消費数、p116 v2 HMACとp119 barrier、現admin session/再認証、元operationId+元payloadのHMACが一致した場合のみ`committed`。それ以外`manual_review`。両応答とも`writeAllowed:false / retryAllowed:false`。昔のp117厳密5表reader、p120 6表用readerのallowlistを**緩めず**、新7表は第121専用で処理する。
5. **異常系**：[専用回帰](../tests/check-d1-phase121-issuer-once-offline.py)で不正client追加フィールド、無効な発行者・session/role epoch/CSRF/再認証・wrong audience/origin、チケット期限・重複・鍵ローテーション・署名改竄/監査欠損、消費直後＋p119全段faultの全rollback、triggerによる消費UPDATE0行、8並列同一ticket・異なる8ticketの各1勝を検証。[専用CI](../.github/workflows/d1-phase121-offline-issuer-once.yml)にPhase120〜108の回帰と47 GAS_ONLY/会計確定順・退会/25日/退役fixtureガードを含める。

## 検証の限定と未解消No-Go

- **架空issuerは真の本人認証ではない**：引数`trusted`・`issuer_ring`・`reauth_key`・fake tokenをPython fixtureが自前で与える。現実のLINE OIDC nonce/state/PKCE、Host-only Secure HttpOnly Cookie、CSRFの発行元、真のreauth、本人/role審査、鍵保護・シークレットの保管は実装・検証していない。**現コードを実Worker/BFF/APIや実LINE導線へコピーして公開しない**。
- **D1 native単一tx未実証**：SQLite `BEGIN IMMEDIATE`、`changes()` CHECK、`rowcount==1`、`DEFERRABLE` FKの挙動を Cloudflare native D1 `batch()`/CAS/外部発行セッションと同等と断言しない。Cloudflare D1での強整合読み取り、read replica/session bookmark、Time Travel/backup/restore、commit後応答消失やWorkersが中断した場合の原子性・cleanupは**実native環境で未検証**。
- **原文の保持と業務未実装**：p116は署名されたcommitment/receipt/sealを保持するが、過去の生管理者氏名は保持しない。実登録者氏名の活用・本人の初期管理者選定・初期繰越の日付/非負整数円（実画面保存）、正式会計/集金/試合APIのD1化は**未完成**。この架空fixtureで0円を使用しても実openingを決めたことにはならない。
- **既存正本/承認境界は不変**：旧Sheets/FormからのD1業務移行は**0件・禁止**。既存47業務APIはすべて`GAS_ONLY`、現行の収支計算・確定順・負残高・集金・退会・試合・25日処理は変更しない。元2実D1/業務Worker/GAS/LINE/LIFF/Secrets/ID/URL/実会員/管理者・残高・本番は一切変更しない。Phase95〜99の退役実Cloudflare fixture workflowを再実行せず、未統合保護PR #42/#96/#100/#102、実接続親Issues #219/#227/#419を維持する。

## 次工程候補

第122候補は、架空ticketの**発行トランザクションと消費トランザクションの間の失効・強整合性**、認証時/発行時/消費時の状態競合をより深く検証し、実native D1 `batch()` で必要な複数request/一致した版・セッションの条件を整理する。架空で到達できない真正issuer・鍵管理・実金額/UIは独立承認ゲートを明記し続ける。ユーザーが承認するまでは実Cloudflare/LINE/本番には接続しない。
