# 会議録の整形と公開前検査

共通のソースは assets/minutes-layout.mjs。全文検索、議会別の汎用閲覧画面、会議別の標準表示で使用する。原文表示、校正差分の位置、登録済みの表を優先する。改行や行の並びから推定できないセルは原本で確認する。

変更後はリポジトリのルートで次を実行する。配信ファイルと別に、追加資料と速報版には独立した閲覧用のコードが入る。生成物だけを手で変更しない。

    python3 tools/build-minutes-layout.py
    python3 tools/build-minutes-layout.py --check
    node --test tests/archive-layout.test.mjs tests/page-normalizer.test.mjs
    python3 tests/check_minutes_reader.py
    bash tools/check-layout.sh > /tmp/quality.jsonl
    python3 tools/layout-summary.py /tmp/quality.jsonl

Node 24 と Python 3、ブラウザー検査には Playwright と Chromium を使う。テストが失敗したら修正してから公開する。公開台帳を変更した場合は配信側で内容を検収し、対象版の照合値を更新する。本文の保存ファイルは書き換えない。

JSONL は順にファイル、資料ID、議会コード、抽出文字数、ページ処理有無、表数、装飾付き番号候補、数字だけの行、縦割れ候補、番号付き名簿候補、日程候補、文章途中の改行候補、議席番号見出し候補、抜粋、整形前本文のSHA-256。候補は不具合確定件数ではない。抜粋には本文が含まれるため自動公開しない。
