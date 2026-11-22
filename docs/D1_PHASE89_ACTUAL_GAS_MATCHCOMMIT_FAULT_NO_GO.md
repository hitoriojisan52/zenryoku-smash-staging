# 第89工程：現GAS試合保存の実関数故障注入とD1承認済み原子性No-Go（架空のみ）

基準：2026/11/23 検証main `5a31d8f35db41b32090601840046e9904d07d779`、[Issue #409](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/409)、[第88工程](D1_PHASE88_ACTUAL_GAS_MATCHLOAD_VM_NO_GO.md)、[承認済み①B/②B](D1_APPROVED_OPERATION_MATCH_ATOMIC_POLICY.md)。

## GAS実ソースの動作と影響

`gas-staging/コード.gs`の**変更しない**`matchCommit_`を[架空VM](../d1-staging/phase89/actual-gas-matchcommit-failure-vm.cjs)に切り出した。外部GAS SDKは`Utilities.computeDigest`の符号付き配列/`getUuid`・`SpreadsheetApp.flush`・`now_`のみを架空化し、`試合セッション`/`試合版管理`/`試合操作履歴`は**メモリ上の新規配列**に書く。実Google Sheets、Cloudflare D1、Worker、LINE、Driveに接続しない。

既存の試合セッションがある場合、実関数の順序は下記の通り。

1. `JSON.stringify(state)`を30,000 UTF-16コード単位に分割、上限30。超過の場合は一切更新せず`STORAGE_LIMIT`。
2. `staging`としてチャンク書込 → flush → 9列の全チャンクをreadback → 個別セルを`str_` trimしたものを連結 → 全体SHA-256・版ID・位置・staging一致判定。
3. `ready`へ変更 → flush → 旧セッションの版数・時刻列のみ先に更新 → flush → B列に新有効版IDを設定 → flush（新規セッションならappendRowが有効版マーカー）。
4. **その後**試合操作履歴へ追記。履歴への追記失敗は`catch(console.error)`に吸収されるので、旧GASの呼出側は成功したかのように継続する場合がある。

したがって、作成途中の障害で`staging`や`ready`の孤立行、版数更新のみの中途状態が残る可能性がある。ポインタB列更新後のflush失敗では新有効版だけ残り監査履歴がない可能性もある。これはGoogle Sheetsの**非原子的な既存構造**の説明であり、実データ上の発生を意味しない。

## 承認済みD1との差分（変更禁止の境界）

- **①B**：`operationId`の同じ操作/actorでも対象が異なれば`OP_ID_REUSE`拒否。実GAS `auditExisting_`の既存の狭い照合条件や、`matchCommit_`単体に冪等判定がないことを新D1の採用基準にしない。
- **②B**：新D1で試合チャンク・ready・有効ポインタ/版数・監査履歴は**単一の原子的SQLコミット**に含め、どこかの制約/監査/競合0件で全てrollback、旧有効版は不変。旧GASのaudit失敗catchをD1へ移植しない。
- 第88で確認されたチャンク境界の空白について、現GAS`matchCommit_`は新規保存のreadback段階で`str_`を使いSHA不一致を拒否し得る。修正はしない。実46件SHAの原因・真正性や旧原本データを補正/移送せず、**新規D1の業務データは画面から新規登録**という承認済み方針を維持する。

## 実装と回帰

[故障注入テスト](../tests/check-d1-phase89-actual-gas-matchcommit-faults-offline.cjs) は正常保存/既存revisionを直接読み込めること、staging書込/flush/readback/ready/flush/metadata/flush/active pointer/flush/監査の段階故障、監査例外の握り潰し、新規セッションappend失敗、空白境界でのSHA拒否、30チャンク上限の書込前拒否を**架空データのみ**検証する。正常に見えても`real_go=false`／`pii_access=false`。このテストはD1側の原子rollbackを証明するものではない。

[専用CI](../.github/workflows/d1-phase89-matchcommit-faults-offline.yml) はPhase88〜74、現47 `GAS_ONLY`、会計確定順・退会を同時に回帰する。CI・Pages・業務Worker/実D1・実機/本番の成否は別々に記録する。

## 停止条件と次の作業

D1側で①B/②Bの**承認済み安全契約**を変更せず、架空SQLiteでステージ別故障/中断・再送・監査一意制約のrollback、操作ID対象一致を確認する追加オフライン検証は可能。反対に、旧GASの問題を修正したり実業務データ・実D1へ適用すること、実ユーザーのLINE認証/管理者/開始残高を利用すること、本番反映は必ず別承認が必要。

旧Sheets/Form→D1業務移行0件・禁止、47 API GAS_ONLY、元2実D1・業務Worker/GAS・Google Drive/LINE/LIFF・Secrets/本番不変更。未統合保護PR #42/#96/#100/#102、親Issues #219/#227、未公開日程判断 #384を保持する。
