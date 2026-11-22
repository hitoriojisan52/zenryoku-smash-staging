# 第73工程：管理者レビュー監査の連鎖整合性と架空HMAC・改ざんNo-Go（完全架空）

2026/11/22。起点検証main `c6a5a6c8e6be7d52b9d7ec584631a05e5e26ee24`、[Issue #363](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/363)。第72工程の不変 `p72_admin_review_event` に対し、過去の査読結果が継続した履歴として欠損・差替え・順序入替を検知できるかを**新しい架空層だけ**で調べる。Cloudflare native D1 migration・実Drive接続・本番反映ではない。

## 追加した架空連鎖モデル

- [第73専用の新設SQL](../d1-staging/phase73/fictional-review-hmac-chain.sql)：添付操作ID単位の `p73_review_head`（最後の順序・genesis MAC・最新MAC）と、各 `p72_admin_review_event` へのFKを持つ `p73_review_link`（seq、レビュー操作ID、元event rowid/SHA、前件MAC、リンクMAC）。既存Phase72のイベント、監査フィールド、DBトリガ、Phase69/70の安定anchor・Drive claimは**変更・削除しない**。link UPDATE/DELETE と head DELETEを拒否、headを単調に1だけ進めるCASをDBトリガで検査。
- [架空連鎖処理](../d1-staging/phase73/fictional_review_hmac_chain.py)：**new-app将来データ専用**で初回レビュー前に空のchain genesisを作り、第72工程のレビュー記録を**同一架空D1の `BEGIN IMMEDIATE` 内で**実行→元イベントを改変せずseq順のHMAC linkを新規挿入→head CAS→全履歴検証→commit。既存第72単独APIの取引境界はそのまま維持し、内部だけ `_existing_tx` により外側transaction参加可とした。監査記録が保存できない/リンクが保存できない/head更新に失敗したら**第72新イベントも第73新リンク/ヘッドも一緒にrollback**。
- `verify_chain_tx` は、元第72イベント全件の `rowid` 順と第73link連番が**1:1で一致**し、元event SHA・安全な許可false・genesis/前件MAC/各リンクMAC/head MACをすべて再計算。現在の管理者だけが `verify_current_admin_read_only` で件数と真正性判定をREAD ONLY確認。過去の管理者が降格/退会後でも当時のeventは保存するが、その旧管理者は現在の査読閲覧不可。外部ファイルの実体・参照ID・actor/LINE ID/PII・URL/生bytesや秘密鍵は公開結果へ返さない。
- **第72単独記録を持つ既存テスト履歴は自動で連鎖へ組み込まない**。headなしで第72イベントが存在する場合はfail closedし、後付けで「当初から署名済み」と断定しない。第73を経由せず新しい第72記録が追加されて連鎖件数とずれた場合も、READ ONLY照合/次のappendを拒否する（今回のプロトタイプは監査経路の唯一化を強制する本番APIではない）。
- 一度限りの外部claim、Phase70 pending/observed/attached、Phase69業務会計・日程削除/領収書参照preimageや第71の手動照合、現47業務API `GAS_ONLY`は不変更。**監査がいくら成功しても `upload_retry_authorized=false`, `deletion_authorized=false`, `automatic_resume_authorized=false`**。外部ストレージにファイルが見つからなくても自動POSTしない。

## 架空HMACの重要な限界

このコードにハードコードした `PHASE73-PUBLIC-TEST-KEY-NOT-DEPLOYABLE-20261122` は**公開テスト用定数で、秘密鍵ではない**。SHAしかない第72工程より「キー付きリンクの計算過程」をテストする目的だけであり、ソースもDBも自由に変更できる攻撃者・キーを知る攻撃者による再署名には耐えない。**本番の改ざん防止・管理者本人性・証拠の真正性は未実装**。

本番で必要な項目：実環境に展開しないキーの発行・ローテーション/失効・Secrets注入・鍵分離、チェーンheadの独立な署名証跡/外部WORM anchor、確定時刻と保存順、監査データ/PII暗号化・容量/保管期限のユーザー判断、復元後のhead照合/RPO/RTO、正規のCloudflare native transaction・同一オリジン本人/現在admin ACL、実Drive証拠・外部DriveとD1の二系統TOCTOU。これらはすべて別審査・別の事前承認を要する。旧Phase72履歴の「古い事実にあとから真正性を付与」は不可能。Phase73に旧データ変換経路を追加しない。

## 専用回帰と停止条件

[第73専用回帰](../tests/check-d1-phase73-review-hmac-chain-offline.py) と [CI](../.github/workflows/d1-phase73-review-chain-offline.yml)：2名現役管理者による複数査読/旧管理者降格、claim済み外部0件・外部ACL変化、同review ID8並列1新規7READ ONLY・別review ID8並列全独立記録、イベント/リンク/head改変、行欠損/rowid/連番不整合、署名されない直入力、事前存在のPhase72イベント拒否、リンク/監査/head保存失敗の全rollback、削除済み日程の参照/監査保持を確認。さらにPhase72〜59と既存47 GAS_ONLY・会計確定順・退会を回帰。

**No-Go：** 実D1/業務Worker/GAS/Google Drive/LINE・LIFF/元2実D1/実会員・管理者/初期残高/実機/本番変更なし。旧Sheets/Form→D1移行0、現47 API `GAS_ONLY`維持。ユーザー承認 #341=A（将来新D1業務preimage＋領収書参照IDをimmutable現管理者READ ONLY）、#333=A（Drive/ACL不変）、#318=B・#319=A、保護PR #42/#96/#100/#102、親Issue #219/#227を維持。

CI成功時のみ検証mainに統合し、Pages成功と実D1/Worker/Drive/LINE実機確認を混同しない。
