# 議会・年度の共通登録

登録担当者が Linux の専用 main チェックアウトで実行する。サイトの追加・更新体験はブラウザ内の試験で、公開操作は行わない。登録対象は原本の公開範囲と個人情報を確認済みの会議に限る。原本や承認ファイルを公開リポジトリに入れない。

## 初回準備

Python 3.12、Git、公開リポジトリへの既存の Git 認証を用いる。仮想環境で次を実行する。

```sh
python -m pip install -r tools/registration-requirements.txt
python -m playwright install chromium
```

## 登録

非公開の原本ディレクトリにファイルを用意し、承認済みの記録を JSON 配列として渡す。1件でも複数議会・複数年の一括でも同じ形式。次は書式例で、実際の公式URL・原本の SHA-256 に置き換える。code は先頭ゼロを含む自治体コード5桁。公開年は year で指定する。承認済み原本の一部だけを掲載する場合は PDF の物理ページ first と last を両端を含めて指定する。表紙や別会議を含む合冊版は必ず確認する。

```json
[{"code":"00000","name":"見本町議会","year":2027,"title":"第1回定例会 第1号","url":"https://example.org/minutes.pdf","file":"minutes.pdf","sha256":"原本のSHA-256小文字64桁","approved":true,"redactionChecked":true}]
```

```sh
python tools/register_minutes.py "$MANIFEST" "$PRIVATE_SOURCE_DIR" --publish
```

同じコマンドで --publish を外すと、非公開の原本保管と隔離検証まで行う。原本が既にハッシュ名で保管されていれば file は不要。承認情報と実データの一致は担当者が登録時に確認する。公開後の閲覧先はトップおよび各議会の「追加公開の会議録」。追加分では議会・年別の一覧、本文検索、原本参照、共通表示が利用できる。従来の検索索引と追加分の索引は別管理。

PDF、DOCX、本文のみの旧 DOC、UTF-8 の main または article を含む HTML、tenant_minutes 形式の公式 JSON が対象。画像のみのPDF、画像を含むWord、複雑な旧DOC、文字化け、表の未解決差異、公開範囲が重なる原本、同一本文などは保留する。全文抽出・表構造・画像内部・続きの表・列配置を検査し、再描画後にブラウザで確認する。未検出の表や人名の意味までは保証しない。公開前の承認を機械判定で代替しない。

## 公開と復旧

対象ファイルは registered/catalog.json と登録した本文パックだけ。既存の GitHub Pages 配信経路を使う。公開先への通常 push と配信照合の間に失敗した場合は、出力されたコミットと配信内容を確認する。二重登録しない。競合時の強制更新は禁止。取り消しは対象コミットの revert。STOP または registered/STOP がある場合は停止する。外部の収集処理・NAS・タスク設定には接続しない。
