# 第111工程：架空初期登録Writerの監査/receipt/witness破損をcommit前に拒否

起点：2026/11/23、第110工程[PR #468](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/468)の検証main `97969990377f36536f5ed6d5ac25caf816b4f61e`、[Issue #469](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/469)。

## 目的

第110工程は独立したREAD ONLY結果照合器であり、第109工程の架空Writerを直接呼んだ場合には自動的に実行されない。特にPhase109 Writerは以前、原操作ID・監査レコードがあるもののp109 admin/opening witness・receiptが欠落したとき、部分的な整合性だけで旧commitの再照合を成功扱いする危険があった。

**修正する仕様**は「現在の架空writerの安全性検査を強化し、過去にcommitした結果の破損・欠損なら再送/新規commitを拒否」すること。**維持する仕様**は初回0→1→2、認証/CSRF/roleの条件、明示日付/非負整数円0、同一opId+intent HMACのみ再照合、8競合1勝、全面rollback/監査、既存47業務API GAS_ONLY、会計・退会・25日ルール。実管理者/実残高/実Cloudflare D1/API/LINE/既存GASは不変更。

## 差分

既存[Phase109 SQLite writer候補](../d1-staging/phase109/atomic-setup-writer-offline.py)の同じ`BEGIN IMMEDIATE`トランザクション内、元operationId照合・generation更新の**前**に `_verify_existing_artifacts` を追加した。全操作履歴とreceipt数/順番、対象・owner/世代・結果、p109 admin/opening witness、openingの実日付と整数円、receipt HMAC、setup revisionを検査し、異常なら`OfflineNoGo`でrollbackする。Phase110を別コネクションで先に呼ぶTOCTOU型の実装は避けた。

[新しい破損注入回帰](../tests/check-d1-phase111-writer-audit-integrity.py)はstage1/stage2架空DBから欠損receipt・欠損business witness・日付/金額改竄・owner/操作ID/監査異常・HMAC/履歴完全性・世代不整合を作って旧管理者/初期残高の再送がともに拒否され、拒否時DB不変、正常時旧operationId再送成功を検証する。[GitHub-only CI](../.github/workflows/d1-phase111-offline-writer-audit.yml)はPhase109/110/108と既存旧回帰を再検査。

## 未実証と本番停止条件

**完全架空のPython tempfile SQLite限定**。本物のD1 native`batch()`/CAS・LINE署名付きWeb OIDC nonce/PKCE・Secure HttpOnly Cookie/CSRF・正規会員/金額・実管理者・25日Cron・バックアップ/復元・端末実機・本番は未実装または別承認。新候補は既存Worker/LIFF/Pages業務UIにimportせず、実業務47 APIはGAS_ONLY。旧Sheets/Form→D1データ移送禁止・0。既存2 D1/業務Worker/GAS/LINE/LIFF/Secretsは不変更。退役Phase95〜99 live Cloudflare workflow再実行禁止。保護PR #42/#96/#100/#102、親Issue #219/#227/#419は維持。

