"use strict";

const assert = require("node:assert/strict");
const personal = require("../../../js/personal-timetable.js");
const ui = require("../../../js/personal-timetable-ui.js");
const { courses } = require("../../../data/courses.json");
const official = require("../../../data/timetable/manifest.json");
const source = require("../../../data/presentation-enrollment.json");

const homerooms = [1, 3].map((grade) => ({
  id: `presentation-grade-${grade}`, grade, label: "所属組の判定なし",
}));
const manifest = { ...official, homerooms, termPeriods: [{ term: "second", ...source.sourcePeriod }] };
const dataVersion = { site: null, timetable: official.version };
const entries = personal.flattenTimetableDays(source.days).map((entry) => ({ ...entry, homeroomIds: [] }));
const id = (title) => courses.find((course) => course.title === title).id;
const cad = id("CAD/CAM演習1");
const robot = id("ロボット工学1");
const python = id("Python1");
const game = id("ゲームデザイン1");

const profile = (manualSelectedCourseIds, grade) => personal.createProfile({
  academicYear: "2026", term: "second", grade, homeroomId: `presentation-grade-${grade}`,
  manualSelectedCourseIds, dataVersion,
}).profile;

function build(manualSelectedCourseIds, compareDates, grade = 1) {
  return ui.buildModel({
    manifest, dateKey: "2026-12-02", courses, entries, compareDates, dataVersion,
    profileLoad: { status: "ready", profile: profile(manualSelectedCourseIds, grade) },
  });
}

assert.equal(source.timetableVersion, official.version);
assert.equal(personal.periodContextForDate("2026-12-02", official).valid, false);
assert.equal(build([cad, robot], true).conflicts.enrollmentConflicts.length, 0);
assert.equal(build([cad, robot], false).conflicts.enrollmentConflicts.length, 1);
const scheduled = build([cad, robot, python], true);
assert.equal(scheduled.conflicts.candidateStates.find((entry) => entry.courseId === game).selectable, false);
assert.deepEqual(ui.replaceManualSelection(scheduled, game).removedCourseIds, [python]);
assert.ok(scheduled.filteredCourseIds.includes(robot));
assert.ok(scheduled.filteredCourseIds.includes(cad));
const thirdYear = build([], true, 3);
assert.deepEqual(
  new Set(thirdYear.conflicts.candidateStates.filter(({ eligible }) => eligible).map(({ courseId }) => courseId)),
  new Set(entries.filter(({ kind }) => kind === "class").map(({ courseId }) => courseId)),
);
const thirdYearScheduled = build([python], true, 3);
assert.deepEqual(ui.replaceManualSelection(thirdYearScheduled, game).removedCourseIds, [python]);
console.log("Presentation enrollment uses dated rows, isolates alternating classes and includes all three grades for third-year students.");
