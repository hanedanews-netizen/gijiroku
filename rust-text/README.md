# 議事録本文処理 Rust/WASM v1（Apache-2.0）
既存の公開・更新体験用プログラムを継続的に移行する第2段階。
- PDF/Word改ページの番号候補分類（ダッシュ、カウンター、ラベル、括弧、裸数字）をRustで一括処理。ページ番号の削除・保留・連結の根拠判定と未知書式の承認規則は既存JSを維持する。原本を変更しない。
- ERR定型誤記・語句反復の検索をUTF-16オフセット互換のRustで実装。日付・数値・記号、候補順序と重複処理、訂正履歴は既存JSのまま。小規模入力や未対応環境はJS、その他は入力サイズ区分ごとに初回比較して同一結果かつ20%以上高速ならRustを選択する。したがって常にRustが使われるわけではない。
- Word再生成ZIPのCRC32をRust化。ZIP構造やXML、検索・閲覧・元データの保持は従来どおり。
- ブラウザ内のみ。追加サーバー・AI API・データ送信なし。SHA-256・ABI・メモリ制限・例外フォールバック。
- 技術診断: html の data-hdi-page-markers、data-hdi-err-literal、data-hdi-word-crc は実際に選択した処理を示す。

## ビルド
```sh
rustup target add wasm32-unknown-unknown
rustc --edition=2021 --target=wasm32-unknown-unknown --crate-type=cdylib -C opt-level=3 -C panic=abort -C strip=symbols rust-text/lib.rs -o assets/hdi-text-v1.wasm
```
WASMのSHA-256を assets/rust-text.mjs の SHA に反映。
```sh
node rust-text/test.mjs
```
2026-12-25: ページ番号15,026分類、ページ処理300パターン、ERR350パターン（Rust強制・自動選択双方）、練習文書40パターン、Wordバイナリ15パターンの差異0。
性能はデータと端末に依存。ERR全体やWord出力全体の高速化を保証しない。2段階目のWASM容量28,036 bytes。
SHA-256: 85d161d193ed7209576704be5dd28c72b1341cca5adc25955348000e969bdb2e
ライセンス: 新規RustソースとWASM接続部分は [Apache-2.0](../rust-search/LICENSE)。reference/ は直前公開版の比較用コピーで、既存プログラムのライセンスを変更するものではない。資料・議事録本文を含まない。

## 第3段階（2026-12-25）
既存のSHA検証済みWASMを再利用し、ERRのHTML実体参照（ASCII大小文字を区別せずUTF-16位置維持）と異常・不可視文字にも対応。定型語処理と別の速度選択・診断 data-hdi-err-symbol を設け、出力一致かつ20%以上短縮の場合のみ自動選択する。新たにWordを読み込む際、中央ディレクトリ記載のCRC32と展開した本文XMLを照合する。Rust利用不可時はJSで検査し、不一致の原本は登録せずエラーにする。診断は data-hdi-word-input-crc。ZIP展開・XML/PDF解析、日付・数値ERR、人物同定の判定規則は従来実装を維持。新規WASMバイナリへの交換は行っていない。既存回帰試験に加え、記号候補500文書とCRC33件（破損検出を含む）を検証。

## 第4段階候補（南風原町議会 47350、隔離試験）
E08のグレゴリオ暦の存在判定と曜日計算、E09の桁区切り・小数点の判定をRustに追加。候補抽出、元号・全角数字の変換、訂正案作成はJS。対象範囲は従来どおりで、元号の改元日や区切りが一つだけの数値は追加検査しない。原文は自動訂正しない。
診断は data-hdi-err-calendar。初回の比較で結果が同一かつ処理時間が従来の80%未満なら同じサイズ区分にRustを使用。256 UTF-16単位未満、WASM読込失敗、検証不一致時はJS。性能向上は保証しない。
旧版のWASMは残し、下記の新しい出力先を使う。rustc 1.85.0、SHA-256 60706a8a1d387e408f3cd9df283bb61d98b3c214b1345b5edd1ae6404b33ad1d。再ビルド時は assets/rust-text.mjs の SHA と照合する。

```sh
rustc --edition=2021 --target=wasm32-unknown-unknown --crate-type=cdylib -C opt-level=3 -C panic=abort -C strip=symbols rust-text/lib.rs -o assets/hdi-text-v2.wasm
node rust-text/test.mjs
node rust-text/haebaru.test.mjs
CHROME=/usr/bin/chromium python tests/haebaru_calendar.py
CHROME=/usr/bin/chromium python tests/demo_flow.py . 47350
```
