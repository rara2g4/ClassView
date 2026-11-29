# ClassView

## サイトの目的

ClassViewは、時間割から気になる授業を見つけ、詳しい学習内容や授業の進め方を確認するための授業選択支援サイトです。

HTML・CSS・JavaScriptだけで構成された静的サイトです。npm、フレームワーク、ビルド処理、データベースは使用していません。

## 現在実装されている機能

- 現在登録済みの57件の授業を表示する授業一覧
- 授業名、概要、分野、学習内容、身につく知識や技術を対象としたキーワード検索
- 分野と授業形式による絞り込み
- 検索と2種類の絞り込みの併用
- 表示件数と検索結果なしメッセージの表示
- 授業IDを使った時間割・一覧の授業名から詳細ページへの移動
- 空の任意項目を表示しない授業詳細
- 存在しない授業ID向けの案内
- 授業ID・授業名・年度を事前入力した共通の受講者フィードバックフォームへの導線
- 授業で実際に制作された画像・外部作品・画像付き外部作品の表示と画像拡大
- パソコンとスマートフォンに対応したレイアウト
- シラバスPDFから授業JSONを準備・検証・追記するローカル専用インポーター
- ローカル管理ツールによる既存授業編集、年度引き継ぎ、アーカイブ、復元、完全削除
- ローカル保存した授業変更の確認と、安全なGitHub Pages公開
- 起動時の最新状態確認、職員向けエラー表示、公開履歴
- Google Forms回答CSVの読込、授業・年度別集計、個別回答、要確認状態を扱う受講者フィードバック管理
- ローカル管理ツールによる制作物の追加、編集、削除、並び替え、掲載確認、公開前プレビュー
- 学校の時間割Excelを正本とする、差分・警告確認付きの月別時間割JSON生成
- ルートの日表示から始まり、日別・週別を切り替えられる学生向け時間割ページ

公開サイト側のログイン、口コミ投稿、管理画面、データベースは実装していません。授業管理はlocalhostで動くローカル専用ツールとして提供します。

## ファイル構成

```text
ClassView/
├─ index.html             # 学生向け時間割（ルート・日表示が初期状態）
├─ courses.html           # 授業一覧・検索ページ
├─ course.html            # 授業詳細ページ
├─ timetable.html         # 共有URL用に維持する学生向け時間割ページ
├─ css/
│  ├─ style.css          # 学生向けUIの基礎と共通コンポーネント
│  └─ redesign.css       # 新デザインの配色・配置・画面幅への対応
├─ js/
│  ├─ site-layout.js     # 左ナビ、補助領域、履修画面の配置
│  ├─ course-list.js     # 一覧表示、検索、絞り込み
│  ├─ course-detail.js   # 授業IDの取得と詳細表示
│  ├─ course-works.js    # 実際の制作物の取得、表示、画像拡大
│  ├─ feedback-form.js   # 共通Google Form設定と事前入力URL生成
│  └─ timetable.js       # 公開時間割の取得、日別・週別表示
├─ data/
│  ├─ courses.json       # 全授業の一覧・詳細データ
│  ├─ archived-courses.json # 公開対象外のアーカイブ授業
│  ├─ course-works.json  # 授業・年度別の実際の制作物
│  ├─ course-works.schema.json # 制作物データのJSON Schema
│  ├─ timetable-month.schema.json # 月別時間割のJSON Schema
│  ├─ timetable-manifest.schema.json # 時間割目録のJSON Schema
│  ├─ timetable-periods.schema.json # 時限情報のJSON Schema
│  ├─ course.template.json # 授業1件分の入力テンプレート
│  ├─ course.schema.json # 授業1件分のJSON Schema
│  └─ timetable/         # 管理ツールが生成する月別公開時間割
├─ assets/
│  └─ works/             # 管理ツールで登録した公開用画像
├─ docs/
│  ├─ syllabus-conversion-prompt.md # シラバスをJSONへ変換するAI用指示
│  ├─ build-windows.md  # Windows管理ツールの再現可能なビルド手順
│  ├─ timetable-course-registration-report.md # 未登録科目から授業登録・対応までの実装報告
│  ├─ timetable-special-items-report.md # 単発講座・特別授業分類の実装報告
│  └─ ClassView_操作マニュアル.md # 学校職員向けの操作手順
├─ tools/
│  └─ course-importer/   # ローカル専用の授業・フィードバック管理ツール
├─ .gitignore            # インポーターの一時データなどを除外
├─ .nojekyll             # GitHub Pages用の設定
└─ README.md
```

