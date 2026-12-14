# フリマ出品文・取引メッセージ作成ツール 画面仕様・設計書

- **公開URL:** `https://minato-works-lab.github.io/furima-template-maker/`
- **対象リポジトリ:** `furima-template-maker`
- **作成日:** 2026年12月14日

---

## 1. 概要と位置づけ

Minato Works フリマ出品ツール3部作の第3弾（完結編）。「①送料判定（`furima-shipping-calc`）→ ②売価・利益計算（`furima-profit-calc`）→ ③出品文・取引メッセージ作成（`furima-template-maker`）」の最終工程を担い、商品説明文・コメント返信・取引/評価メッセージをブラウザ内で生成してワンタップコピーできる静的 Web ツール。

---

## 2. ディレクトリ構成

```text
furima-template-maker/
├── .gitignore
├── index.html                  # アプリ本体（3タブUI・プレビュー・Tips・FAQ・PR・GTM/GSC/CSP/JSON-LD）
├── robots.txt                  # クローラー制御
├── sitemap.xml                 # サイトマップ
├── assets/
│   ├── css/
│   │   └── style.css           # Minato Works 共通UI/UXデザインシステム準拠スタイル
│   ├── img/
│   │   ├── favicon.svg         # #1e3a5f 基調ファビコン
│   │   └── ogp.png             # 1200×630px OGPカード画像
│   └── js/
│       ├── templates.js        # 定数定義・5カテゴリ出品文/21パターン返信/取引メッセージ生成関数
│       └── app.js              # UI状態管理・URL連携・手動編集・Sticky Bar・GTMイベント発火
├── docs/
│   ├── screen-spec.md          # 本仕様書
│   └── qa-checklist.md         # リリース前QAチェックリスト
└── tests/
    ├── templates.test.js       # テキスト生成網羅テスト
    ├── app.test.js             # UI状態遷移・URLサニタイズ・GTMイベント・StickyBarテスト
    └── integrity.test.js       # GTM/GSC/CSP/JSON-LD/PR/CSS/静的アセット検証テスト
```

---

## 3. 機能・連携仕様

### 3タブ機能構成
1. **商品説明文（`desc`）:**
   - 5カテゴリ（`fashion` / `book_game` / `gadget` / `cosme_goods` / `general`）ごとの詳細入力欄動的切替
   - 商品の状態5段階＋保管/取引条件8チップ（`price_ok` と `price_ng` は排他制御）
   - 配送方法9種（姉妹ツールとID体系を統一）＋1,000文字目安リアルタイムカウンター（`> 900` 警告・`> 1000` 超過強調）
2. **コメント返信（`reply`）:**
   - 3トーン（`polite` / `soft` / `firm`）× 7シーン（全21パターン）
   - 承諾価格・逆提案価格・まとめ買い割引額のカンマ整形／全角正規化／フォーカス全選択
3. **取引・評価（`trade`）:**
   - `seller`（4シーン：購入お礼＋発送目安／発送完了＋配送方法別到着目安連動／遅延お詫び／評価）
   - `buyer`（2シーン：購入後挨拶［即時・ATM払］／評価［丁寧梱包・迅速発送・シンプル］）

### URLパラメータ相互連携
- **受け入れパラメータ:**
  - `?tab=desc|reply|trade`：初期表示タブ指定
  - `?shipping=<method_id>`：配送方法自動選択（`custom` や不正IDは `undecided` またはデフォルトへフォールバック）
  - `?price=<int>`：`300〜9999999` の範囲でタブ2の承諾・提案価格へ反映
- **送信リンク:**
  - タブ1配送方法欄：`最安送料を調べる →`（`furima-shipping-calc`）
  - タブ2価格提案時：`値下げ後の手取り利益を確認 →`（`furima-profit-calc?price=<price>`）

### セキュリティ・プライバシー・計測
- DOM操作はすべて `document.createElement` + `textContent` のみを使用し、`innerHTML`・`eval`・`new Function` を一切使用しない。
- `localStorage`（`minato_template_maker_v1`）への条件保存は明示的オプトイン（初期OFF・OFF時即削除）とし、入力文章等のPIIは保存しない。
- 計算・生成はブラウザ内で行い、URLパラメータ連携を含む取り扱いについてポータル側 `privacy.html`（第3項）へリンクで明示する。
- GTM（`GTM-KCWZ9M5N`）カスタムイベント：`template_copy`（`tab_name`, `scene_id`, `tone`）、`outbound_pr_click`（`item_name`, `store`）。
