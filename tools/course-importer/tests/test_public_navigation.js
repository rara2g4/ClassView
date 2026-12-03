"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const repoRoot = path.resolve(__dirname, "../../..");
const read = (filePath) => fs.readFileSync(path.join(repoRoot, filePath), "utf8");

const indexHtml = read("index.html");
const coursesHtml = read("courses.html");
const timetableHtml = read("timetable.html");
const courseHtml = read("course.html");
const courseListSource = read("js/course-list.js");
const courseDetailSource = read("js/course-detail.js");

// ルートは個人時間割を入口とし、授業一覧のロジックを読み込まない。
assert.match(indexHtml, /class="page-shell timetable-page"/);
assert.match(indexHtml, /class="timetable-view-switch"[^>]+hidden/);
assert.match(indexHtml, /id="week-view-button"[^>]+aria-pressed="true"/);
assert.match(indexHtml, /id="personal-mode-button"[^>]+aria-pressed="true"/);
assert.match(indexHtml, /data-site-src="js\/timetable\.js"/);
assert.doesNotMatch(indexHtml, /data-site-src="js\/course-list\.js"/);

// 授業一覧は専用URLに残り、ナビゲーションから相対パスで到達できる。
assert.match(coursesHtml, /class="page-shell catalog-page"/);
assert.match(coursesHtml, /id="course-list"/);
assert.match(coursesHtml, /data-site-src="js\/course-list\.js"/);
for (const html of [indexHtml, timetableHtml, courseHtml]) {
  assert.match(html, /href="courses\.html"[^>]*>[^\n]*<span>授業を探す<\/span><\/a>/);
}
assert.match(coursesHtml, /href="courses\.html" aria-current="page">[^\n]*<span>授業を探す<\/span><\/a>/);
for (const html of [indexHtml, coursesHtml, timetableHtml, courseHtml]) {
  assert.match(html, /href="index\.html" aria-label="ClassView 時間割">ClassView<\/a>/);
  assert.doesNotMatch(html, /href="\/courses\.html"/);
}
for (const html of [coursesHtml, courseHtml]) {
  assert.match(html, /href="index\.html\?scope=personal">[^\n]*<span>自分の時間割<\/span><\/a>/);
}

// timetable.htmlと日付queryを処理する共通スクリプトは維持する。
assert.match(timetableHtml, /data-site-src="js\/timetable\.js"/);
assert.match(read("js/timetable.js"), /new URLSearchParams\(window\.location\.search\)/);

// 一覧カードは授業名そのものを正式なリンクにし、冗長な詳細リンクを置かない。
assert.match(courseListSource, /element\("a", "course-card__title-link", titleText\)/);
assert.match(courseListSource, /titleLink\.href = courseDetailUrl\(course\.id\)/);
assert.match(courseListSource, /course\.html\?id=\$\{encodeURIComponent\(courseId\)\}/);
assert.doesNotMatch(courseListSource, /element\("a", "course-card__link"/);
assert.doesNotMatch(courseListSource, /"詳細を見る"\)/);

// 詳細ページの「授業一覧へ戻る」も移行先を参照する。
assert.match(courseDetailSource, /const courseListUrl = returnUrl \|\| "courses\.html"/);
assert.doesNotMatch(courseDetailSource, /\.\/data\/demo\//);
assert.match(courseDetailSource, /履修選択へ戻る/);
assert.match(courseDetailSource, /dataset\.courseReturn/);

// 履修選択のボタンと授業詳細リンクは独立した操作として扱う。
const wizardSource = read("js/personal-timetable-wizard.js");
assert.match(wizardSource, /element\("article", `personal-wizard-card/);
assert.match(wizardSource, /element\("button", "personal-wizard-card__select"\)/);
assert.match(wizardSource, /element\("a", "personal-wizard-card__detail-link"\)/);
assert.match(wizardSource, /card\.append\(selectButton, detailLink\)/);

console.log("Public navigation tests passed.");
