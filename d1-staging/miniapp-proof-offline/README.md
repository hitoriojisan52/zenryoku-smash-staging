# #1170 LINEミニアプリ：検証専用の未配備候補
基準 main bab70f8f9da7efaf07c150a79dc9720e28f51659。テスト: node --test d1-staging/miniapp-proof-offline/miniapp-proof.test.mjs (合成データのみ、14件成功)。このディレクトリは既存Worker・CI配備・LINEの実行経路に未接続。
- https://developers.line.biz/ja/docs/line-mini-app/develop/add-to-home-screen/ (2026-12-19確認): 未認証でも開発用内部チャネルのホーム画面追加を実機で確認できる。公開用のホーム追加は審査後。
- https://developers.line.biz/ja/docs/line-mini-app/develop/channel-consent-simplification/ : openidのみを使い、他scopeへの同意を誘発しない。アプリ側の強制ログインは使用せず、実際の認証状態を観測。
- 同一provider／新規ミニアプリ／日本／開発用内部チャネルのみ／テスター限定。開発用チャネルID・開発用LIFF ID取得後に検証URLを固定し、エンドポイント設定。審査用・本番用には設定・公開しない。
- Workerルート、必要な配備ゲート、共通画面は未統合。stage専用の固定audienceと既存実効権限を使用し、認証済みのテスター本人を検証データで読み取る。既存本番認証の許容チャネル・データ・設定は変更しない。実データアクセスは別承認。既存 liff-identity.mjs は profile/通常セッションを使うため変更しない。検証専用のopenid検証ではセッションを発行しない。
- 次: LINE Developers本人操作→配備前に認証部分の独立レビューとCI（レビュー起動は別承認）→開発用配備→端末別に追加・完全終了後の1タップ・ログイン操作有無・照合・権限の有効/無効を記録。
