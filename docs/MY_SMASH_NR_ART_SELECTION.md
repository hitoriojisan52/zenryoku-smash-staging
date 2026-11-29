# N/R 絵柄確定（2026-11-28）
ユーザー確定：N-01〜20は既存採用素材を維持。N-21〜50は N Pattern 2 / ポップアニメ。Rはリアル調・豊富なAIエフェクト。Rの2枚の6列×5行構図一覧から、行順に以下を採用。
111211
122122
212121
222222
212222
- R-01: Pattern 1
- R-02: Pattern 1
- R-03: Pattern 1
- R-04: Pattern 2
- R-05: Pattern 1
- R-06: Pattern 1
- R-07: Pattern 1
- R-08: Pattern 2
- R-09: Pattern 2
- R-10: Pattern 1
- R-11: Pattern 2
- R-12: Pattern 2
- R-13: Pattern 2
- R-14: Pattern 1
- R-15: Pattern 2
- R-16: Pattern 1
- R-17: Pattern 2
- R-18: Pattern 1
- R-19: Pattern 2
- R-20: Pattern 2
- R-21: Pattern 2
- R-22: Pattern 2
- R-23: Pattern 2
- R-24: Pattern 2
- R-25: Pattern 2
- R-26: Pattern 1
- R-27: Pattern 2
- R-28: Pattern 2
- R-29: Pattern 2
- R-30: Pattern 2
参照原本（下記の原本はユーザー添付ZIP。GitHubには原本N01–20および構図一覧の同寸法WebP参照コピーを art/nr-v2-work に保存済み）:
- R-pattern-1.png
- R-pattern-2.png
- ポップアニメ_badminton技カード30選.png
- my_smash_nr_art_N01_N20.zip
一覧は構図確定用。個別高解像度素材とは区別し、名称・枠を画像に焼き込まない既存方針を維持。採用構図を勝手に変更しない。
既存ID N-01〜24/R-01〜12を継承し名称・画像変更可。N-25〜50/R-13〜30追加。所持数・チケット・履歴維持。旧版管理不要。PR #685の候補実装を基準に最新main・並行PRと照合。全80画像の実ファイル登録・画像許可/配信・抽選/図鑑/称号/管理機能結合・CI/検証配備は未完了。今回実環境変更なし。

## 2026/11/28 最新ユーザー指示：80枠を仮画像込みで先行
画像制作完了は枠拡張の前提としない。配信初回はN01–29の採用済み原本、N33–36/38の構図合致候補（未確定）、その他46枚の仮シャトル画像。R01–12は別制作ブランチで採用記録あり、WebP本体の登録が未完のため仮表示とする。全80ファイルの完全セット、SHA-256、寸法、採用済み原本の完全一致を維持し、未確定素材を採用済みにしない。配備後に開発者権限・停止状態・版・管理上書き不存在・監査の既存安全条件で一括更新。初回receiptの画像ハッシュは履歴として保持し、後日の確定素材差替えは別の画像専用配備経路で行う（初回移行再実行禁止）。NR画像のHTTPキャッシュは再検証必須。本番と旧47 APIは変更しない。

後続画像専用経路：初回 `art/nr-v2/`・初回manifest・作業原本snapshotは監査証跡として固定。`art/nr-v2-updates/manifest.json`（status: approved_artwork_updates）と対象WebPだけを追加し、仮ID限定、採用記録（selectionのID/status/bytes/sha256/gitBlobまたはgitBlobExpected）・sourceHead・寸法・全体固有ハッシュを照合。実カタログ80/初回receipt1/専用flag確認前は配備しない。初回receiptの照合は不変ファイル、表示と配信witnessは現在ファイルを使い、API再送も初回画像ハッシュに固定。DBのカタログ/所持/チケット/履歴/排出条件は画像更新では書換えない。現在は追加画像未登録、CI・実環境未確認。

## 最新：R01–12の採用原本登録済み
ユーザーの差替え指示により、制作ブランチ `feat/my-smash-r-art-v2` の9d7db244から採用済み12 WebPと選定記録を初回snapshotへ取り込む。初回カタログ更新前のため既存receiptは未作成。N29/R12採用41、未確定候補5、仮34、残39。初回更新後は初回snapshotを固定し、画像専用overlayのみ使用する。新素材は通常配備・配信確認後に初回有効化を行う。

## 2026/11/29 全80採用素材・確定画像差替え候補
制作記録の統合コミット `56c223c7d2c786653f5798fb9eaabec54d5fe7e2`（Draft PR #685、R元 `4db9efa`、N元 `ff4a671`）にN50/R30の全採用素材を保存。初回配備採用41のSHA-256一致を確認し、残39（N30–50/R13–30）のみ `art/nr-v2-updates/` に既存Git blob参照で追加。全80 ID・SHA-256重複なし、初回manifest・原本snapshot・receipt・DB/API/認証/抽選条件は変更しない。CIの実バイト・回帰検証および初回実DB更新・単一receipt・専用flag確認が配備前提。確認完了まではDraft、main統合・配備・実DB操作なし。本番別承認。採用素材の再生成なし。
