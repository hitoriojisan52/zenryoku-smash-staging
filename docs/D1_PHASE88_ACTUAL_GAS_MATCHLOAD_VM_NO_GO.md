# 第88工程：現GAS matchLoad_ 実関数の架空VM実行とD1候補との差分（READ ONLY / No-Go）

基準：2026/11/23 検証main `049c745867bc6babe26502f7916600215cbccfc6`、[Issue #407](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/407)、[第87工程の構造/UTF16診断](D1_PHASE87_ROW_UTF16_LINK_READONLY_NO_GO.md)。

## 直接実行する現GASの関数

`gas-staging/コード.gs` の変更せず抽出した `MATCH_SHEETS`、`matchRows_`、`matchHash_`、`matchFindSession_`、`MATCH_CHUNK_CHARS`、`MATCH_MAX_CHUNKS`、`matchLoad_` を、[架空Node VM](../d1-staging/phase88/actual-gas-matchload-offline.cjs)で実行する。GAS SDKの `Utilities.computeDigest(SHA_256)` だけ Node `crypto` の**符号付きバイト配列**へ置換し、`ss.getSheetByName/getLastRow/getRange/getValues` だけ架空配列で代替する。既存業務GAS自体のコードに変更はない。

- 旧`試合版管理`は通常9列、旧7列の単一行も**現 matchLoad_ が許容**。旧7列を理由なく拒否したり自動変換・上書きしない。
- 有効`activeRevisionId`の版がない、総チャンク数1〜30の制約違反、chunk index重複/欠損、別日程混入、ready以外、SHA不一致、JSON破損は実関数が`STORAGE_INCOMPLETE`で拒否。
- 30,000 UTF-16コード単位でサロゲートペアの半分ずつが隣接チャンクに分かれても、**元GASが結合後の全文SHAを検査する**ことを、実関数＋架空fixtureで照合する。個々のチャンクを先に別々にUTF-8エンコードして再ハッシュしてはならない。
- **重要な既存の境界差**：現`matchLoad_`はチャンクごとに `str_(row[3])` を適用し、先頭・末尾の空白文字をtrimしてから結合する。元JSON文字列内でチャンク境界が空白に一致すると、保存されたJSON全体とtrim結合後が異なるため、元の全体SHAが正しくても`STORAGE_INCOMPLETE`で拒否する。一方、第87の独立候補は空白を削らず結合してハッシュを照合する。この差異を **候補の実装互換性・要審査事項**として残し、旧GASを勝手に変更しない。
- 現`matchCommit_`も`str_(v[3])`によるreadback SHAを検査するため、同様の境界が新規書込時点で拒否される可能性がある。**架空テストだけでは既存実データにこの事象があったと判断しない**。実46件SHA不一致を理由なく修復・再計算・移送しない。

## 今回の検証証跡

[実GAS関数VMテスト](../tests/check-d1-phase88-actual-gas-matchload-vm-offline.cjs) は正常2チャンク（30,000文字のサロゲート跨ぎ）、旧7列、誤SHA・改ざん・stage・practiceId・chunk index/total・欠損・重複セッション・不正JSON・別active版をチェックする。空白境界の架空`matchLoad_`拒否と第87独立候補のSHA一致という差異を両方検証する。

[専用オフラインCI](../.github/workflows/d1-phase88-actual-gas-matchload-offline.yml) は第87〜74工程、現47 GAS_ONLY、全体収支確定順/退会を含めた回帰。仮にCIで全成功しても「実GASでのLINE利用・実D1・旧Sheets原本のデータ閲覧・復元・実機/本番確認」を意味しない。

## 未解決・No-Go

- 既存の `matchLoad_` は変更しない。第87/88の架空ソース差は新D1向けの同値試験を強化するための知見であり、旧実装のバグ修正や受理条件の変更を無断採用しない。正式移管前に実新アプリの仕様優先順位に従い、改修差分が必要なら事前レビューする。
- 旧Sheets/Form→新D1へのデータ移行**0件・禁止**。今開発中アプリの確定業務仕様を基準にし、旧原本を再び移行元にしない。
- 47業務API `GAS_ONLY`、元2実D1・実業務Worker/GAS/Google Drive/LINE/LIFF・実利用者/管理者/残高・Secrets/本番不変更。実D1削除/復元・旧SHA補正・外部共有リンク再有効化・個人情報公開は別途ユーザー承認。
- 既存保護PR #42/#96/#100/#102、親Issue #219/#227、未公開日程可視性の仕様判断 #384を維持。実D1/実外部WORM/PII/実端末は未検証。

## 第88工程初回PR CI成功の実測

[PR #408](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/408) 初回head `67908289ca1bd27262b3a07a457c25adf8c94287` の4/4 completed/success：
[Phase88専用 #45044221671](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45044221671)（Phase87〜74、47 GAS_ONLY、会計確定順・退会回帰）、
[D1 schema #45044221728](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45044221728)、
[continuity #45044221639](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45044221639)、
[spec #45044221499](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45044221499)。後続docs追記headのCI/検証main統合は別途確認する。これは実Cloudflare D1・Worker/GAS/Google・LINE・実機/本番の成功ではない。

## 第88工程・最終CI / main / Pages確定

[PR #408](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/408)最終head `0a32a06af104c2f0cc96b6ce902ce12789fa62a0` で [Phase88 #45044337753](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45044337753)、[schema #45044337768](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45044337768)、[continuity #45044337758](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45044337758)、[spec #45044337754](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45044337754) **4/4 completed/success**。検証main `a4e36d04270e5c8329a08348bdfc480770a5670d` にsquash統合、[Issue #407](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/407) closed。[main Pages #45044392856](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45044392856) completed/success。次は[Issue #409](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/409)で実GAS `matchCommit_` の架空故障注入。実D1・業務Worker/GAS/Drive/LINE/LIFF/実機/本番は未検証・不変更である。
