# ClassView Project Status

> Status: **Human-reviewed project documentation / current snapshot**
>
> Last verified: 2026-10-14 JST
>
> Personal timetable Phase 1と`termPeriods` / homeroom contractは`1f4b3bd4cf63a3b42aebfae4c7de554e51fee416`までにmainへ統合済み。Phase 2のproduction UIもcurrent sourceへ実装した。branch、HEAD、origin/main、ahead / behind等の可変なGit状態は作業開始時にGitで再確認する。

この文書は「現在どこまで実装されているか」を短時間で把握するためのもの。domain detail は [`DOMAIN_RULES.md`](DOMAIN_RULES.md)、構造は [`ARCHITECTURE.md`](ARCHITECTURE.md) を参照する。実装と矛盾する場合は Schema、code、test、Git 管理設定、実データを再確認する。

## Implemented

### Public site

- GitHub Pages 向け static HTML/CSS/JavaScript/JSON 構成
- root `index.html` と `timetable.html` の日別・週別時間割
- 前日/今日/翌日、前週/今週/翌週、`?date=YYYY-MM-DD`、`view=week`
- 公開4ページ共通の外観（システム・ライト・ダーク）、表示密度、文字サイズ設定と端末内保存
- 最初に個人時間割を表示し、PCは週、スマートフォンは日を標準とする。学校全体では週間表示を使い、月間カレンダーで選んだ日を含む週へ移動する。スマートフォンの週間表示では選んだ曜日を展開する
- メインナビゲーションは「自分の時間割」と「授業を探す」。学校全体の時間割は、表示設定の近くにある補助ナビゲーションから開ける
- 4つの公開ページでは、表示設定ボタンの近くに開くメニューで外観・表示密度・文字サイズを切り替えられる
- PCの学校全体の週間表は、授業名を中心にしたコンパクトな一覧で表示する。「学年・教室を表示」で対象・教室・講師・補足を展開できる
- desktop 週間表と mobile 曜日 accordion
- course ID がある時間割 entry から授業詳細への link
- `courses.html` の 57 授業表示、keyword search、分野・授業形式 filter
- `course.html` の条件付き詳細表示。空の optional section は非表示
- `credits` / `totalHours` がある場合だけ単位・時間表記を表示
- course/year に一致する works の画像、外部 link、画像+link 表示と lightbox
- 共通 Google Form への course ID、title、academicYear の prefill link
- `site-version.json` と timetable manifest version による cache 更新

### Personal timetable foundation — Phase 1

- DOM 非依存の profile validation、固定keyによるversioned `localStorage` save/load、effective enrollmentで必須のperiod reconcile
- current course/timetable dataからの必修導出と、manual/stale/effective enrollment の区別
- 履修対象の学年・所属組に基づく曜日・時限単位の複数時限 conflict、required/manual conflict source、required-required data error の検出。3年生は1〜3年向けの授業を手動選択でき、初期状態では全学年の候補を表示する
- non-class entry visibility、`grades` と正式10 categoryのcandidate filter
- profile未設定、破損・schemaVersion欠落/型不正、validな未対応future schema version、storage利用不能/read/write failureの状態分離
- production pageのdata loading、profile setup、個人/学校全体切替、4段階wizardへ接続済み。STEP 3はPCの週間グリッドとスマートフォンの曜日・時限切替を持ち、絞り込み、同一授業の強調表示、個人時間割プレビュー、影響時限付きの一括入れ替え、Undo・リセットに対応
- 授業名を含むカード本体で履修を選択・解除し、カード端の書類アイコンから既存`course.html`へ移動できる。正式用・発表用を分離した`sessionStorage`の下書きから、再読み込み後や同じタブで編集を再開するときにもSTEP、identity、選択内容、曜日・時限、絞り込み、Undo履歴、scroll位置を復元する。確定前のprofileは変更しない
- 確認・保存では、選んだ授業と必修をPCの週間表またはスマートフォンの曜日別一覧で確認できる。授業カードの分野色は授業選択と共通

### Course and syllabus management

- course Schema、template、57 件の public courses、archive document
- PDF の単一/連続ページ抽出（最大 20 ページ）
- current prompt、Schema、template をまとめた ChatGPT 用変換指示生成
- strict/support mode
- `explicit` / `inferred` / `proposed` / `timetable` / `missing` metadata 検証
- inferred の人間確認と proposed の accepted/edited/rejected review
- Schema、ID 一致、公開/archived ID 重複、検証後改変の拒否
- backup と atomic write による新規登録・編集
- 次年度版作成、archive、restore、permanent delete
- course の `academicYear` は任意 key で、文字列値を4桁 ASCII 数字 `YYYY` に制約。`null` は維持

### Timetable management