## ローカルでの起動方法

新デザイン版の開発ブランチは `redesign/v2` です。確認するブランチのプロジェクトルートで次を実行してください。

```text
python -m http.server 8000 --bind 127.0.0.1
```

ブラウザで `http://127.0.0.1:8000/` を開きます。初期の外観はダークで、左下の表示設定からライトやシステム設定を選べます。個人時間割を試す場合は、デモの日付で「自分の時間割」を開き、画面に沿って学年と所属組を選びます。GitHub Pages の公開元は `main` です。

## 別のWindows PCへの引き継ぎ

GitHubの`main`ブランチをcloneすると、現在の公開サイト、登録済み授業、2025年4月21日〜25日の公開時間割、時間割対応の初期設定、管理ツールのソース、動作確認済みのWindows版exeをまとめて取得できます。

```text
git clone https://github.com/rara2g4/ClassView.git
```

clone後は、`tools/course-importer/dist/ClassView管理ツール.exe`をリポジトリ内のその場所から起動してください。別PCに`runtime/timetable/config.json`がまだ存在しない場合は、Git管理された`tools/course-importer/defaults/timetable-config.json`を初期値として使用します。前回の時間割スナップショットがない場合も、Git管理された`data/timetable/`から復元して差分比較できます。

生の時間割Excel、受講者フィードバックの個別回答、バックアップ、ログ、PC固有のruntime状態は、個人情報と運用データを守るためcloneには含まれません。現在のコード・公開データ・非機密の対応設定はcloneだけで引き継げますが、次回の実時間割取込には学校で管理しているExcel原本を別途選択してください。

## シラバスインポーター

`tools/course-importer/` に、授業を継続登録・管理するためのローカル専用ツールがあります。シラバスPDFから指定した単一ページまたは連続ページ範囲を抽出し、現在の変換指示・JSON Schema・テンプレートをまとめたChatGPT用プロンプトを生成します。返された授業JSONはSchema、授業ID、既存IDとの重複を検証し、プレビュー確認後にバックアップ付きで `data/courses.json` の末尾へ追加します。授業管理画面では、既存授業の編集、前年度版を残した次年度版の作成、アーカイブ、復元、完全削除も行えます。

Windowsでは次のファイルをダブルクリックして起動できます。

```text
tools/course-importer/run-course-importer.bat
```

