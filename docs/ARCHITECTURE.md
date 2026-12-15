# ClassView Architecture

> Status: **Human-reviewed project documentation**
>
> Last evidence review: 2026-09-12
>
> 現在の repository、設定、データフローを説明する。未実装の構成を記載する場合は `Planned / implementation pending` と明示し、Current implementation と区別する。

## Overview

```text
                         GitHub repository / GitHub Pages
┌─────────────────────────────────────────────────────────────────┐
│ Static public site                                               │
│ HTML + css/style.css + js/*.js                                  │
│        │                                                         │
│        ├─ data/courses.json                                      │
│        ├─ data/course-works.json + assets/works/                  │
│        └─ data/timetable/{manifest,periods,YYYY-MM}.json          │
└─────────────────────────────────────────────────────────────────┘
                              ▲ explicit allowlisted publish
                              │
┌─────────────────────────────────────────────────────────────────┐
│ Local staff tool: tools/course-importer/                         │
│ Flask on 127.0.0.1 + Python services + browser UI                │
│        │                                                         │
│        ├─ PDF -> prompt -> human/ChatGPT -> review -> courses    │
│        ├─ Excel -> parse -> mapping -> review -> timetable JSON  │
│        ├─ CSV -> private feedback store -> optional public JSON  │
│        └─ works form -> validated JSON/image assets              │
│                                                                   │
│ Local-only: runtime, feedback-data, backups, logs, tmp, uploads  │
└─────────────────────────────────────────────────────────────────┘
```

## Public site

公開側は build 不要の静的サイトで、GitHub Pages の repository root から配信する。npm、frontend framework、公開 API、DB は使わない。

| Entry | Role | Main script |
| --- | --- | --- |
| `index.html` | 時間割の root entry。日表示が初期状態 | `js/timetable.js` |
| `timetable.html` | 共有 URL 用に維持する同等の時間割 entry | `js/timetable.js` |
| `courses.html` | 授業一覧、検索、分野・授業形式 filter | `js/course-list.js` |
| `course.html?id=<courseId>` | 授業詳細、単位数・時間数、制作物、feedback link | `js/course-detail.js`、`course-measurements.js`、`course-works.js`、`feedback-form.js` |

`js/site-loader.js` は `data/site-version.json` を `no-cache` で取得し、CSS と page script に同じ version query を付ける。course/works JSON は `no-cache`、時間割は manifest を `no-cache` で読み、manifest version を periods/month JSON の query に使う。

学生向けの共通ナビゲーションとタブ内の閲覧位置は `js/site-layout.js` が管理する。`css/redesign.css` は配色とレイアウトを定義し、個人・学校全体の週間表示は同じ幅の条件で表と曜日別表示を切り替える。授業詳細では、時間割から渡された日付と `entryId` を公開時間割の `courseId` と照合する。発表用の履修候補だけにある枠はPDFの候補データで照合する。

4つの公開ページは CSS の前に `js/color-themes.js` と `js/display-preferences.js` を同期読み込みし、保存済みの外観・配色・密度・文字サイズを初回描画に反映する。配色の編集画面は `css/color-preferences.css` を使う。これらを更新したときは4ページの該当 URL の `v` を更新する。

表示設定は `classview.displayPreferences` に保存する。`colors.light` と `colors.dark` はそれぞれプリセット名と任意のカスタム色を持ち、システム設定時はOSの外観に追従する。従来の設定や不正な値は対象の色設定だけを既定値に戻す。Originalは既存CSSの値を使う。配色編集中はルートのCSS変数を一時的に変更し、保存時だけ入力値を記録する。可読性のための補正は描画時に行う。

時間割の月間カレンダーは読み込み済みの entry の日付集合を参照し、月移動のための追加取得は行わない。日付の確定は既存の日別・週間表示と URL 履歴の更新処理を使う。

DOM は主に `createElement` と `textContent` で構築する。course ID は `encodeURIComponent` して detail URL に入れる。制作物 URL と画像 path は public script と Schema/管理 service の両方で制約する。

### Personal timetable — Phase 1 + Phase 2 current implementation

`js/personal-timetable.js` にDOM非依存のprofile、履修、必修導出、conflict、entry visibility、candidate filter、versioned `localStorage` logicがある。`js/personal-timetable-ui.js` はPhase 1 APIからUI用modelとatomicなmanual selection入れ替え結果を作る。`js/personal-timetable-wizard.js` はdraft UI、Undo、一時保存・復元を担当する。`js/personal-timetable-week.js` は時間割データから曜日・時限を組み立て、履修候補の週間グリッドと個人時間割を描画する。`js/timetable.js` がデータの読み込み、確定時の保存、学校全体表示との切替、正式用・発表用の保存キーと詳細URLを担当する。

MVPでもpublic siteのstatic architectureを維持し、次のbrowser内データフローを実装している。

