# HDI議事録システム Rust/WASM 検索エンジン v1

GitHub Pages等の静的ホスティングで動作。サーバーの追加契約、AI API、認証情報は不要。
既存索引形式 hdi-fulltext-1、UTF-16ハッシュ、全文の完全一致再確認、会議や人物の絞り込みを維持する。
Rust担当はビットマップの索引生成・AND/OR候補抽出。既存のJSはNFKC、画面、索引ダウンロード・SHA-256検証、最終本文照合を担当。
WASM未対応、取得不良、SHA-256不一致、ABI不一致・例外、メモリー上限では既存JSへ自動復帰。
2026年試験追加ページも同じエンジンを使用する。ユーザーの試験データ隔離・期限は従来通り。

## 再ビルド（Rust安定版、追加crateなし）
```sh
rustup target add wasm32-unknown-unknown
rustc --edition=2021 --target=wasm32-unknown-unknown --crate-type=cdylib -C opt-level=3 -C panic=abort -C strip=symbols rust-search/lib.rs -o assets/hdi-search-v1.wasm
```
ビルド結果のSHA-256を assets/rust-search.mjs の SHA 定数に設定してから、Nodeで検証:
```sh
node rust-search/test.mjs
```
2026-12-25の合成テスト結果: 索引一致14組、検索候補・本文照合各1,760組差分0。
2000件の合成データ、同一候補計算100回の中央値：JS 0.0735ms、Rust/WASM（コピー含む）0.0120ms。
これは候補抽出のみの計測であり、ネットワークや本文表示、大田区実データのブラウザ速度ではない。
WASM 19,752 bytes、SHA-256 30c4557ad669249cfc76956a7c4235f55fe222bf56b68b7318356da91c028018。
RustソースとWASM接続部・テストのライセンス識別子は Apache-2.0。既存プログラム全体のライセンス監査とは別。
ライセンス本文: [LICENSE](LICENSE)。対象は新規Rustエンジン、WASM接続部・テストのみ。既存議事録本文や外部資料には適用しない。
ブラウザ技術検証: 候補抽出に実際に使ったエンジンを html の data-hdi-index-search、索引生成を data-hdi-index-build に記録する（rust-wasm / javascript）。個人情報・検索語は記録しない。