起動すると職員向けの管理ホームが開きます。授業、制作物、時間割等を保存した時点では「未公開の変更」としてこのPCに残り、内容確認後に「ClassViewへ公開」を押したときだけ、publisher の allowlist に含まれる course/archive、制作物と管理画像、公開用フィードバック集計、公開時間割JSONと時間割Schema、site versionを明示的にcommit/pushします。Python、CSS、JavaScript、README、Excel、生の回答、個別回答、職員メモ、runtimeなどは管理ツールの公開対象外です。正確な境界は [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#publish) を参照してください。

Google Formsの回答はGoogle SheetsからCSVをダウンロードし、「受講者フィードバック」画面で読み込みます。CSVはそのまま保存せず、必要な回答だけを安定した内部キーへ正規化してGit管理外の `tools/course-importer/feedback-data/` に保存します。授業IDと年度ごとに、学習成果・指導・教材・授業実態・確認候補・自由記述を確認できます。総合点やランキングは作成しません。

職員向けの手順は [`docs/ClassView_操作マニュアル.md`](docs/ClassView_操作マニュアル.md)、初回セットアップ、認証、Windows実行ファイル、公開処理、安全対策の詳細は [`tools/course-importer/README.md`](tools/course-importer/README.md) を参照してください。管理ツールは `127.0.0.1` だけで動作し、GitHub Pages上の公開サイトからは参照されません。

## 授業データの構造

`data/courses.json` は、次のように `courses` 配列の中へ授業オブジェクトを並べます。

```json
{
  "courses": [
    {
      "id": "web-programming",
      "title": "Webプログラミング",
      "summary": "Webサイト制作の基礎を学びます。",
      "category": "情報・デザイン",
      "grade": "2年生",
      "academicYear": "2026",
      "instructor": "本多 利恵",
      "courseType": "選択",
      "credits": 2,
      "totalHours": 30,
      "classStyle": "講義・演習"
    }
  ]
}
```

ルートの `courses` は必須の配列です。配列内の各要素が、次の正式仕様に従う授業1件分のオブジェクトです。

### 授業1件分の正式仕様

「必須」は、授業オブジェクト内にキーが必要であることを表します。`summary`、`category`、`grade`、`classStyle` は、シラバスに情報がない場合でも空文字 `""` を設定します。任意項目は `null`、空配列、または省略が可能です。

| フィールド | 必須 | データ型 | 用途 | 空の場合の扱い |
| --- | --- | --- | --- | --- |
| `id` | 必須 | 文字列 | URLクエリと授業検索に使う一意なID | 空は不可。Schemaでは半角英小文字・数字・ハイフンのみ許可 |
| `title` | 必須 | 文字列 | 一覧カード、詳細見出し、ページタイトル | 空は不可。現行JSには代替見出しがあるが、Schemaでは拒否 |
| `summary` | 必須 | 文字列 | 一覧で授業の目的を短時間で把握するための一文要約。詳細上部にも表示し、キーワード検索対象 | `""` なら表示しない |
| `category` | 必須 | 文字列 | 分野表示、分野フィルター、キーワード検索 | `""` ならフィルター候補と詳細情報に表示しない |
| `grade` | 必須 | 文字列 | 対象学年を一覧と詳細に表示 | `""` なら表示しない |
| `academicYear` | 任意 | 4桁ASCII数字の文字列または `null` | 授業情報の基準となる年度。詳細では値に「年度」を付けて表示 | `YYYY`（例: `"2026"`）で保存。`null`、省略なら表示しない。PDFや管理者入力で明確な場合だけ設定 |
| `instructor` | 任意 | 文字列または `null` | 授業を担当する講師名、またはシラバス記載の担当者の役割 | 空文字、`null`、省略なら表示しない。記載のない講師名は推測しない |
| `courseType` | 任意 | 文字列または `null` | 必修・選択などの区分 | 空文字、`null`、省略なら表示しない |
| `credits` | 任意 | 数値または `null` | シラバスに明記された単位数。詳細では `2単位` の形式で表示 | `null`、省略なら表示しない。AIで推測せず、単位文字を含めない |
| `totalHours` | 任意 | 数値または `null` | シラバスに明記された時間数。現行仕様では実時間の合計で、詳細では `30時間` の形式で表示 | `null`、省略なら表示しない。AIで推測せず、単位文字を含めない |
| `classStyle` | 必須 | 文字列 | 授業形式表示と授業形式フィルター | `""` ならフィルター候補と表示から除外 |
| `prerequisites` | 任意 | 文字列または `null` | 前提知識、履修条件 | 空文字、`null`、省略なら表示しない |
| `learningGoals` | 任意 | 文字列または `null` | シラバスの「授業概要・到達目標」の重要情報を保持。キーワード検索対象 | 空文字、`null`、省略なら主要情報ブロックを表示しない |
| `classFlow` | 任意 | 文字列または `null` | 「授業の進め方」 | 空文字、`null`、省略なら主要情報ブロックを表示しない |
| `outcomes` | 任意 | 文字列または `null` | 授業終了時に身につく知識・理解・技能・遂行能力。詳細ページでは「身につく知識・できるようになること」と表示し、キーワード検索対象 | 空文字、`null`、省略なら主要情報ブロックを表示しない |
| `topics` | 任意 | 文字列の配列または `null` | 主要な分野・テーマを重複なく整理した俯瞰一覧。キーワード検索対象 | `[]`、`null`、省略ならセクションを表示しない |
| `tools` | 任意 | 文字列の配列または `null` | 使用ソフトウェア、機材、教科書、教材 | `[]`、`null`、省略ならセクションを表示しない |
| `assignments` | 任意 | 文字列の配列または `null` | 課題、演習、制作物の例 | `[]`、`null`、省略ならセクションを表示しない |
| `schedule` | 任意 | 授業回オブジェクトの配列または `null` | 回次と順序を維持した授業回ごとの時系列情報。連続する完全同一内容は範囲へ圧縮可能 | `[]`、`null`、省略ならセクションを表示しない |
| `suitableFor` | 任意 | 文字列または `null` | 向いている学生 | 空文字、`null`、省略なら表示しない |
| `images` | 任意 | 画像オブジェクトの配列または `null` | 授業風景 | `[]`、`null`、省略なら画像見出しと画像枠を表示しない |

### `schedule` の要素

| フィールド | 必須 | データ型 | 用途 | 空の場合の扱い |
| --- | --- | --- | --- | --- |
| `session` | 任意 | 文字列または `null` | `第1回`、`第2〜3回`、`前半`などの回次 | 空なら配列順から `第n回` を表示 |
| `title` | 条件付き | 文字列または `null` | その回の短い見出し | `description` と両方空なら現行JSは項目を無視し、Schemaは拒否 |
| `description` | 条件付き | 文字列または `null` | その回に扱う内容 | `title` と両方空なら現行JSは項目を無視し、Schemaは拒否 |

`title` または `description` の少なくとも一方には、空でない文字列が必要です。

### `images` の要素

| フィールド | 必須 | データ型 | 用途 | 空の場合の扱い |
| --- | --- | --- | --- | --- |
| `src` | 必須 | 文字列 | 画像の相対パスまたはHTTPS URL | 空なら現行JSは画像を無視し、Schemaは拒否 |
| `alt` | 任意 | 文字列または `null` | 画像の代替テキスト | 空なら `授業風景` を使用 |
| `caption` | 任意 | 文字列または `null` | 画像下の説明 | 空ならキャプションを表示しない |

授業1件分のテンプレートは `data/course.template.json`、機械検証用のJSON Schemaは `data/course.schema.json` にあります。SchemaはJSON Schema Draft 2020-12で、授業1件分のオブジェクトを対象とします。未定義フィールドは許可しません。

## 実際の制作物データ

実際の制作物は、シラバスから変換する授業データと役割が異なるため、`courses.json`へ追加せず、`data/course-works.json`で独立管理します。`assignments`は「どのような課題・制作を行うか」の説明、制作物データは「実際に作られたものを見る」ための情報です。

```json
{
  "works": [
    {
      "id": "web-programming-work-0123456789ab",
      "courseId": "web-programming",
      "academicYear": "2026",
      "title": "学校紹介Webサイト",
      "description": "授業内で制作したWebサイトです。",
      "image": "assets/works/web-programming/2026/0123456789abcdef0123456789abcdef.webp",
      "url": "https://example.com/",
      "linkLabel": "Webサイトを見る",
      "alt": "学校紹介Webサイトのトップページ",
      "order": 0
    }
  ]
}
```

制作物は`courseId`と`academicYear`の両方が現在の授業と一致する場合だけ表示します。制作物の`academicYear`は必須keyで、4桁ASCII数字の文字列`YYYY`または`null`です。年度がない授業では両方を`null`として扱い、存在しない年度は推測しません。制作物0件の場合は「実際の制作物」セクション全体を表示しません。

`image`と`url`のどちらか一方、または両方を設定できます。動画、PDF、ZIP、実行ファイル等はリポジトリへ保存せず、HTTPSまたはHTTPの外部URLを使用します。管理ツールが制作物IDと安全な画像ファイル名を自動生成するため、職員がJSONや画像パスを入力する必要はありません。正式仕様は`data/course-works.schema.json`にあります。

現在の`course-works.json`には表示確認用の架空制作物が登録されています。実在する学生・団体の作品ではありません。画像のみ、外部リンクのみ、画像と外部リンクの3パターンを、Web、ゲーム、ネットワーク、データベース、デザイン、AI、グループ制作の授業で確認できます。リンク先の`samples/works/`も架空作品の説明用に用意した静的ページです。実運用へ移行する際は、掲載許可を確認した実際の制作物へ管理ツールから差し替えてください。

### 要約・学習対象・授業方法・学習成果・授業回の使い分け

- `summary` は一覧用の短い一文です。授業の目的をすぐ把握できる長さにし、詳しい説明を詰め込みません。
- `learningGoals` は「何を学ぶ授業なのか」を表します。詳細ページでは「授業概要・到達目標」と表示し、シラバスの該当欄にある目的や学習対象を十分に保持します。
- `topics` は「具体的に何を扱うのか」を表す主要テーマの俯瞰です。授業回番号を原則含めず、同じテーマが複数回あっても重複を除きます。
- `classFlow` は「どのように学ぶのか」を表します。講義、演習、制作、グループワークなど、シラバスから確認できる授業の進行や学習活動を記述します。
- `outcomes` は「学んだ結果として何が身につく・何ができるようになるのか」を表します。授業終了時の知識・理解・技能・遂行能力を記述し、学習内容を「〜について学ぶ」と言い換えただけの文章にはしません。
- `schedule` は各授業回の時系列の詳細です。シラバスの回次と順序を維持し、連続する回の内容表記が完全に同じ場合だけ、`1〜3`のような1つの範囲へまとめます。異なる補足がある回、似ているだけの内容、離れた回はまとめません。

`topics` と `schedule` は同じ授業内容を扱いますが、前者は「何を扱う授業か」、後者は「いつ何を行うか」を伝えます。AI変換時も授業回を両方へそのまま複製せず、この役割に分けます。ただし、整理のためにシラバスにない上位概念や回次を推測して追加してはいけません。

提供された「基本情報 1」の情報を新ルールで整理した例は `docs/basic-information-1-conversion-example.json` にあります。元の確認用情報には正確な授業回番号と順序が含まれていないため、この例の `schedule` は空配列です。実際のPDFに回次がある場合は、記載順を維持してすべて格納します。

## 授業データの追加方法

1. `data/courses.json` を開きます。
2. `courses` 配列の末尾へ、既存データと同じ形式の授業オブジェクトを追加します。
3. 直前の授業オブジェクトとの間にカンマを入れます。
4. 一覧ページを再読み込みし、カード、分野、授業形式の選択肢を確認します。
5. `course.html?id=追加したID` を開き、詳細を確認します。

分野と授業形式の選択肢はJSONから自動生成されるため、HTMLの編集は不要です。

### AIでシラバスから追加する場合

AIへ次の5点を渡します。

1. シラバスPDFまたは抽出テキスト。1授業が複数ページにまたがる場合は、同一授業の連続ページをすべて渡す
2. 登録用の重複しない授業ID
3. `docs/syllabus-conversion-prompt.md`
4. `data/course.schema.json`
5. `data/course.template.json`。ID重複をAIにも確認させる場合は `data/courses.json` も渡す

AIの出力は外側に `courses` を付けない授業1件分のJSONオブジェクトです。内容とSchema適合を確認したあと、そのオブジェクトを `data/courses.json` の `courses` 配列へ追加します。シラバスにない内容は人間が推測で補わず、必要に応じて学校側へ確認してください。

## 授業IDの決め方

`id` はすべての授業で重複しない値にします。半角英小文字とハイフンを使用し、授業名を短く表す形式を推奨します。

```text
web-programming
database-basics
group-project
```

公開後にIDを変更すると、以前の詳細ページURLが使えなくなるため、実際の運用開始後はなるべく変更しません。

## 任意項目の扱い

詳細ページでは、次のいずれかに該当する項目をセクションごと表示しません。

- 項目が授業オブジェクトに存在しない
- 文字列が空文字 `""`
- 任意の文字列または配列が `null`
- 配列が空配列 `[]`
- 配列内に有効な項目がない
- 画像の `src` が空

「情報がありません」「未登録」などの代替表示は行いません。授業ごとに情報量が異なっても、存在する情報だけでページが完結します。

## 時間割・一覧から詳細ページへ移動する仕組み

時間割と授業一覧の授業名リンクは、共通して次の形式で授業IDを渡します。

```text
course.html?id=web-programming
```

`js/course-detail.js` がURLの `id` を取得し、`data/courses.json` の `courses` 配列から同じIDの授業を探して表示します。IDがない場合や一致する授業がない場合は、ページを崩さず「授業が見つかりません」と `courses.html` へ戻るリンクを表示します。

ルートの `index.html` は時間割の日表示から始まります。授業一覧は `courses.html` にあり、どちらもヘッダーの「時間割」「授業を探す」から相互に移動できます。`timetable.html` と `timetable.html?date=YYYY-MM-DD` も共有済みURLとの互換性のためそのまま利用できます。週間表示では `view=week` をURLへ保持するため、授業詳細からブラウザで戻った場合も元の週間表示へ戻ります。

### 個人時間割のデモ

現在の開発・検証用GitHub Pagesは、クエリなしまたは `?demo=1` で `data/demo/` の架空データを使います。4段階の個人時間割設定、必修反映、競合、授業入れ替え、保存・復元を確認でき、`?demo=0` で通常データへ切り替えられます。画面上部にデモ表示と通常版への導線を出します。デモ設定は `classview.demo.personalTimetable.profile` に保存され、通常版の個人設定とは共有しません。デモには116科目を用意し、1〜3年・各2所属組で多数の選択候補、複数時限、必修との競合を確認できます。デモの学期日付・授業・講師・所属組はすべて動作確認用で、学校の正式情報ではありません。学生向け正式公開へ移行する際は `js/timetable.js` の `DEMO_DEFAULT_ENABLED` を `false` にします。

デモ科目・時間割を定義済みのカタログから再生成する場合は、リポジトリルートで `node tools/course-importer/tools/generate_demo_personal_timetable_data.js` を実行します。通常モードの `data/courses.json` と `data/timetable/` は変更しません。

## GitHub Pagesでの公開方法

このサイトはビルド処理を必要としないため、`main` ブランチのルートをそのまま公開元にできます。対象リポジトリは次のURLです。

```text
https://github.com/rara2g4/ClassView
```

### 1. GitHubへpushする

まだリポジトリを取得していない場合は、最初にcloneします。

```bash
git clone https://github.com/rara2g4/ClassView.git
cd ClassView
```

変更したファイルをリポジトリ内へ配置したあと、差分を確認し、reviewした個別ファイルだけをstageしてpushします。`data/`、`js/` 等のdirectory全体をまとめてstageしません。

```bash
git status --short
git diff -- path/to/changed-file
git add -- path/to/reviewed-file-1 path/to/reviewed-file-2
git diff --cached --name-only
git diff --cached
git commit -m "Update ClassView"
git push origin main
```

`path/to/...` は実際に差分をreviewした個別ファイルへ置き換えます。画像を追加した場合も、確認した画像ファイルを個別に指定します。管理ツールの「ClassViewへ公開」はpublisher allowlist内の公開dataだけを自動選択し、リポジトリ全体を一括追加しません。

すでにclone済みの場合は、`git clone` は不要です。pushが拒否された場合は、リモート側の更新を確認してから取り込んでください。

### 2. GitHub Pagesを有効化する

1. GitHubで `rara2g4/ClassView` リポジトリを開きます。
2. **Settings** を開きます。
3. 左側の **Pages** を選択します。
4. **Build and deployment** の **Source** で **Deploy from a branch** を選択します。
5. ブランチに `main`、フォルダーに `/(root)` を選択します。
6. **Save** を押します。

設定後は `main` ブランチへ変更をpushするたびに、ルートにある `index.html` からサイトが公開されます。詳しい画面構成は[GitHub公式の公開元設定手順](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)を参照してください。

### 3. 公開URLを確認する

このリポジトリの想定公開URLは次のとおりです。

```text
https://rara2g4.github.io/ClassView/
```

実際に有効になったURLは、リポジトリの **Settings → Pages** に表示されます。公開処理の進行状況やエラーは、リポジトリの **Actions** に作成される `pages build and deployment` の実行履歴で確認できます。

初回公開や更新のpush直後は、公開URLへ反映されるまで数分かかることがあります。完了前に古いページや404が表示された場合は、少し待ってから再読み込みしてください。

### 4. JSON更新後の反映を確認する

1. `data/courses.json` を更新します。
2. ローカルサーバーで一覧と詳細を確認します。
3. 変更をcommitし、`main` ブランチへpushします。
4. GitHub Actionsの公開処理が完了するまで待ちます。
5. 公開サイトを通常どおり再読み込みし、内容を確認します。
6. 必要に応じて次のURLを直接開き、公開中のJSON内容を確認します。

```text
https://rara2g4.github.io/ClassView/data/courses.json
```

JSON取得は`cache: "no-cache"`で再検証するため、学生にキャッシュ削除や強制再読み込みを求めません。調査時だけURL末尾に任意のクエリを付けて内容を比較できます。

```text
https://rara2g4.github.io/ClassView/data/courses.json?check=20260808
```

### GitHub Pages向けのパス設計

- `index.html`、`courses.html`、`course.html`、`timetable.html`、CSS、JavaScriptはすべて相対パスで参照しています。
- `data/site-version.json`を`no-cache`で確認し、CSSとページJavaScriptへ同じ`?v=<公開version>`を付けます。同じ公開内ではURLが安定し、公開versionが変わると別URLになります。
- 管理ツールからデータを公開する場合はsite versionを自動更新します。CSSやJavaScriptを開発者が直接更新する場合も、HTML全部ではなく`data/site-version.json`の1値だけを同じcommitで更新します。
- 時間割manifestは`no-cache`で確認し、manifestの`version`を`periods.json`と月別JSONのURLへ付けます。
- `courses.json`と`course-works.json`も`no-cache`で再検証します。
- JSONは各HTMLの現在位置を基準に `data/courses.json` を解決します。
- 詳細リンクは `course.html?id=授業ID` の相対URLです。
- `.nojekyll` により、Jekyll変換を行わず静的ファイルをそのまま公開します。
- ファイル名と授業IDは大文字・小文字を区別して扱ってください。

このため、ローカルの `http://localhost:8000/` と、リポジトリ名を含む `https://rara2g4.github.io/ClassView/` の両方で同じ構成を使用できます。
