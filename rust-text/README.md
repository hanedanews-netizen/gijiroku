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
