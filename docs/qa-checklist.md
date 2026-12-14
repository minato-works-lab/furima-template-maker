# リリース前 QA チェックリスト（`furima-template-maker`）

## 1. 自動テスト（`node --test tests/*.test.js`）
- [x] `templates.test.js`：出品文5カテゴリ・コメント返信21パターン・取引メッセージ全パターンで欠損/`undefined` なし
- [x] `app.test.js`：タブ切替・チップ排他制御・全角/カンマ正規化・URLパラメータ（正常/不正値）・手動編集/再適用・`template_copy`/`outbound_pr_click` 発火・オプトイン保存・`IntersectionObserver` 追従バー制御
- [x] `integrity.test.js`：GSC・GTM（`<head>`＋`<noscript>`）・CSP・JSON-LD（`WebApplication`＋`FAQPage`）・PRリンク属性・ゼロ `innerHTML`/`eval`・`favicon.svg`・`1200×630` `ogp.png`・レスポンシブヘッダーCSS

## 2. 実機ブラウザ検証（モバイル `320×568` / `375×635` & デスクトップ `1280×800`）
- [x] コンソール／CSP／ネットワークエラー `0件`
- [x] 全ビューポートで横オーバーフロー `0px`
- [x] モバイル（`< 1024px`）で `.site-header` が非固定（`position: static`）、デスクトップ（`>= 1024px`）で左 `.input-card`・右 `.preview-card` が `sticky`
- [x] プレビュー欄が画面外に出ると `#mobile-sticky-bar` が表示され、文字数表示＋ワンタップ `コピー`＋上下ジャンプが機能すること
- [x] プライバシートグル注記（`この端末内（ブラウザ）のみに保存`）および `privacy.html` へのリンク整合
