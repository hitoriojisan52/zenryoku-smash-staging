# 第68工程：承認Aでも添付intent・不可変履歴と会計FKを壊さない削除前READ ONLY照合

2026/11/22。第67工程統合main `78da1373a89d1f5f7f9e3c7cd81cbaf8bd1abec9`、[Issue #348](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/348)。[Issue #341=A確定仕様](D1_APPROVED_DELETED_PRACTICE_ARCHIVE_POLICY.md)の範囲内で**既存の外部添付状態と参照整合性の調査だけ**を行う。実D1/Cloudflare Worker/GAS/LINE/LIFF/Google Drive/旧Sheets/Form/本番に反映しない。

## 現在の架空Phase63で確認すべき危険

- `p63_receipt_intent.ledger_row_id` は現行架空 `p62_ledger.row_id` への外部キー。`p63_receipt_event.op_id` と `p63_receipt_replaced.op_id` はintentを参照し、イベント・置換履歴には更新/削除禁止トリガーがある。
- Phase63 `pending` / `observed` は外部保存結果不明やD1未確定の可能性がある。`attached` でも元ledgerの物理削除を行うとFK失敗・履歴欠落・過去の証拠孤立につながる。**A承認はトリガーを落とす/foreign_keysをOFFにする/履歴を消す権限ではない**。
- 新第67工程が安全許可するのは、単純な参照IDについて**架空の独立Drive read-only真正検証・immutable custody**を満たす限定経路。Phase63 intent保持済みの行はあえてfail-closedにしている。

## 今回の成果（実装とデータ変更は完全架空）

- `d1-staging/phase68/fictional_receipt_dependency_preflight.py`：現在認証済みの現役管理者だけが、対象日程のintent数・イベント数・置換履歴数・prepared/retained履歴・外部参照shadow数を、単一read transaction内で照合。通常画面/公開URLへファイル名、参照ID、管理者本人情報、bytesを出さない。**deleteReadyは常にfalse**。
- 別の一時SQLiteで模擬した外部Driveについて、`attached`であってもparent/ACL/hash/bytesが一致しない場合は`HOLD_UNKNOWN_EXTERNAL`、一致してもimmutability+FKが残るなら`HOLD_IMMUTABLE_DEPENDENCIES`。単純参照も `REVIEW_SIMPLE_REFERENCE_SEPARATELY` にとどめ、Phase68のread-only調査が削除許可として使われないようにする。
- `tests/check-d1-phase68-receipt-intent-readonly-offline.py`：実Phase63架空 `prepare → fake_drive_create → observe → finalize` を通した各状態の再現、イベント削除拒否・元ledger FK・置換証拠不変・外部ACL改変・管理者降格/一般会員拒否、Phase67の削除禁止維持。実ファイルなし。第67〜59、現47 GAS_ONLY/会計/退会を専用CIで回帰。

## 将来の本格的な解決（実装・仕様決定はまだ行わない）

**方式は今後の専用schema設計・業務互換レビューが必要。** 検討候補は、(1) 最終アプリ用スキーマで添付intent/immutable監査・旧参照先をアーカイブ側へ安全に紐付けてから、業務日程と会計を一括非公開/削除する方式、(2) 会計の有効行と削除用の非公開履歴を明確に区分し、残高/検索/確定順から非公開行を完全に除外する方式。元Phase63の外部キーやimmutable履歴を強制回避せず、見た目だけ非公開にして会計に残す擬似削除も業務仕様確認なしに採らない。

**本番に向けた未解決**：実Drive APIでの真正受領/長期保全・親ACLの変化と障害復旧、PII/管理者READ ONLY監査・暗号化/バックアップ/RPO/RTO、業務API/Workerでの現権限/セッション、47 GAS_ONLYの切替、実Cloudflare D1 native一貫性、実ブラウザー/LINE認証、検証用実データ/本番。旧Sheets/Formは新D1へ移行0件。

## 停止・統合条件

今回のREAD ONLY専用PRはテストと文書しか変更しない。PRの専用CI/D1契約/仕様優先/開発継続が通った場合だけ検証mainへ統合。Pages配信は架空検証ファイルのソース配信であって実D1/実Worker稼働の証拠ではない。後続の添付履歴を含む本当の削除設計に入る際は、確定済み会計・残高/試合/出欠/退会/監査を先に保護する。
