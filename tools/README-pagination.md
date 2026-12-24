# ページ番号の新書式を安全に追加する
本文・原本は公開しない。処理はローカルで完結し、候補規則は別ファイルに生成する。
一括実行は `node tools/pagination-learn.mjs PRIVATE_NEW_RUN_DIR /private/*.pdf`。未作成の実行先ディレクトリを指定する。原本照合から隔離規則生成、回帰テストまで実行し、現行規則の上書き・公開はしない。個別実行手順は以下。
1. Node.js 22以上で `node tools/pagination-scan.mjs /private/corpus.json /private/*.pdf` を実行（PDF.js、CMapは配布済み）。本文とSHA-256、ページ位置、判定保留を私的なコーパスに記録する。
2. 独立してインストールした Poppler の pdftotext と Python 3 を使い、`python tools/pagination-verify-layout.py /private/corpus.json /private/verified.json` を実行。原本SHA、ページ数、印字座標、独立した行の連番を照合。証拠不足・OCR不能・不一致は保留。既知の裸数字などの曖昧な候補は別途原本確認する。
3. `node tools/pagination-rule-learning.mjs /private/verified.json /private/registry-candidate.mjs`。候補規則のJSONテスト結果も出力する。最低2個の開発用原本と1個の独立検証用原本、9か所以上の確認、誤削除・未照合削除・照合済みページ番号の取りこぼしが0の時だけ規則候補を追加する。
4. 候補ファイルを隔離版の `assets/pagination-rule-registry.mjs` に配置し `node tests/page-normalizer.test.mjs` と `node tests/pagination-learning.test.mjs`、既存コーパス・新規原本で回帰試験を行う。公開は通常の版管理と配信確認を経る。Webページから任意の規則を自動実行させたり、既存本文を上書きしたりしない。未知の書式は原文維持。
5. WordはDOCXを直接受け入れる。旧DOCはローカルのWordまたはLibreOfficeでDOCX/PDFへ変換する。Wordには物理座標がないため、本文の数字についてPDF向けの新規則による自動削除はしない。
 
検証コーパスは公開リポジトリに置かないこと。JSONレポートも個別原本に紐づくため私的に管理する。