- `openpyxl` による annual Excel parser
- formula date、merged cell、period block、parallel lesson の処理
- variant、group、instructor、status token の分離
- subject/item/group の明示 mapping と versioned default config
- exact candidate 表示、未登録 course 作成 flow、special/event/exam/holiday/other 分類
- previous snapshot との差分、blocking/warning/reference、対象期間別 save 判定
- month/manifest/periods Schema 検証、backup、atomic write、rollback
- runtime config/snapshot/metadata がない clone で default/public data を使う fallback

### Feedback management

- public course から共通 Google Form への prefill link
- Google Forms の自由記述回答・旧アンケート回答 CSV の header 検証、UTF-8 読込、正規化、重複排除
- feedback input の `YYYY` / `YYYY年度` を正規化し、private/public data の授業年度を4桁 ASCII 数字で検証・保存
- course/year 別 aggregate、非受講回答の集計除外
- 個別回答、要確認 issue、status、職員 memo
- 3 件以上の eligible response から個人情報・自由記述を除外した public summary を生成
- private store と public summary の分離

### Student works management

- course works を course Schema から分離した JSON/Schema
- 画像のみ、外部 URL のみ、画像+URL
- add/edit/delete/reorder、preview、backup
- JPEG/PNG/WebP の signature、size、dimensions と保存 path 検証
- external HTTP(S) URL と掲載確認の検証
- rollover/archive/delete で works を暗黙に copy/delete しない
- works の必須 `academicYear` key は `null` または4桁 ASCII 数字 `YYYY` に制約

### Windows and publish

- localhost 専用 Flask app、単一起動、health、graceful shutdown
- PyInstaller one-file/no-console build scripts
- Git 管理された `tools/course-importer/dist/ClassView管理ツール.exe`
- repository/remote/branch/ahead-behind/staged path の検査
- explicit allowlist stage、commit、通常 push
- remote 先行/diverge/予期しない staged file で公開停止
- data publish 時の site version 更新

## In progress / partial

- `totalHours` は現行シラバスで「実時間としての合計 n 時間」と扱う Temporary interpretation が人間レビュー済み。来年度以降の形式変更可能性があるため、Schema の `provisional: true` は維持する。
- public feedback summary は生成・publish できるが、public site で読み込んで表示する JavaScript は未実装。
- works pipeline は実装済みだが、現在 tracked の 8 件はすべて架空の表示確認 sample。実在の学生作品運用へは未移行。
- 学校全体の閲覧用時間割は提供PDFの2週分。Excelの年間取り込みには従来の確認作業が残る。
- keyword classification の human-confirmation 方針は Project rule として決定済みだが、現行 parser は「説明会」「休暇」等の一部 keyword から `event` / `holiday` 等を直接確定し、専用確認 gate なしで保存可能な場合がある。
- 個人時間割のdomain/storage Phase 1、前提public contract、B案4段階UIのproduction data loading接続を実装済み。現在の正式term境界日は未設定のため、学校全体表示を維持しつつ個人設定の完了を制限する。
- 中間発表の履修候補はPDFに掲載された実枠から作成し、学年を使った手動選択を実演できる。架空データの切替は廃止した。

### 2026年12月の中間発表用データ

- 先に提供されたPDFから11月30日〜12月6日の授業101枠と12月2日3・4限の合同企業説明会を転記した。追加のPDFから12月7日〜13日の授業114枠を反映した。後者には12月9日の卒業制作と12月13日の日曜授業4枠が含まれる。時限枠に記載されていない備考は日付単位で保存した。
- 先に提供されたPDF全9ページ（11月23日〜翌年1月24日）から、同じ曜日・時限で複数週に現れた枠と「隔週」と明記された枠を履修候補に採用した。63科目・494枠。12月14日のセキュリティ応用の課外授業、卒業制作の発表に伴う枠、通常枠を確認できない単発枠は候補から除外した。通常枠を確認できなかったキャリアデザイン4は検索用の基本情報のみ登録した。
- 基本情報1は年度、対象学年、担当姓が一致する既存シラバス `kihon` に対応づけた。同名の `kihon2` も保持した。ドローン特講[B]は既存の明示マッピングを使用した。異なる番号や複合表記は別授業として基本情報のみ追加した。
- 発表版の授業検索・履修選択では、`data/presentation-course-groups.json` に授業IDごとに記録した6分類を使う。進級制作や卒業制作は「その他」に含める。週表示は授業や行事の登録がない土日を省く。
- 63科目の授業詳細に、発表用時間割と同じ版の掲載曜日・時限、授業時間、教室、補足、日付別の開講枠を表示する。シラバス由来の概要・到達目標・授業の進め方とは別の開講情報として扱う。
- 授業紹介が空の科目は `data/course-detail-samples.json` の本文を参考例として表示できる。時間割に掲載される5科目の詳細では、同ファイルの `referenceCourseId` で関連づけた授業の紹介と画像付き制作例を、架空の参考例として表示する。授業名・担当・開講情報は時間割側の科目を使い、正式な紹介が登録された場合はその内容を優先する。
- PDFの掲載範囲は発表用の選択可能範囲とし、正式な学期境界や所属組は空のままにした。履修候補データの版が時間割と一致する場合だけ発表用の設定を使う。旧デモおよび正式用のプロフィールは引き継がない。

