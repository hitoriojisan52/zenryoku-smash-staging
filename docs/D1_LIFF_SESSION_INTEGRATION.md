# D1版LIFF認証の結合候補（専用検証環境の適用承認済み）
2026-11-24、Issue #517。LINE公式リッチメニュー→LIFFが正式利用導線。通常ブラウザOIDCの実機成功は代替経路。
- LINE公式 [LIFF API](https://developers.line.biz/ja/reference/liff/) はLIFF内の独自LINE Login認可リクエストを保証しない。[ユーザー情報の利用](https://developers.line.biz/ja/docs/liff/using-user-profile/) はSDKの生tokenをサーバー側で公式検証する方式を示す。
- 新しい専用LIFFを現在の専用LINE Loginチャネルに追加する候補。Endpoint URL は既存専用Workerの /d1-app/liff/、scope は openid/profile、初期化後に同一originの /d1-app/liff/live.html へ。既存LIFF・リッチメニュー・チャネル設定を変更しない。
- 候補コードはID token署名/iss/aud/iat/expの公式verify、access tokenのチャネル/期限/scope、公式profileのsubject一致を確認し、別ブラウザからの同じaccess token再利用を拒否。単回challengeのCookie結合、HTTPS/Origin、15分以内session、CSRF、現権限・失効・同一D1 batch fence、既存操作ID/監査を維持。生tokenやprofile名を保存しない。
- SDKの認証とサーバー直接OIDCは異なる。後者のnonce/PKCEを無効化・偽装しない。LIFFトークン2種が漏洩して最初に攻撃者に使われるリスクは残る。別ブラウザ再利用防止は初回盗難まで防ぐ仕組みではない。ユーザー承認前に認証経路を開かない。
- app_liff_challenges/app_liff_sessions の2表だけを既存専用D1に追加する候補。既存表変更/旧データ移行なし。フラグAPP_NATIVE_LIFF_ENABLEDと同チャネルのAPP_NATIVE_LIFF_IDがない限りルート閉鎖。既存自動配備スクリプトは新DDL/bindingを実適用しない。新LIFF設定・DDL・binding有効化は個別承認と既存guard更新後のみ。
- 現在は候補PRの架空SQLite/provider試験まで。LIFF実機、SDKのCSP/リダイレクト、実セッション、再訪・失効、実D1追加DDLは未確認。既存47 API GAS_ONLY、本番不変。日程削除/Cron/LINE Bの未接続状態は維持。

## 2026/11/24 個別承認と適用
ユーザーが「専用検証環境へのLIFF新規作成、D1認証用2表の追加、WorkerのLIFF認証有効化および結合検証を承認します。既存環境・本番環境は変更せず、後続開発を進めて下さい。」と明示。既存専用LINE Loginチャネルに固定のLIFF 1件のみ追加、15分stateless channel tokenを公式LIFF server APIに利用。既存LIFF編集・削除なし。作成結果不明時は一覧照合のみ、POST再送なし。D1の2表追加のみ、既存binding保持、初期台帳/会員/日程の整合性確認。承認専用mainコミットの初回pushのみenable-liff、通常pushは既存のupdate-scheduleを維持。実行結果はActionsとIssue #517。LINEリッチメニュー実変更・本番・Cron・既存47 API切替・旧データ移行は対象外。
