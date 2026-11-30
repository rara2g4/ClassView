((global) => {
  "use strict";

  const personal = global.ClassViewPersonalTimetable;
  const dayNames = ["", "月", "火", "水", "木", "金", "土", "日"];
  const slotKey = ({ weekday, period }) => `${weekday}:${period}`;
  const slotLabel = ({ weekday, period }) => `${dayNames[weekday]}曜${period}限`;
  const element = (tag, className = "", text = "") => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  const organize = (model, periods, filters) => {
    const entries = model.periodEntries.flatMap((entry) => {
      const slot = personal.slotFromEntry(entry);
      return slot ? [{ entry, slot }] : [];
    });
    const days = [...new Set(entries.map(({ slot }) => slot.weekday))].sort((a, b) => a - b);
    const periodNumbers = [...new Set([
      ...Object.keys(periods).map(Number),
      ...entries.map(({ slot }) => slot.period),
    ])].sort((a, b) => a - b);
    const selected = new Map(model.enrollment.items.map((item) => [item.courseId, item]));
    const states = new Map(model.conflicts.candidateStates.map((item) => [item.courseId, item]));
    const courses = new Map(model.courses.map((course) => [course.id, course]));
    const visible = new Set(personal.filterCandidateCourses({
      courses: model.courses,
      entries: model.periodEntries,
      gradeFilter: filters.grade,
      categoryFilter: filters.category,
      categoryOptions: model.categoryOptions,
      preserveCourseIds: model.enrollment.effectiveCourseIds,
    }).visibleCourseIds);
    const bySlot = new Map();
    const visibleIds = new Set();
    for (const { entry, slot } of entries) {
      if (entry.kind !== "class" || !visible.has(entry.courseId)) continue;
      const candidate = states.get(entry.courseId);
      const matches = personal.matchEnrollmentAudience(entry, model.profile, selected.get(entry.courseId)?.required).matches;
      // Show other cohorts only when exploring another grade or all grades. Do not
      // display another cohort's time as a selectable slot of an eligible course.
      if (!matches && (candidate?.eligible || selected.has(entry.courseId) ||
        filters.grade === model.profile.grade || !personal.matchesGradeFilter(entry, filters.grade))) continue;
      const key = slotKey(slot);
      if (!bySlot.has(key)) bySlot.set(key, new Map());
      if (!bySlot.get(key).has(entry.courseId)) bySlot.get(key).set(entry.courseId, entry);
      visibleIds.add(entry.courseId);
    }
    const rank = (id) => selected.get(id)?.required ? 0 : selected.has(id) ? 1 : states.get(id)?.eligible ? 2 : 3;
    const candidates = (slot) => [...(bySlot.get(slotKey(slot)) || [])].sort(([left], [right]) =>
      rank(left) - rank(right) || (courses.get(left)?.title || left).localeCompare(courses.get(right)?.title || right, "ja"),
    );
    const booked = new Map();
    for (const { courseId, slots } of model.conflicts.slotsByCourse) {
      if (!selected.has(courseId)) continue;
      for (const slot of slots) {
        const key = slotKey(slot);
        if (!booked.has(key)) booked.set(key, []);
        booked.get(key).push(selected.get(courseId));
      }
    }
    return { days, periodNumbers, periods, candidates, booked, visibleCount: visibleIds.size, selectedCount: selected.size };
  };

  const table = (week, className, label, populate, showTimes = false) => {
    const grid = element("table", className);
    grid.append(element("caption", "visually-hidden", label));
    const head = grid.createTHead().insertRow();
    const periodColumn = element("th", "personal-week-period", "時限");
    periodColumn.scope = "col";
    head.append(periodColumn);
    week.days.forEach((weekday) => {
      const th = element("th", "", dayNames[weekday]);
      th.scope = "col";
      head.append(th);
    });
    const body = grid.createTBody();
    week.periodNumbers.forEach((period) => {
      const row = body.insertRow();
      const th = element("th", "personal-week-period", `${period}限`);
      th.scope = "row";
      const time = week.periods[period];
      if (showTimes && time) th.append(element("span", "personal-week-time", `${time.start}–${time.end}`));
      row.append(th);
      week.days.forEach((weekday) => populate(row.insertCell(), { weekday, period }));
    });
    return grid;
  };

  const preview = (week, courseFor, jumpToSlot) => {
    const summary = element("p", "personal-preview-count", `${week.selectedCount}科目・${week.booked.size}コマ`);
    const previewTable = table(week, "personal-week-table personal-preview-table", "選択中の週間時間割", (cell, slot) => {
      const entries = week.booked.get(slotKey(slot)) || [];
      const button = element("button", `personal-weekly-item${entries.length ? " has-courses" : ""}`, entries.length ? "" : "—");
      button.type = "button";
      button.dataset.jumpSlot = slotKey(slot);
      const names = entries.map(({ courseId, required }) => `${courseFor(courseId).title || courseId}${required ? "（必修）" : ""}`);
      button.setAttribute("aria-label", `${slotLabel(slot)} ${names.join("、") || "空き"}`);
      entries.forEach(({ courseId, required }) => {
        const course = courseFor(courseId);
        const item = element("span", `personal-preview-course${required ? " is-required" : ""}`, course.title || courseId);
        item.dataset.courseId = courseId;
        item.dataset.tone = global.ClassViewLayout?.courseTone(course.category) || "neutral";
        if (required) item.append(element("small", "", "必修"));
        button.append(item);
      });
      button.addEventListener("click", () => jumpToSlot(slot));
      cell.append(button);
    });
    return [summary, previewTable];
  };

  global.ClassViewPersonalTimetableWeek = Object.freeze({ dayNames, organize, preview, slotKey, slotLabel, table });
})(globalThis);