## Planned / known next steps

### Formal roadmap: personal timetable

個人時間割は正式roadmapであり、Phase 1のUI非依存logic/storage contractとB案のproduction UIを実装済みである。学校全体時間割との切替、初回/変更設定、4段階wizard、曜日・時限focus、週間summary、conflict説明とmanual授業の確認付き入れ替えをpublic pageへ接続した。詳細なProject ruleは[`DOMAIN_RULES.md`](DOMAIN_RULES.md#personal-timetable--project-rule--phased-implementation)、製品上の位置づけは[`PRODUCT_VISION.md`](PRODUCT_VISION.md#personal-timetable--current-implementation)、構造は[`ARCHITECTURE.md`](ARCHITECTURE.md#personal-timetable--phase-1--phase-2-current-implementation)を参照する。

Human UX review 用 prototype は production の Current implementation ではない。正式categoryの管理・validationと、A/B/C等の授業内groupを学生へ割り当てる方法は引き続き設計・判断が必要である。machine-readable term sourceはmanifestの明示 `termPeriods` として実装済みだが、現在年度の正式境界日は未設定である。

### Planned data replacement before production

現在の `data/courses.json` は開発・表示確認用の非本番 dataset であり、正式公開前に実際の学校授業・正式シラバス由来の data へ全面置換する。現在の非本番 course 群を本番 data の source にしない。切替時期・担当・review 手順は未決定である。

### Operational next steps

- annual timetable 全年保存には残る14 blockingの人間reviewが必要。
- 実在する学生制作物へ移行する場合は、掲載許可、`academicYear`、削除要請対応のproject ruleを満たす運用を準備する。
- feedbackの学生還元はDesired future directionであり、具体的公開基準が決まるまでは実装確定事項にしない。

## Current development data snapshot

### Current snapshot

次の件数は feature implementation baseline と current repository data の確認値であり、恒久的な Project rule ではない。

| Item | Current value |
| --- | --- |
| `data/courses.json` | 119 courses（既存57件、PDF由来の基本情報62件） |
| `data/archived-courses.json` | 0 courses |
| Course fields present in data | 21 Schema fields（optional は course ごとに異なる） |
| Current course measurement values | `credits` 0 courses / `totalHours` 0 courses（開発用仮値は除去済み） |
| Course/works academicYear format | non-null値はすべて4桁 ASCII 数字。Schema適合 |
| `data/course-works.json` | 8 fictional samples / 7 courses |
| `data/course-feedback-summary.json` | 不存在 |
| Timetable manifest | academic year `2026`、正式期間・所属組は未設定、`2026-11` と `2026-12` |
| Public timetable range | 2026-11-30〜2026-12-13、14日、217枠 |
| Public timetable kinds | `class` 215、`event` 2 |
| Public homeroom scope | 全枠未確認 |
| Default timetable mapping | subjects 45、items 1、canonical groups 4、group mappings 4、homerooms 2 |

course title には `[A]`〜`[D]` を含むものがあるが、course Schema に独立 variant field はない。public timetable は variant を `courseVariantTags`、group を `groupTags` に分離する。

defaultの1組、2組、A組、B組は現在の設定値であり、永続的な固定group一覧ではない。groupは年度・学校運用に応じて設定と明示mappingで変更する。

### Project rule

現在の course/works dataset は開発・表示確認用の非本番 data である。現在の course 群を正式学校データとして再利用せず、本番 dataset は実際の学校授業・正式シラバス・掲載許可済み制作物を基に準備する。Commit A 前の開発用 `credits` / `totalHours` 仮値は現在の `data/courses.json` に残していない。

## Local operational state

次は 2026-08-28 に検査した PC の状態であり、Git clone からは復旧しない。

| Local-only item | Inspected state | Notes |
| --- | --- | --- |
| `Timetable_edit.xlsx` | repository root に存在 | ignored。219,887 bytes、SHA-256 `7115DCF3C2445B3899B88918386A336D365EC2A9871DCF4B82731B12B997A012` |
| workbook | `2025通年時間割` | 23 columns、2303 rows、172 merged ranges。read-only 検査 |
| `runtime/timetable/config.json` | 存在 | subjects 45、items 1、canonical groups 4、group mappings 4 |
| `runtime/timetable/last-import.json` | 存在 | 84-entry snapshot |
| `runtime/timetable/import-metadata.json` | 存在 | confirmed range 2025-04-21〜2025-04-25 |
| `feedback-data/feedback.json` | 存在 | private 内容・回答本文はこの文書に記録しない |
| `backups/` | 存在 | Git 管理外。過去の復旧履歴 |
| `logs/` | 存在 | Git 管理外。公開対象外 |
| `.venv/` | 存在 | requirements から再生成可能 |
| `build/` | 存在 | Git 管理外。再生成可能 |

Git clone は public data、default mapping、source、tests、docs、current exe を復旧するが、上表の private/operational history は復旧しない。

PC移行時の確認手順とGit cloneで復旧しない項目は [`PC_MIGRATION_CHECKLIST.md`](PC_MIGRATION_CHECKLIST.md) を参照する。完全なcurrent test command一覧は [`DEVELOPMENT_RULES.md` の Full automated check](DEVELOPMENT_RULES.md#full-automated-check) をsource of truthとする。

## Current Excel dry-run

現 `Timetable_edit.xlsx` を正式 parser で本番保存せず解析した結果。

### Annual: 2025-04-01〜2026-03-31

- 343 dates / 1,281 entries
- class 1,250（mapped 1,197 / unmapped 53）
- event 12、exam 14（mapped 11 / unmapped 3）、holiday 4、special 1
- blocking 14: unregistered subject 8、unknown group 4、empty exam name 2
- warning 31、reference 62
- `canSave: false`

### Confirmed week: 2025-04-21〜2025-04-25

- 5 dates / 84 entries
- class 83 / special 1
- workbook 全体の blocking 14、warning 31、reference 62 は preview に保持
- save range 内は blocking 0、warning 0、reference 4
- `canSave: true`

dry-run は Excel を編集せず、public JSON の save/publish も実行していない。

## Tests

2026-10-14、personal timetable Phase 2 production UI接続後のcurrent sourceでfull automated checkを確認。

- Python `unittest`: 189 tests OK
- JavaScript test files: 10 passed（personal timetable domain/storage/UI を含む）
- repository JavaScript `node --check`: 26 files passed
- JSON parse: 16 files passed
- Course Schema: 57 courses passed
- Archived course Schema: 0 courses passed
- Course works Schema: 8 works passed
- Timetable manifest Schema: academic year `2025` passed。`YYYY-YYYY` の別 contract も test 済み
- Template Schema: passed
- site-version contract: passed
- browser/management UI validation: `2025`、`0000`、空欄を許可し、期間表記、2桁、`年度` 付き、全角数字を拒否することを確認
- EXE smoke: health、管理画面、同梱 UI、外部 Schema 読み込み、graceful shutdown passed
- Python suite は course/Schema、syllabus importer、feedback、works、timetable、publisher temporary Git remote、single-instance、Windows build contract を含む
- JavaScript suite は editor state、course measurements、works、feedback link、navigation、personal timetable domain/storage/UI、public timetable、site loader/cache、timetable admin を含む

Current executable artifact:

- path: `tools/course-importer/dist/ClassView管理ツール.exe`
- tracked: yes
- rebuilt on 2026-12-02 for the v2 release
- size: 14,727,402 bytes
- SHA-256: `F1ED0E120E9E510CC6BE71862705C6E50A10FB0682BFC831D45653BD78D8605A`

## Known limitations

- annual timetable save は 14 blocking の人間 review が必要。
- 閲覧用時間割の掲載期間は2026年11月30日〜12月13日の2週。
- 現在のmanifestは正式な前期・後期境界日が未入力で `termPeriods: []` のため、日付からtermを解決すると `unresolved` になる。
- 個人時間割UIはclient-side/localStorageのみで、認証・account同期・server-side personalizationはない。
- public feedback summary の consumer がない。
- current works は実在作品ではない。
- keyword heuristic による一部 `event` / `holiday` 分類には、Project rule が求める専用の human-confirmation gate が未実装。
- course variant は独立 field ではなく、course title/ID と timetable mapping の組合せで表現される。
- publisher の職員向け field label に `credits` / `totalHours` が未登録で、この field だけを変更した場合は未公開変更の説明に raw key が出る。
- favicon がなく、localhost static server の `/favicon.ico` が 404 になることがある。

## Unknown / needs confirmation

- feedbackを学生へ還元する場合の具体的公開内容、匿名化基準、最小回答数、review手順、公開判断者。
- 実在制作物の卒業後の自動保持期間、一律の保存年限、詳細な権利処理手順。
- 実在制作物の `academicYear` 必須ruleをSchema、管理画面validation、運用手順のどこで強制するか。
- 現在年度の正式な前期・後期の開始日・終了日。境界日が設定されるまでtermは自動推測しない。
- 個人時間割における A/B/C 等の授業内 group の詳細運用と、所属組から分離した選択・表示方法。
- 本番course datasetへの全面置換時期、担当者、review手順、公開切替手順。