```text
public course / timetable JSON
  + browser localStorage の個人設定
  -> client-side で必修・手動選択・対象 entry を導出
  -> conflict と candidate filter を計算
  -> 個人時間割を表示
```

- profile と履修選択は `classview.personalTimetable.profile` に端末内保存し、public API、DB、login、account sync、server-side personal data は追加しない。
- `schemaVersion: 2` の保存対象は、学年度、`first` / `second`、学年、stable所属組ID、手動選択した course ID、site/timetable data version、更新時刻である。version 1はcatalog上で一意に変換できる場合だけ移行する。
- 必修 course ID は保存せず、current course / timetable data から毎回導出する。
- 氏名、学籍番号、email 等の個人識別情報は保存しない。
- 期間変更時は前期間の手動選択を active state へ自動移植せず、再設定要求を返す。削除済み course ID は stale state として返す。
- profile 未設定、破損、未対応 schema、storage failure は別 state であり、学校全体時間割の fallback を妨げない。
- manifestの `termPeriods` を日付へ照合し、`first` / `second` / `unresolved` を解決するpure logicを持つ。年度Excel全体や表示文言へ単一termを付けず、学期境界はExcelから推測しない。
- manifestの `homerooms` catalogとentryの `homeroomIds` を所属組判定に使う。`groupTags` は表示・授業内group・compatibility用として残るが、個人時間割の判定には使わない。
- Desktopは週間グリッドと個人時間割、Mobileは曜日・時限タブの候補一覧と拡大プレビューを使う。wizard内draftはSTEP 4まで保存せず、storage/期間/profileが利用できない場合は学校全体表示へfallbackできる。
- 編集中のSTEP、identity、manual selection、曜日・時限、絞り込み、Undo履歴、scroll位置を`sessionStorage`へ保存する。正式用は`classview.personalTimetable.wizardDraft.v1`、発表用は`classview.presentation2026.personalTimetable.wizardDraft.v1`を使う。確定・明示的破棄で消去する。学期と時間割データの版を確認して復元し、profileの`localStorage`契約とは分離する。
- 発表用の適用条件はPDF由来の候補データと閲覧用時間割の版一致、および正式な学期・所属組が両方未設定であること。発表用profileは `classview.presentation2026.personalTimetable.profile` に保存する。既存の正式用・旧デモのキーは読み書きしない。

## Data

| Path | Role | Git |
| --- | --- | --- |
| `data/courses.json` | 公開授業の一覧・詳細 | tracked/public |
| `data/course.schema.json` | course 1 件の正式な機械契約 | tracked/public |
| `data/course.template.json` | AI/手入力用の course template | tracked/public |
| `data/archived-courses.json` | 公開対象外の archive course | tracked、public JS は読まない |
| `data/course-works.json` | 実際の制作物 metadata | tracked/public |
| `data/course-works.schema.json` | works document の契約 | tracked/public |
| `assets/works/` | 管理された公開画像 | tracked/public |
| `data/timetable/manifest.json` | 年度、明示学期期間、所属組catalog、公開月一覧、更新時刻、content version | tracked/public |
| `data/timetable/periods.json` | 1〜4限の時刻 | tracked/public |
| `data/timetable/YYYY-MM.json` | 日付 key ごとの時間割 entry | tracked/public |
| `data/presentation-enrollment.json` | PDF掲載範囲の発表用履修候補。表示用時間割と版を照合する | tracked/public |
| `data/timetable-*.schema.json` | manifest / periods / month の契約 | tracked/public |
| `data/site-version.json` | CSS/JavaScript cache version | tracked/public |
| `data/course-feedback-summary.json` | 任意生成の匿名化・集計済み feedback | allowlisted。現在は不存在 |

`data/courses.json` 自体の wrapper（`{"courses": [...]}`）は service/test で検証し、各 item は course Schema で検証する。

## Course management

`tools/course-importer/app.py` が Flask route と service を組み立てる。

- `importer.py`: PDF 抽出、prompt 生成、中間 JSON、Schema/metadata/review 検証、course の atomic 保存、archive、rollover
- `works_service.py`: works JSON、画像・URL検証、backup、並び替え
- `feedback_service.py`: CSV 正規化、private store、集計、issue、public summary
- `timetable_service.py`: Excel parser、正規化、mapping、diff、issue、public timetable 保存
- `publisher.py`: repository 検査、安全な sync、allowlist stage、commit、push、診断
- `single_instance.py`: Windows の二重起動防止と instance state

管理 UI は `templates/` と `static/`。公開サイトの HTML/JS/CSS とは別実装である。

## Syllabus flow

```text
PDF upload
  -> 指定した連続ページを pypdf で抽出（最大20ページ）
  -> current prompt + course Schema + template を組み立て
  -> 利用者が ChatGPT へ渡し、返却JSONを貼り付け
  -> explicit / inferred / proposed / missing を検証
  -> form編集、提案review、推察確認、preview
  -> 最終Schema・ID・重複・改変検査
  -> backup + temp file + os.replace で courses.json を保存
```

