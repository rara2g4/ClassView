((global) => {
  "use strict";

  const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
  const KIND_LABELS = {
    special: "特別授業",
    event: "行事",
    exam: "試験",
    holiday: "休暇",
    other: "その他",
  };
  const DAY_NAMES = ["日", "月", "火", "水", "木", "金", "土"];
  const PRESENTATION_PROFILE_STORAGE_KEY = "classview.presentation2026.personalTimetable.profile";
  const PERSONAL_DRAFT_STORAGE_KEY = "classview.personalTimetable.wizardDraft.v1";
  const PRESENTATION_DRAFT_STORAGE_KEY = "classview.presentation2026.personalTimetable.wizardDraft.v1";

  const pad = (value) => String(value).padStart(2, "0");

  const daysInMonth = (year, month) =>
    new Date(year, month, 0, 12).getDate();

  const parseCalendarDate = (value) => {
    if (typeof value !== "string") return null;
    const match = value.match(DATE_PATTERN);
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (
      year < 2000 ||
      year > 2099 ||
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > daysInMonth(year, month)
    ) {
      return null;
    }
    return { year, month, day };
  };

  const fromDate = (date) => ({
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  });

  const toLocalDate = ({ year, month, day }) =>
    new Date(year, month - 1, day, 12, 0, 0, 0);

  const formatDateKey = ({ year, month, day }) =>
    `${year}-${pad(month)}-${pad(day)}`;

  const monthKey = ({ year, month }) => `${year}-${pad(month)}`;

  const addDays = (dateParts, amount) => {
    const date = toLocalDate(dateParts);
    date.setDate(date.getDate() + amount);
    return fromDate(date);
  };

  const startOfWeek = (dateParts) => {
    const date = toLocalDate(dateParts);
    const offset = (date.getDay() + 6) % 7;
    return addDays(dateParts, -offset);
  };

  const formatGrades = (grades, gradeRaw = "") => {
    if (typeof gradeRaw === "string" && gradeRaw.trim() === "全学年") {
      return "全学年";
    }
    const values = Array.isArray(grades)
      ? [...new Set(grades.filter((value) => Number.isInteger(value) && value >= 1 && value <= 3))].sort()
      : [];
    if (values.length === 3) return "全学年";
    return values.length ? `${values.join("・")}年` : "";
  };

  const kindLabel = (kind) => KIND_LABELS[kind] || "";

  const weekDayCount = (entriesByDate, weekStart) => {
    const weekendHasEntries = [5, 6].some((offset) => {
      const entries = entriesByDate.get(formatDateKey(addDays(weekStart, offset)));
      return Array.isArray(entries) && entries.length > 0;
    });
    return weekendHasEntries ? 7 : 5;
  };

  const joinTextValues = (values, separator = "、") =>
    Array.isArray(values)
      ? values.filter((value) => typeof value === "string" && value.trim()).join(separator)
      : "";

  const compactEntryData = (entry = {}) => {
    const audience = [
      formatGrades(entry.grades, entry.gradeRaw),
      joinTextValues(entry.groupTags, "・"),
    ].filter(Boolean).join(" / ");
    const room = joinTextValues(entry.rooms);
    const instructor = joinTextValues(entry.instructors);
    return {
      title: typeof entry.subjectName === "string" && entry.subjectName.trim()
        ? entry.subjectName
        : "時間割項目",
      kind: kindLabel(entry.kind),
      audience,
      room,
      instructor,
      meta: [audience, room, instructor].filter(Boolean).join(" · "),
      courseId: typeof entry.courseId === "string" && entry.courseId
        ? entry.courseId
        : null,
    };
  };

  const toggleExpandedDateKeys = (dateKeys, targetKey) => {
    const next = new Set(Array.isArray(dateKeys) ? dateKeys : []);
    if (next.has(targetKey)) next.delete(targetKey);
    else next.add(targetKey);
    return [...next];
  };

  const expandedDateKeysForWeek = (
    currentWeekKey,
    expandedDateKeys,
    nextWeekKey,
    visibleDateKeys,
  ) => {
    if (!nextWeekKey || currentWeekKey !== nextWeekKey) return [];
    const visibleKeys = new Set(Array.isArray(visibleDateKeys) ? visibleDateKeys : []);
    return Array.isArray(expandedDateKeys)
      ? expandedDateKeys.filter((dateKey) => visibleKeys.has(dateKey))
      : [];
  };

  const courseDetailUrl = (courseId) =>
    typeof courseId === "string" && courseId
      ? `course.html?id=${encodeURIComponent(courseId)}`
      : "";


  const createKeyMappedStorage = (storage, sourceKey, targetKey) => {
    if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
      return storage;
    }
    const mappedKey = (key) => key === sourceKey ? targetKey : key;
    return {
      getItem: (key) => storage.getItem(mappedKey(key)),
      setItem: (key, value) => storage.setItem(mappedKey(key), value),
      removeItem: (key) => typeof storage.removeItem === "function"
        ? storage.removeItem(mappedKey(key))
        : undefined,
    };
  };

  const api = {
    addDays,
    daysInMonth,
    fromDate,
    toLocalDate,
    compactEntryData,
    courseDetailUrl,
    createKeyMappedStorage,
    expandedDateKeysForWeek,
    formatDateKey,
    formatGrades,
    kindLabel,
    monthKey,
    parseCalendarDate,
    startOfWeek,
    toggleExpandedDateKeys,
    weekDayCount,
  };
  global.ClassViewTimetable = api;

  if (typeof document === "undefined") return;

  const layout = global.ClassViewLayout;
  const courseDetailUrlForMode = (courseId, entry, dateKey, returnTo = "") => {
    const detailUrl = courseDetailUrl(courseId);
    if (!detailUrl) return "";
    const url = new URL(detailUrl, document.baseURI);
    url.searchParams.set("from", returnTo ? "personal" : "timetable");
    url.searchParams.set("return", returnTo || `${location.pathname}${location.search}`);
    if (dateKey) url.searchParams.set("date", dateKey);
    if (entry?.entryId) url.searchParams.set("entry", entry.entryId);
    return url.href;
  };
  const personalReturnUrl = () => {
    const url = new URL(window.location.href);
    url.searchParams.set("resumePersonal", "1");
    return `${url.pathname}${url.search}${url.hash}`;
  };
  const DATA_ROOT = new URL("./data/timetable/", document.baseURI);
  const manifestUrl = new URL("manifest.json", DATA_ROOT);
  const coursesUrl = new URL("./data/courses.json", document.baseURI);
  const personal = global.ClassViewPersonalTimetable;
  const personalUi = global.ClassViewPersonalTimetableUi;
  const contentRoot = document.querySelector("#timetable-content");
  const dateHeading = document.querySelector("#timetable-date-heading");
  const updatedAt = document.querySelector("#timetable-updated-at");
  const dayButton = document.querySelector("#day-view-button");
  const weekButton = document.querySelector("#week-view-button");
  const viewSwitch = dayButton.closest(".timetable-view-switch");
  const previousButton = document.querySelector("#previous-date-button");
  const todayButton = document.querySelector("#today-button");
  const nextButton = document.querySelector("#next-date-button");
  const pageRoot = document.querySelector(".timetable-page");
  const personalModeButton = document.querySelector("#personal-mode-button");
  const schoolModeButton = document.querySelector("#school-mode-button");
  const schoolWeekDetails = document.querySelector("#school-week-details");
  const personalSettingsButton = document.querySelector("#personal-settings-button");
  const personalProfileSummary = document.querySelector("#personal-profile-summary");
  const personalStatus = document.querySelector("#personal-timetable-status");
  const personalSaveStatus = document.querySelector("#personal-save-status");
  const personalWizardApi = global.ClassViewPersonalTimetableWizard;
  const defaultPersonalView = matchMedia("(max-width: 760px)").matches ? "day" : "week";

  const state = {
    personalView: layout.savedPersonalView(),
    selectedDate: null,
    manifest: null,
    periods: null,
    monthCache: new Map(),
    monthDocuments: new Map(),
    failedMonths: new Set(),
    availableDates: new Set(),
    mobileWeekKey: "",
    mobileExpandedDateKeys: [],
    courses: [],
    allEntries: [],
    siteVersion: null,
    profileStorage: null,
    profileLoad: { status: "unset", profile: null },
    displayMode: "personal",
    schoolWeekDetailed: false,
    gradeFilter: personal?.ALL_FILTER || "all",
    categoryFilter: personal?.ALL_FILTER || "all",
    personalModel: null,
    activeCandidateSlot: "",
    personalWizard: null,
  };

  const viewMode = () => state.displayMode === "personal" ? (state.personalView || defaultPersonalView) : "week";
  const needsPersonalSetup = () => state.displayMode === "personal" && !state.personalModel?.profile;

  const enrollmentManifest = () => state.presentation?.manifest || state.manifest;
  const enrollmentEntries = () => state.presentation?.entries || state.allEntries;
  const enrollmentCategories = () => state.presentation && state.courseGroups.size
    ? [...new Set(state.courseGroups.values())] : undefined;
  const enrollmentCourses = () => state.presentation
    ? state.courses.map((course) => ({
      ...course,
      courseType: course.courseType === "必修" ? null : course.courseType,
      category: state.courseGroups.get(course.id) || course.category,
    }))
    : state.courses;

  const readPresentation = async (manifest) => {
    if (manifest.academicYear !== "2026" || manifest.termPeriods?.length || manifest.homerooms?.length) return null;
    let data;
    try {
      data = await fetchJson(new URL("./data/presentation-enrollment.json", document.baseURI));
    } catch { return null; }
    const { startDate, endDate } = data.sourcePeriod || {};
    if (data.schemaVersion !== 1 || data.timetableVersion !== manifest.version ||
      !parseCalendarDate(startDate) || !parseCalendarDate(endDate) || startDate > endDate ||
      !data.days || typeof data.days !== "object") return null;
    return {
      manifest: {
        ...manifest,
        termPeriods: [{ term: "second", startDate, endDate }],
        homerooms: [1, 2, 3].map((grade) => ({ id: `presentation-grade-${grade}`, grade, label: "所属組の判定なし" })),
      },
      entries: personal.flattenTimetableDays(data.days).map((entry) => ({ ...entry, homeroomIds: [] })),
    };
  };

  const resetMobileWeekExpansion = () => {
    state.mobileWeekKey = "";
    state.mobileExpandedDateKeys = [];
  };

  const element = (tagName, className = "", text = "") => {
    const node = document.createElement(tagName);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  let saveNoticeTimer;
  const clearSaveNotice = () => {
    window.clearTimeout(saveNoticeTimer);
    personalSaveStatus.replaceChildren();
  };

  const showSaveNotice = () => {
    clearSaveNotice();
    const check = element("span", "personal-save-status__check", "✓");
    check.setAttribute("aria-hidden", "true");
    personalSaveStatus.append(check, element("span", "", "個人時間割の設定を保存しました。"));
    saveNoticeTimer = window.setTimeout(clearSaveNotice, 4000);
  };

  const arrayText = joinTextValues;

  const fetchJson = async (url) => {
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
    return response.json();
  };

  const resolveSessionStorage = () => {
    try {
      const storage = global.sessionStorage;
      const probeKey = "classview.personalTimetable.sessionProbe";
      storage.setItem(probeKey, "1");
      storage.removeItem(probeKey);
      return storage;
    } catch (_error) {
      return null;
    }
  };

  const validateBaseData = (manifest, periods) => {
    if (!manifest || !Array.isArray(manifest.months)) {
      throw new Error("Invalid timetable manifest");
    }
    if (!periods || !periods.periods || typeof periods.periods !== "object") {
      throw new Error("Invalid timetable periods");
    }
  };

  const loadMonth = async (key) => {
    if (!state.manifest.months.includes(key)) return null;
    if (!state.monthCache.has(key)) {
      state.monthCache.set(
        key,
        fetchJson(new URL(`${key}.json?v=${encodeURIComponent(state.manifest.version)}`, DATA_ROOT)).then((document) => {
          if (!document || document.yearMonth !== key || !document.days || typeof document.days !== "object") {
            throw new Error(`Invalid monthly timetable: ${key}`);
          }
          state.monthDocuments.set(key, document);
          state.failedMonths.delete(key);
          return document;
        }).catch((error) => {
          state.failedMonths.add(key);
          throw error;
        }),
      );
    }
    return state.monthCache.get(key);
  };

  const readMonths = async (retry = false) => {
    if (retry) {
      for (const key of state.failedMonths) state.monthCache.delete(key);
    }
    await Promise.allSettled(state.manifest.months.map(loadMonth));
    state.allEntries = state.manifest.months.flatMap((key) => personal.flattenTimetableDays(state.monthDocuments.get(key)?.days));
  };

  const readCourses = async () => {
    try {
      const [data, groups] = await Promise.all([fetchJson(coursesUrl), layout.loadCourseGroups()]);
      if (!Array.isArray(data.courses)) throw new Error("Invalid course catalog");
      state.courses = data.courses;
      state.courseGroups = groups;
      state.courseDataFailed = false;
    } catch {
      state.courses = [];
      state.courseGroups = new Map();
      state.courseDataFailed = true;
    }
    state.categoryByCourse = new Map(state.courses.map((course) =>
      [course.id, state.courseGroups.get(course.id) || course.category]));
  };

  const filterEntries = (entries, dateKey) => {
    if (state.displayMode !== "personal") return entries;
    if (!state.personalModel?.active) return [];
    const { profile, enrollment } = state.personalModel;
    const period = enrollmentManifest().termPeriods.find(({ term }) => term === profile.term);
    if (!period) return [];
    const visibilityOptions = { requiredCourseIds: enrollment.requiredCourseIds };
    return entries.filter((entry) => {
      const day = dateKey || entry.dateKey;
      return day >= period.startDate && day <= period.endDate &&
        personal.entryVisibility(
          state.presentation ? { ...entry, homeroomIds: [] } : entry,
          profile,
          enrollment.effectiveCourseIds,
          visibilityOptions,
        ).visible;
    });
  };

  const getEntriesForDate = async (dateParts) => {
    const document = await loadMonth(monthKey(dateParts));
    if (!document) return [];
    const dateKey = formatDateKey(dateParts);
    const entries = document.days[dateKey];
    return filterEntries(Array.isArray(entries) ? entries : [], dateKey);
  };

  const formatLongDate = (dateParts) =>
    new Intl.DateTimeFormat("ja-JP", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    }).format(toLocalDate(dateParts));

  const formatWeekRange = (start, end) => {
    const label = (date) => `${date.month}月${date.day}日`;
    const showYear = start.year !== new Date().getFullYear() || start.year !== end.year;
    return `${showYear ? `${start.year}年` : ""}${label(start)} – ${start.year !== end.year ? `${end.year}年` : ""}${label(end)}`;
  };

  const formatShortDate = (dateParts) => {
    const date = toLocalDate(dateParts);
    return `${dateParts.month}/${dateParts.day} ${DAY_NAMES[date.getDay()]}`;
  };

  const createBadge = (label, modifier) => {
    const badge = element("span", `timetable-entry__badge ${modifier}`, label);
    return badge;
  };

  const createEntry = (entry, dateKey, compact = false) => {
    const item = element("article", compact ? "timetable-entry timetable-entry--compact" : "timetable-entry");
    const category = state.categoryByCourse.get(entry.courseId);
    item.dataset.tone = entry.kind === "class" ? global.ClassViewLayout.courseTone(category || "") : "neutral";
    const labels = element("div", "timetable-entry__labels");
    const typeLabel = kindLabel(entry.kind);
    if (typeLabel) labels.append(createBadge(typeLabel, "timetable-entry__badge--kind"));
    if (entry.status === "tentative") {
      labels.append(createBadge("予定", "timetable-entry__badge--tentative"));
    }
    if (labels.childElementCount) item.append(labels);

    const title = element(compact ? "p" : "h4", "timetable-entry__title");
    const detailUrl = courseDetailUrlForMode(entry.courseId, entry, dateKey);
    if (detailUrl) {
      const link = element("a", "timetable-entry__link", entry.subjectName || "授業");
      link.href = detailUrl;
      link.dataset.returnKey = `${dateKey}:${entry.entryId}`;
      link.setAttribute("aria-label", `${entry.subjectName || "授業"}の授業詳細を見る`);
      title.append(link);
    } else {
      title.textContent = entry.subjectName || "時間割項目";
    }
    item.append(title);

    const schoolWeek = compact && state.displayMode === "school";
    const room = ["教室", arrayText(entry.rooms)];
    const audience = ["対象", [formatGrades(entry.grades, entry.gradeRaw), arrayText(entry.groupTags, "・")].filter(Boolean).join(" / ")];
    const facts = [
      ...(schoolWeek ? [audience, room] : [room, audience]),
      ["講師", arrayText(entry.instructors)],
      ["補足", arrayText(entry.notes)],
    ].filter(([, value]) => value);
    if (facts.length) {
      if (schoolWeek) {
        item.title = facts.map(([label, value]) => `${label} ${value}`).join(" · ");
      }
      const list = element("dl", "timetable-entry__facts");
      facts.forEach(([label, value]) => {
        const row = element("div", "timetable-entry__fact");
        row.append(element("dt", "", label), element("dd", "", value));
        list.append(row);
      });
      item.append(list);
    }
    return item;
  };

  const createMobileWeekEntry = (entry, dateKey) => {
    const data = compactEntryData(entry);
    const item = element("article", "timetable-mobile-entry");
    const category = state.categoryByCourse.get(entry.courseId);
    item.dataset.tone = entry.kind === "class" ? global.ClassViewLayout.courseTone(category || "") : "neutral";
    const detailUrl = courseDetailUrlForMode(data.courseId, entry, dateKey);
    const compact = element(
      detailUrl ? "a" : "div",
      `timetable-mobile-entry__compact${detailUrl ? " timetable-mobile-entry__compact--link" : ""}`,
    );
    if (detailUrl) {
      compact.href = detailUrl;
      compact.dataset.returnKey = `${dateKey}:${entry.entryId}`;
      compact.setAttribute("aria-label", `${data.title}の授業詳細を見る`);
    }
    const heading = element("span", "timetable-mobile-entry__heading");
    const labels = element("span", "timetable-mobile-entry__labels");
    if (data.kind) {
      labels.append(createBadge(data.kind, "timetable-entry__badge--kind"));
    }
    const title = element("span", "timetable-mobile-entry__title", data.title);
    heading.append(labels, title);
    compact.append(heading);
    if (data.meta) {
      compact.append(element("span", "timetable-mobile-entry__meta", data.meta));
    }
    if (entry.notes?.length) compact.append(element("span", "timetable-mobile-entry__meta", arrayText(entry.notes)));
    if (detailUrl) {
      const arrow = element("span", "timetable-mobile-entry__arrow", "→");
      arrow.setAttribute("aria-hidden", "true");
      compact.append(arrow);
    }
    item.append(compact);
    return item;
  };

  const sortedPeriodKeys = (entries = []) => {
    const keys = new Set(Object.keys(state.periods.periods));
    entries.forEach((entry) => keys.add(String(entry.period)));
    return [...keys].sort((left, right) => Number(left) - Number(right));
  };

  const periodLabel = (key, separator = " - ") => {
    const period = state.periods.periods[key];
    return period ? `${period.start}${separator}${period.end}` : "時刻情報なし";
  };

  const createPeriodHeader = (key, headingLevel = "h3") => {
    const header = element("div", "timetable-period__heading");
    const text = element(headingLevel, "timetable-period__label", `${key}限`);
    text.append(element("span", "timetable-period__time", periodLabel(key)));
    header.append(text);
    return header;
  };

  const emptyState = (message) => {
    const stateNode = element("div", "empty-state timetable-empty-state");
    const firstUse = needsPersonalSetup();
    stateNode.classList.toggle("timetable-empty-state--setup", firstUse);
    stateNode.append(element("p", "empty-state__title", firstUse
      ? "履修を設定すると、自分の時間割が表示されます。"
      : message));
    if (firstUse && !personalSettingsButton.disabled) return stateNode;
    const selected = toLocalDate(state.selectedDate);
    let closest = null;
    for (const key of state.availableDates) {
      const date = parseCalendarDate(key);
      if (!date) continue;
      if (!closest || Math.abs(toLocalDate(date) - selected) < Math.abs(toLocalDate(closest) - selected)) closest = date;
    }
    if (closest) {
      const jump = element("button", "cv-secondary", "近くの登録日へ");
      jump.type = "button";
      jump.addEventListener("click", () => selectDate(closest, { expandMobileDay: true }));
      stateNode.append(jump);
    }
    return stateNode;
  };

  const currentDataVersion = () => ({
    site: state.siteVersion,
    timetable: state.manifest?.version || null,
  });

  const homeroomLabel = (id) => enrollmentManifest()?.homerooms?.find(
    (item) => item.id === id,
  )?.label || id;

  const refreshPersonalModel = () => {
    if (!personal || !personalUi || !state.manifest || !state.selectedDate) return;
    state.personalModel = personalUi.buildModel({
      manifest: enrollmentManifest(),
      dateKey: formatDateKey(state.selectedDate),
      courses: enrollmentCourses(),
      entries: enrollmentEntries(),
      profileLoad: state.profileLoad,
      gradeFilter: state.gradeFilter,
      categoryFilter: state.categoryFilter,
      categoryOptions: enrollmentCategories(),
      dataVersion: currentDataVersion(),
      compareDates: Boolean(state.presentation),
    });
  };

  const setupIssue = () => {
    const manifest = enrollmentManifest();
    const period = personal.periodContextForDate(formatDateKey(state.selectedDate), manifest);
    if (!period.valid) return state.presentation
      ? "表示日は発表用の資料範囲外です。登録週に戻ると履修を設定できます。"
      : manifest.termPeriods?.length ? "表示日は登録済みの学期期間外です。学期内の日付を選ぶと履修を設定できます。"
      : "学校の学期期間が未設定のため、履修設定は現在利用できません。";
    if (!manifest.homerooms?.length) return "所属組が未登録のため、履修設定は現在利用できません。";
    const current = manifest.termPeriods.find(({ term }) => term === period.currentPeriod.term);
    const inPeriod = (month) => month >= current.startDate.slice(0, 7) && month <= current.endDate.slice(0, 7);
    const missing = [...state.failedMonths].some(inPeriod);
    if (missing || state.courseDataFailed) return "履修に必要なデータを読み込めませんでした。再試行してください。";
    if (!state.manifest.months.some(inPeriod)) return "この学期の時間割が未登録のため、履修設定は現在利用できません。";
    return "";
  };

  const renderPersonalUi = () => {
    refreshPersonalModel();
    const model = state.personalModel;
    const profile = model?.profile;
    const isPersonal = state.displayMode === "personal";
    pageRoot.dataset.scope = state.displayMode;
    layout.rememberSchedule(state.personalView);
    personalModeButton.setAttribute("aria-pressed", String(isPersonal));
    schoolModeButton.setAttribute("aria-pressed", String(!isPersonal));
    personalSettingsButton.textContent = profile ? "履修を編集" : "自分の時間割を設定";
    const unavailable = setupIssue();
    personalSettingsButton.disabled = Boolean(unavailable);
    personalSettingsButton.setAttribute("aria-describedby", "personal-timetable-status");
    personalModeButton.setAttribute("aria-describedby", "personal-timetable-status");
    personalProfileSummary.textContent = profile
      ? `${profile.grade}年 / ${homeroomLabel(profile.homeroomId)} / ${profile.term === "first" ? "前期" : "後期"}`
      : "";
    personalProfileSummary.hidden = !profile;

    let statusMessage = "";
    if (model?.profileStatus === "unavailable") {
      statusMessage = "このブラウザでは設定を保存できません。学校全体の時間割は確認できます。";
    } else if (["malformed", "unsupported", "needs-reconfiguration"].includes(model?.profileStatus)) {
      statusMessage = "保存済みの設定を読み込めませんでした。履修を設定し直してください。";
    } else if (model?.reason === "term-unresolved") {
      statusMessage = "表示日の期間を解決できません。以前の履修は適用せず、学校全体表示へ切り替えて確認できます。";
    } else if (model?.reason === "period-reconfiguration-required") {
      statusMessage = "年度または期間が変わっています。以前の履修は適用していません。設定を更新してください。";
    } else if (model?.active) {
      const stale = model.enrollment.staleManualSelectedCourseIds.length;
      const unresolved = model.conflicts.scopeDiagnostics.unknownScopedEntries.length;
      statusMessage = [
        stale ? `以前選択した${stale}授業が現在のデータにありません。` : "",
        unresolved ? `対象学年・組が未確認の時間割項目が${unresolved}件あります。` : "",
      ].filter(Boolean).join(" ");
    }
    personalStatus.textContent = unavailable || statusMessage;
  };

  let renderVersion = 0;
  const dayNotes = (parts) => state.monthDocuments.get(monthKey(parts))?.dayNotes?.[formatDateKey(parts)] || [];
  const renderDayNotes = (notes) => {
    const list = element("ul", "cv-day-notes");
    for (const note of notes) list.append(element("li", "", note));
    return list;
  };
  const renderDay = async (version) => {
    const entries = await getEntriesForDate(state.selectedDate);
    if (version !== renderVersion) return;
    const { year, month, day } = state.selectedDate;
    const yearLabel = year === new Date().getFullYear() ? "" : `${year}年`;
    dateHeading.textContent = `${yearLabel}${month}月${day}日（${DAY_NAMES[toLocalDate(state.selectedDate).getDay()]}）`;
    document.title = `${formatLongDate(state.selectedDate)}の時間割 | ClassView`;
    const notes = dayNotes(state.selectedDate);
    if (!entries.length) {
      contentRoot.replaceChildren(emptyState("この日の時間割は登録されていません。"));
      if (notes.length && !needsPersonalSetup()) contentRoot.append(renderDayNotes(notes));
      return;
    }

    const schedule = element("div", "timetable-day-schedule");
    sortedPeriodKeys(entries).forEach((key) => {
      const periodEntries = entries.filter((entry) => String(entry.period) === key);
      const section = element("section", "timetable-period");
      section.append(createPeriodHeader(key));
      const list = element("div", "timetable-period__entries");
      if (periodEntries.length) {
        periodEntries.forEach((entry) => list.append(createEntry(entry, formatDateKey(state.selectedDate))));
      } else {
        list.append(element("p", "timetable-period__empty", "空き"));
      }
      section.append(list);
      schedule.append(section);
    });
    if (notes.length) schedule.append(renderDayNotes(notes));
    contentRoot.replaceChildren(schedule);
  };

  const loadWeek = async () => {
    const weekStart = startOfWeek(state.selectedDate);
    const dates = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
    const entriesByDate = new Map();
    const failedDates = new Set();
    const results = await Promise.allSettled(dates.map(getEntriesForDate));
    results.forEach((result, index) => {
      const key = formatDateKey(dates[index]);
      if (result.status === "rejected") failedDates.add(key);
      entriesByDate.set(key, result.status === "fulfilled" ? result.value : []);
    });
    return { weekStart, dates, entriesByDate, failedDates };
  };

  const renderWeekTable = (dates, entriesByDate, periodKeys, failedDates) => {
    const wrapper = element("div", dates.length === 7
      ? "timetable-week-desktop timetable-week-desktop--seven-days"
      : "timetable-week-desktop");
    const tableWrapper = element("div", "timetable-week-table-wrapper");
    tableWrapper.setAttribute("role", "region");
    tableWrapper.setAttribute("aria-label", "週間時間割");
    tableWrapper.tabIndex = 0;
    const table = element("table", "timetable-week-table");
    const caption = state.displayMode === "personal" ? "自分の週間時間割" : "学校全体の週間時間割";
    table.append(element("caption", "visually-hidden", caption));
    const head = element("thead");
    const headRow = element("tr");
    const periodHeading = element("th", "timetable-week-table__period-heading", "時限");
    periodHeading.scope = "col";
    headRow.append(periodHeading);
    dates.forEach((dateParts) => {
      const cell = element("th", "", formatShortDate(dateParts));
      cell.scope = "col";
      if (failedDates.has(formatDateKey(dateParts))) {
        cell.append(element("span", "timetable-week-table__load-error", "取得失敗"));
      }
      headRow.append(cell);
    });
    head.append(headRow);
    table.append(head);

    const body = element("tbody");
    periodKeys.forEach((key) => {
      const row = element("tr");
      const period = element("th", "timetable-week-table__period");
      period.scope = "row";
      period.append(element("strong", "", `${key}限`), element("span", "", periodLabel(key, "–")));
      row.append(period);
      dates.forEach((dateParts) => {
        const cell = element("td");
        const entries = (entriesByDate.get(formatDateKey(dateParts)) || []).filter(
          (entry) => String(entry.period) === key,
        );
        const dateKey = formatDateKey(dateParts);
        if (entries.length) entries.forEach((entry) => cell.append(createEntry(entry, dateKey, true)));
        row.append(cell);
      });
      body.append(row);
    });
    if (dates.some((day) => dayNotes(day).length)) {
      const row = element("tr");
      const heading = element("th", "", "備考");
      heading.scope = "row";
      row.append(heading);
      for (const day of dates) {
        const cell = element("td");
        if (dayNotes(day).length) cell.append(renderDayNotes(dayNotes(day)));
        row.append(cell);
      }
      body.append(row);
    }
    table.append(body);
    tableWrapper.append(table);
    wrapper.append(tableWrapper);
    return wrapper;
  };

  const renderWeekMobile = (dates, entriesByDate, periodKeys, failedDates) => {
    const wrapper = element("div", "timetable-week-mobile");
    const weekKey = dates.length ? formatDateKey(dates[0]) : "";
    const visibleDateKeys = dates.map(formatDateKey);
    state.mobileExpandedDateKeys = expandedDateKeysForWeek(
      state.mobileWeekKey,
      state.mobileExpandedDateKeys,
      weekKey,
      visibleDateKeys,
    );
    state.mobileWeekKey = weekKey;
    dates.forEach((dateParts) => {
      const dateKey = formatDateKey(dateParts);
      const dayEntries = entriesByDate.get(dateKey) || [];
      const panelId = `timetable-mobile-day-${dateKey}`;
      const isExpanded = state.mobileExpandedDateKeys.includes(dateKey);
      const day = element("section", "timetable-mobile-day");
      const heading = element("h3", "timetable-mobile-day__heading");
      const button = element("button", "timetable-mobile-day__toggle");
      button.type = "button";
      button.setAttribute("aria-expanded", String(isExpanded));
      button.setAttribute("aria-controls", panelId);
      const headingText = element("span", "timetable-mobile-day__heading-text");
      headingText.append(
        element(
          "span",
          "timetable-mobile-day__date",
          `${dateParts.month}/${dateParts.day} ${DAY_NAMES[toLocalDate(dateParts).getDay()]}曜日`,
        ),
        element("span", "timetable-mobile-day__count", failedDates.has(dateKey) ? "取得失敗" : `${dayEntries.length}件`),
      );
      const action = element(
        "span",
        "timetable-mobile-day__action",
        isExpanded ? "折りたたむ" : "開く",
      );
      action.setAttribute("aria-hidden", "true");
      button.append(headingText, action);
      heading.append(button);
      day.append(heading);

      const panel = element("div", "timetable-mobile-day__panel");
      panel.id = panelId;
      panel.hidden = !isExpanded;
      if (!dayEntries.length) {
        panel.append(element("p", "timetable-mobile-day__empty",
          failedDates.has(dateKey) ? "この日の時間割を取得できませんでした。" : "この日の登録はありません。"));
      } else {
        periodKeys.forEach((key) => {
          const entries = dayEntries.filter((entry) => String(entry.period) === key);
          if (!entries.length) return;
          const period = element("section", "timetable-mobile-period");
          period.append(createPeriodHeader(key, "h4"));
          const list = element("div", "timetable-mobile-period__entries");
          entries.forEach((entry) => list.append(createMobileWeekEntry(entry, dateKey)));
          period.append(list);
          panel.append(period);
        });
      }
      if (dayNotes(dateParts).length) panel.append(renderDayNotes(dayNotes(dateParts)));
      button.addEventListener("click", () => {
        state.mobileExpandedDateKeys = toggleExpandedDateKeys(
          state.mobileExpandedDateKeys,
          dateKey,
        );
        const nextExpanded = state.mobileExpandedDateKeys.includes(dateKey);
        button.setAttribute("aria-expanded", String(nextExpanded));
        panel.hidden = !nextExpanded;
        action.textContent = nextExpanded ? "折りたたむ" : "開く";
      });
      day.append(panel);
      wrapper.append(day);
    });
    return wrapper;
  };

  const renderWeek = async (version) => {
    const { weekStart, dates, entriesByDate, failedDates } = await loadWeek();
    if (version !== renderVersion) return;
    const unknownWeekend = dates.slice(5).some((date) => failedDates.has(formatDateKey(date)));
    const visibleDates = dates.slice(0, unknownWeekend ? 7 : weekDayCount(entriesByDate, weekStart));
    const allEntries = visibleDates.flatMap((dateParts) => entriesByDate.get(formatDateKey(dateParts)) || []);
    const weekEnd = visibleDates.at(-1);
    dateHeading.textContent = formatWeekRange(weekStart, weekEnd);
    document.title = `${formatDateKey(weekStart)}の週の時間割 | ClassView`;
    if (!allEntries.length && !failedDates.size) {
      contentRoot.replaceChildren(emptyState("この週の時間割は登録されていません。"));
      return;
    }
    const periodKeys = sortedPeriodKeys(allEntries);
    contentRoot.replaceChildren(
      renderWeekTable(visibleDates, entriesByDate, periodKeys, failedDates),
      renderWeekMobile(visibleDates, entriesByDate, periodKeys, failedDates),
    );
  };

  const setLoading = () => {
    contentRoot.setAttribute("aria-busy", "true");
    contentRoot.replaceChildren(element("p", "loading", "時間割を読み込んでいます…"));
  };

  const retryNotice = (message) => {
    const notice = element("div", "timetable-retry");
    const retry = element("button", "cv-secondary", "再試行");
    retry.type = "button";
    retry.addEventListener("click", async () => {
      retry.disabled = true;
      if (!state.personalWizard) {
        setLoading();
        await initialize();
        return;
      }
      await Promise.all([readMonths(true), state.courseDataFailed ? readCourses() : null]);
      await render();
    });
    notice.append(element("p", "error-message", message), retry);
    return notice;
  };

  const renderError = () => {
    if (!state.personalWizard) dateHeading.textContent = "時間割";
    contentRoot.replaceChildren(retryNotice("時間割データを読み込めませんでした。"));
  };

  const render = async () => {
    if (!state.personalWizard) return;
    const version = ++renderVersion;
    renderPersonalUi();
    updateNavigationLabels();
    const available = needsPersonalSetup() ? state.allEntries : filterEntries(state.allEntries);
    state.availableDates = new Set(available.map((entry) => entry.dateKey));
    state.calendar?.sync();
    setLoading();
    try {
      if (viewMode() === "day") await renderDay(version);
      else await renderWeek(version);
      if (version === renderVersion && (state.failedMonths.size || state.courseDataFailed)) {
        contentRoot.prepend(retryNotice("一部のデータを取得できませんでした。"));
      }
    } catch (error) {
      if (version !== renderVersion) return;
      console.error("時間割の表示に失敗しました。", error);
      renderError();
    } finally {
      if (version === renderVersion) contentRoot.setAttribute("aria-busy", "false");
    }
  };

  const updateNavigationLabels = () => {
    const isDay = viewMode() === "day";
    viewSwitch.hidden = state.displayMode !== "personal" || needsPersonalSetup();
    schoolWeekDetails.hidden = state.displayMode !== "school";
    pageRoot.classList.toggle("school-week-compact", state.displayMode === "school" && !state.schoolWeekDetailed);
    schoolWeekDetails.setAttribute("aria-pressed", String(state.schoolWeekDetailed));
    pageRoot?.classList.toggle("timetable-page--week", !isDay);
    previousButton.textContent = "‹";
    previousButton.setAttribute("aria-label", isDay ? "前の日" : "前の週");
    previousButton.title = previousButton.getAttribute("aria-label");
    todayButton.textContent = isDay ? "今日" : "今週";
    nextButton.textContent = "›";
    nextButton.setAttribute("aria-label", isDay ? "次の日" : "次の週");
    nextButton.title = nextButton.getAttribute("aria-label");
    dayButton.textContent = "日";
    dayButton.setAttribute("aria-label", "日表示");
    weekButton.textContent = "週";
    weekButton.setAttribute("aria-label", "週間表示");
    dayButton.setAttribute("aria-pressed", String(isDay));
    weekButton.setAttribute("aria-pressed", String(!isDay));
  };

  const updateUrl = (replace = false) => {
    const url = new URL(window.location.href);
    url.searchParams.set("date", formatDateKey(state.selectedDate));
    url.searchParams.set("scope", state.displayMode);
    if (state.displayMode === "school" || state.personalView) url.searchParams.set("view", viewMode());
    else url.searchParams.delete("view");
    window.history[replace ? "replaceState" : "pushState"]({}, "", url);
  };

  const selectDate = (dateParts, { replace = false, updateHistory = true, expandMobileDay = false } = {}) => {
    if (!parseCalendarDate(formatDateKey(dateParts))) return;
    if (
      viewMode() === "week" &&
      state.selectedDate &&
      formatDateKey(startOfWeek(state.selectedDate)) !== formatDateKey(startOfWeek(dateParts))
    ) {
      resetMobileWeekExpansion();
    }
    state.selectedDate = dateParts;
    if (expandMobileDay && viewMode() === "week") {
      state.mobileWeekKey = formatDateKey(startOfWeek(dateParts));
      state.mobileExpandedDateKeys = [...new Set([...state.mobileExpandedDateKeys, formatDateKey(dateParts)])];
    }
    if (updateHistory) updateUrl(replace);
    void render();
  };

  const showUpdatedAt = () => {
    if (typeof state.manifest.updatedAt !== "string") return;
    const timestamp = new Date(state.manifest.updatedAt);
    if (Number.isNaN(timestamp.getTime())) return;
    updatedAt.textContent = `時間割データ更新：${new Intl.DateTimeFormat("ja-JP", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(timestamp)}`;
    updatedAt.hidden = false;
  };

  const initialDate = () => {
    const params = new URLSearchParams(window.location.search);
    const parsed = parseCalendarDate(params.get("date"));
    if (parsed) return parsed;
    return fromDate(new Date());
  };

  const initialMode = () => {
    const view = new URLSearchParams(window.location.search).get("view");
    return view === "day" || view === "week" ? view : null;
  };

  const selectPersonalView = (view) => {
    if (state.displayMode !== "personal" || viewMode() === view) return;
    state.personalView = view;
    resetMobileWeekExpansion();
    updateUrl();
    void render();
  };
  dayButton.addEventListener("click", () => selectPersonalView("day"));
  weekButton.addEventListener("click", () => selectPersonalView("week"));
  schoolWeekDetails.addEventListener("click", () => {
    state.schoolWeekDetailed = !state.schoolWeekDetailed;
    updateNavigationLabels();
  });
  previousButton.addEventListener("click", () =>
    selectDate(addDays(state.selectedDate, viewMode() === "day" ? -1 : -7)),
  );
  nextButton.addEventListener("click", () =>
    selectDate(addDays(state.selectedDate, viewMode() === "day" ? 1 : 7)),
  );
  todayButton.addEventListener("click", () =>
    selectDate(fromDate(new Date()), { expandMobileDay: state.displayMode === "school" }),
  );

  const openSetup = () => {
    if (!state.personalWizard) return;
    const unavailable = setupIssue();
    if (unavailable) {
      personalStatus.textContent = unavailable;
      return;
    }
    state.personalWizard.open();
  };

  const changeScope = (scope) => {
    const previousView = viewMode();
    state.displayMode = scope;
    if (viewMode() !== previousView) resetMobileWeekExpansion();
    updateUrl(true);
  };

  personalSettingsButton.addEventListener("click", openSetup);
  personalModeButton.addEventListener("click", () => {
    changeScope("personal");
    void render();
  });
  schoolModeButton.addEventListener("click", () => {
    changeScope("school");
    void render();
  });
  window.addEventListener("popstate", () => {
    state.personalWizard?.pause();
    const previousView = viewMode();
    const scope = new URLSearchParams(window.location.search).get("scope");
    state.displayMode = personalUi.initialDisplayMode(scope);
    if (state.displayMode === "personal") state.personalView = initialMode();
    const nextSelectedDate = initialDate();
    const weekChanged =
      state.selectedDate &&
      formatDateKey(startOfWeek(state.selectedDate)) !==
        formatDateKey(startOfWeek(nextSelectedDate));
    if (previousView !== viewMode() || (viewMode() === "week" && weekChanged)) {
      resetMobileWeekExpansion();
    }
    state.selectedDate = nextSelectedDate;
    updateUrl(true);
    void render();
  });

  const initialize = async () => {
    state.selectedDate = initialDate();
    updateNavigationLabels();
    try {
      if (!personal || !personalUi || !personalWizardApi) throw new Error("Personal timetable modules are unavailable");
      const manifest = await fetchJson(manifestUrl);
      if (typeof manifest?.version !== "string" || !manifest.version) {
        throw new Error("Invalid timetable manifest version");
      }
      if (!Array.isArray(manifest.months)) throw new Error("Invalid timetable manifest months");
      state.manifest = manifest;
      const [periods, presentation] = await Promise.all([
        fetchJson(new URL(`periods.json?v=${encodeURIComponent(manifest.version)}`, DATA_ROOT)),
        readPresentation(manifest),
        readCourses(),
        readMonths(),
      ]);
      validateBaseData(manifest, periods);
      state.manifest = manifest;
      state.periods = periods;
      state.presentation = presentation;
      const presentationNote = document.querySelector("#presentation-enrollment-note");
      presentationNote.hidden = !presentation;
      state.siteVersion = global.ClassViewSiteLoader?.version || null;
      const storageResult = personal.resolveBrowserStorage(global);
      state.profileStorage = presentation
        ? createKeyMappedStorage(storageResult.storage, personal.STORAGE_KEY, PRESENTATION_PROFILE_STORAGE_KEY)
        : storageResult.storage;
      state.profileLoad = storageResult.status === "ready"
        ? personal.loadProfile(state.profileStorage, { homerooms: enrollmentManifest().homerooms })
        : { status: "unavailable", profile: null, error: storageResult.error };
      if (state.profileLoad.status === "migrated") {
        const migrationSave = personal.saveProfile(state.profileStorage, state.profileLoad.profile);
        state.profileLoad = migrationSave.saved
          ? { status: "ready", profile: state.profileLoad.profile, error: null }
          : { status: "unavailable", profile: null, error: migrationSave.error };
      }
      state.personalWizard = personalWizardApi.createController({
        getContext: () => ({
          manifest: enrollmentManifest(),
          periods: state.periods,
          courses: enrollmentCourses(),
          categoryOptions: enrollmentCategories(),
          entries: enrollmentEntries(),
          presentation: Boolean(state.presentation),
          dateKey: formatDateKey(state.selectedDate),
          dataVersion: currentDataVersion(),
        }),
        getSavedProfile: () => state.personalModel?.profile || state.profileLoad.profile,
        getCourseDetailUrl: (courseId, entry) => courseDetailUrlForMode(courseId, entry, entry?.dateKey, personalReturnUrl()),
        draftStorage: resolveSessionStorage(),
        draftKey: presentation ? PRESENTATION_DRAFT_STORAGE_KEY : PERSONAL_DRAFT_STORAGE_KEY,
        saveProfile: async (profile) => {
          const saved = personal.saveProfile(state.profileStorage, profile);
          if (!saved.saved) {
            return {
              saved: false,
              message: "このブラウザへ設定を保存できませんでした。学校全体表示は引き続き利用できます。",
            };
          }
          state.profileLoad = { status: "ready", profile, error: null };
          changeScope("personal");
          await render();
          return { saved: true };
        },
        onClose: (result) => {
          if (result === "saved") showSaveNotice();
        },
      });
      const requestedScope = new URLSearchParams(window.location.search).get("scope");
      state.displayMode = personalUi.initialDisplayMode(requestedScope);
      state.personalView = (state.displayMode === "personal" && initialMode()) || layout.savedPersonalView();
      state.calendar = global.ClassViewCalendar.attach({
        selectedDate: () => state.selectedDate,
        selectDate,
        viewMode,
        datesWithEntries: () => state.availableDates,
      });
      showUpdatedAt();
      const currentUrl = new URL(window.location.href);
      const resume = currentUrl.searchParams.has("resumePersonal");
      if (resume) {
        currentUrl.searchParams.delete("resumePersonal");
        window.history.replaceState({}, "", currentUrl);
      }
      updateUrl(true);
      const saved = layout.savedView("timetable");
      state.schoolWeekDetailed = saved?.schoolWeekDetailed === true;
      if (viewMode() === "week" && Array.isArray(saved?.expanded)) {
        state.mobileWeekKey = formatDateKey(startOfWeek(state.selectedDate));
        state.mobileExpandedDateKeys = saved.expanded;
      }
      await render();
      layout.restoreView(saved);
      const navigation = performance.getEntriesByType("navigation")[0]?.type;
      if (!setupIssue() && (resume || ["reload", "back_forward"].includes(navigation))) {
        state.personalWizard.resumePending(resume);
      }
    } catch (error) {
      console.error("時間割データの読み込みに失敗しました。", error);
      renderError();
      contentRoot.setAttribute("aria-busy", "false");
    }
  };

  window.addEventListener("pagehide", () => {
    clearSaveNotice();
    if (state.personalWizard) layout.rememberView("timetable", {
      expanded: state.mobileExpandedDateKeys,
      schoolWeekDetailed: state.schoolWeekDetailed,
    });
  });

  void initialize();
})(globalThis);
