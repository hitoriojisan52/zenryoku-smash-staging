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

## 2026-11-29 採用素材統合
N全50種（原本20・個別採用30）とR全30種（個別採用30）のGitHub登録を完了。N基準 ff4a671、R基準 4db9efa。`art/nr-v2-work/manifest.json` に全80件を統合、Rの個別採用記録 `r-selection.json` を保持。旧候補・参照画像は履歴として保持。旧PRを最新mainへ丸ごと統合しない。最新mainの既存N/R80配信・更新receiptとの整合を確認して採用素材のみoverlayする。releaseReady=falseを維持し、実DB更新・本番・称号閾値は別承認。登録後の全画像実バイト検証、CI、配備・実機は別判定。
