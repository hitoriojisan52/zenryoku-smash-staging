# 第79工程：GAS `schedule.list` と新D1日程参照候補の同値性（完全架空・READ ONLY）

起点：第78工程最終検証main `4726c80d3891d32d3aaae84c2fcf69047619f3f3`、[Issue #381](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/381)。旧アプリの確定業務仕様を優先。現Worker/GAS/LINE/LIFF/実D1のルート・データには変更なし。

## 直接確認した実装

- 現在の `gas-staging/コード.gs` にある `scheduleRows_(ss)` は日程IDと開催日をそれぞれ一意に検査し、`date, place, startTime, endTime, hours, enabled, remark, version, rowNumber` を作る。重複/破損では `SETUP` エラー。
- `function scheduleList_(ss,member,payload)` は**当日以降のみ** `r.date>=today_()` で抽出し、**日付→開始時刻**の昇順で並べ、`rowNumber` を除去して `{ok:true,data:{schedules:[...]}}` を返す。GASのリクエスト入口では `member_(ss,body.lineUserId)` により有効会員判定を行う。
- 現47 API契約の `/api/schedule/list` は **authenticated read**、`GAS_ONLY`、cutover未承認。新D1表候補 `practices` に snake_case の日程/時刻/区分時間/公開フラグ/remarks/version がある。

## 特に重要な既存動作と将来の仕様判断

**現在のGAS `schedule.list` は、`enabled=false` の未公開日程でも、当日以降ならログイン済み会員に返す。** 公開フラグの値は返却項目として含め、一覧側ではフィルタしない。これは`attendance`や一般公開の対象と同義ではない。今回の候補もこの既存契約を変えない。

未公開日程を「一般メンバーに一覧上も表示しない」ことが新しい要件なら、既存仕様から**公開範囲が変わる**。既存会員への日程予告・管理者の事前確認・出欠導線の影響があるため、ユーザー判断前には勝手にフィルタを付けない。正式な外部APIの公開範囲と管理者権限の読み方は実LINE本人/session/fenceを伴う別の工程。

## 追加した架空候補・同値試験

- [孤立した純関数候補](../d1-staging/phase79/schedule-list-fixture-only.mjs) は架空D1列名を既存GASの9フィールドへ対応させる。外部ルート・D1 binding・live Worker importなし。サーバー側真正認証の代わりの**架空の会員確認callback**を受けるが、実ユーザーを認証できるわけではない。
- [架空パリティテスト](../tests/check-d1-phase79-schedule-parity-offline.cjs) は**現GitHubのGAS `scheduleList_` 関数そのもの**をソースから抽出し、架空日程の配列と固定時計で直接実行、候補出力と厳密比較する。過去日除外、当日含む、同年未来日昇順、未公開行保持、行番号非公開、欠損/重複日程、期限切れ/別人フラグ、破損値、実47ルート不変更を検査。
- 候補の行検査は現GAS読取より一部厳格（時刻順、整数時間2/3/4、版・date等）。壊れた入力の読み落としを避ける意図だが**本番採用の承認済み差ではない**。新D1実業務へ入れる前に、GASとのエラー応答・許容入力の差を別途レビューする。
- [専用CI](../.github/workflows/d1-phase79-schedule-read-parity-offline.yml)で第78・第77〜74、旧会計確定順・退会と47 API GAS_ONLYも再確認。

**No-Go:** 旧Sheets/Form→D1移行0、現47 API `GAS_ONLY` 維持、元2実D1、実業務Worker/GAS/Drive/LINE/LIFF/実本人/初期管理者・残高/Secrets/本番変更なし。本番・公開切替・実データ投入はユーザー別事前承認。Phase79は**新D1実接続成功や実LINE本人認証の証拠ではない**。前工程のREAD ONLY境界は維持。

## CI最終証拠（2026/11/22）

[実装PR #382](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/382) head `46b2e855a15bbe55691c75a019076316d5642294`：Phase79 [#45031438057](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45031438057)、D1 schema [#45031438000](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45031438000)、継続性 [#45031437969](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45031437969) **3/3 completed/success**。検証main統合 `0bb5c4d098590e12311b15025ba1084794c531c9`。架空契約同値が成立しただけで実D1/Worker/GAS/LINEの第79動作検証済みではない。