時間割から未登録 course を作る場合は `title`、`academicYear`、一意な `instructor` の候補だけを `timetable` source として渡す。シラバス内容は時間割から生成しない。

## Timetable flow

```text
Excel (.xlsx/.xlsm)
  -> openpyxl で formula用 / data_only用 workbook を解析
  -> date・period block・merged cell・並行授業を正規化
  -> subject tokens（variant / group / instructor / status）を分離
  -> explicit subject/item/group mappings を適用
  -> previous snapshot と diff
  -> blocking / warning / reference を人間review
  -> 確認期間を既存snapshotへmerge
  -> 3 Schemaを検証し、月別public JSONをatomic保存
  -> runtime config/snapshot/metadataを保存
```

parser は B、E、H、K、N、Q、T 列を各曜日 block の先頭として扱い、科目・学年・教室の 3 列を読む。時限 block は 1〜4 限で、default 時刻は `09:20-10:50`、`11:00-12:30`、`13:30-15:00`、`15:10-16:40`。

学校運用では前期・後期を別Excelにせず、同じ年度Excelへ後期分を追記して再importする。同一 `academicYear` のpublic datasetに両学期の日付が共存できる。学期境界はExcel由来データではなくschool configurationの `termPeriods` としてruntime/default configおよびmanifestで保持し、再import時に推測・上書きしない。境界未設定や期間外の日付は `unresolved` のままとする。

## Feedback flow

```text
Public course page
  -> shared Google Form prefilled link
  -> Google Sheets response destination
  -> staff downloads CSV manually
  -> admin tool validates exact/declared header aliases
  -> normalized private feedback-data/feedback.json
  -> staff aggregate / response / issue review
  -> optional aggregate-only data/course-feedback-summary.json
  -> explicit Git publish
```

生 CSV は保持しない。private store には個別回答と issue/職員メモが含まれる。public summary は自由記述、個別回答、職員メモを除外する。現在の public scripts は summary JSON を取得していないため、生成して publish しても学生向け表示にはつながらない。

## Student works

職員は course 管理画面から works metadata と任意の画像/外部 URL を登録する。service が course/year、掲載確認、画像 signature/size/dimensions、安全な保存 path、URL protocol を検証し、`data/course-works.json` と `assets/works/` を更新する。public detail は course ID と年度が一致する works だけを読み、画像のみ、link のみ、両方を表示できる。

## Publish

管理ツールでの保存後も working tree の未公開変更に留まる。明示した「ClassViewへ公開」で `publisher.py` が次を行う。

1. course/works/timetable の現在データを検証
2. repository root、remote、branch を設定と照合
3. `git fetch --prune`
4. remote が先行、diverge、予期しない staged file 等なら停止
5. allowlist 内に変更があれば `data/site-version.json` を更新
6. allowlist path だけを `git add -- <paths>`
7. staged path を再検査し、commit
8. 通常の `git push <remote> <branch>`

allowlist は course/archived/works/public-feedback/site-version、管理画像、公開時間割 JSON、時間割 Schema に限定される。HTML、CSS、JavaScript、Python、README、Excel、runtime、private feedback は管理ツールの公開対象外である。

## Windows management tool

`build_windows.ps1` は repository 内 `.venv` に requirements を導入し、PyInstaller `--onefile --noconsole` で `dist/ClassView管理ツール.exe` を作る。templates/static は exe に bundle するが、exe は `dist` の親から repository root を解決し、course data、Schema、runtime 等は repository 内外部ファイルとして読む。配布 exe は Git 管理され、`build/` と `.spec` は ignore される。

server は利用可能な `127.0.0.1` port を選び、request の remote address と Host を localhost に限定する。公開サイトからこの Flask app を呼び出す構成ではない。

## Local-only vs Git-managed

| Local-only / ignored | Purpose | Clone behavior |
| --- | --- | --- |
| `Timetable_edit.xlsx` 等の Excel | 学校の入力原本 | clone では復旧しない |
| `tools/course-importer/runtime/` | timetable mapping、snapshot、import metadata、instance state | defaults/public snapshot へ限定 fallback |
| `tools/course-importer/feedback-data/` | 個別 feedback、issue、職員メモ | clone では復旧しない |
| `tools/course-importer/backups/` | course/works/timetable/feedback の復旧履歴 | 新操作で再生成。過去履歴は clone では復旧しない |
| `tmp/`, `uploads/`, `logs/` | 一時ファイル・診断 | clone では復旧しない |
| `.venv/`, `build/`, `.spec` | 開発・build 生成物 | requirements/build script から再生成 |

Git 管理される public JSON、default mapping、source、tests、docs、現行 exe と、Git 管理外の private/operational state を混同しない。Git が clean でも別 PC の運用状態が完全復旧したとは限らない。
