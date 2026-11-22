# 第65工程：日程削除前の全関連行と収支確定済み残高・復旧snapshot — 架空単一D1原子性

2026/11/22。第64工程までの完全架空新D1候補を対象。現GAS、実Sheets、実Drive、実LINE、業務Worker、Cloudflare実D1、現在47 API GAS_ONLY、現利用者・実残高・本番は変更しない。

## 現GAS業務仕様のREAD ONLY照合
- `scheduleDeletePreview_/Plan_/Execute_/ArchivePrepare_`: 指定日+expectedVersion、日程削除アーカイブの過去同一対象重複を拒否。収支行`practice_id`または固定`P-<id>`を調査し、opening/確定済み行があれば拒否。削除後も残存する他の日の確定済み残高が同値であることを`balanceRecalc_`で保証する。
- **既存8関連タブ**：出欠回答、集金記録、現金確認記録、試合セッション、試合版管理、試合操作履歴、閲覧リンク、ビジター申請。現在のGASはpreimageの長いsnapshotを`日程削除アーカイブ`へ**先に保存**してから日程を非公開化・関連行を消し、最後にarchiveをcompletedにする。中断時はこのアーカイブで操作を停止し、管理者復旧へ回す。
- 新D1では単一DBの同一transactionに業務データが収まる場合に限り、削除対象のsnapshot/監査/全関連データの状態を一括commitできる。**Drive実ファイル保存・外部URL無効化・実LINE/Workerとの同時原子性は保証できない**。
- 第63工程のDrive A：実ファイルやACLを一切削除・移設しない。未完了な添付保存・添付参照が日程の削除で孤立するときは、候補実装では自動削除を**拒否して管理者確認へ**。これは本番への新規禁止条件の採用ではなく、外部連携の確証がない部分を安全側で扱う検証モード。

## 架空成果物
- `d1-staging/phase65/fictional_schedule_delete.py`・`fictional-schedule-delete-schema.sql`: 前段 Phase61権限/Phase62日程と会計/Phase63領収書intent/Phase64出欠・申請・試合ロックを一つの一時SQLiteに重ねた候補。日時とIDは架空。
- `preview`はREAD ONLYで削除対象件数・最新role/expectedVersion・opening/確定済み残高・match削除復旧/Drive添付intentを再確認。`execute`は`BEGIN IMMEDIATE`、現在権限、操作ID/actor/target/版、前データ+SHA-256付きimmutable archive、関連する出欠/集金/ビジター/対戦表・会計行の削除、残高再算、監査、COMMITのいずれか全部成功か全部rollback。結果不明の二重POSTは禁止、同じ操作IDで結果を明示的に再照合する。
- **含まれないもの**：正式D1 schema、実DriveファイルのGC/既存共有リンクの安全な失効、試合生成/リビジョン実計算、既存GAS多段復旧アーカイブの相互移送、旧Sheetsコピー、実Cloudflare migration、実ユーザー/PIN/管理者/残高や本番操作。

## 後続で必要な最終データ設計
旧Drive受領済みファイルの参照を保持したまま練習日程を削除する際、**独立した immutable 削除証跡**として添付参照・監査を残せる新D1型が必要。Phase63の未完了intentが対象行へ参照する場合、現Phase65候補はFK保護でfail closed（永続的な削除不可を仕様確定したわけではない）。この点を強制削除で迂回しない。削除済み日程の表示/領収書の閲覧可能者/保持期間/保全操作が現行動作に与える影響は別途仕様審査。
