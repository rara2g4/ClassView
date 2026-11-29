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
  // 開発・検証用Pagesではtrue。学生向け正式公開へ切り替える際はfalseにする。
  const DEMO_DEFAULT_ENABLED = true;
  const DEMO_PROFILE_STORAGE_KEY = "classview.demo.personalTimetable.profile";
  const PERSONAL_DRAFT_STORAGE_KEY = "classview.personalTimetable.wizardDraft.v1";
  const DEMO_PERSONAL_DRAFT_STORAGE_KEY = "classview.demo.personalTimetable.wizardDraft.v1";
  const DEMO_DEFAULT_DATE = "2026-11-02";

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
    return {
      title: typeof entry.subjectName === "string" && entry.subjectName.trim()
        ? entry.subjectName
        : "時間割項目",
      kind: kindLabel(entry.kind),
      audience,
      room,
      instructor: joinTextValues(entry.instructors),
      meta: [audience, room].filter(Boolean).join(" · "),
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

  const isDemoMode = (search = "", defaultEnabled = DEMO_DEFAULT_ENABLED) => {
    const params = new URLSearchParams(typeof search === "string" ? search : "");
    if (params.get("demo") === "1") return true;
    if (params.get("demo") === "0") return false;
    return defaultEnabled === true;
  };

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
    isDemoMode,
    monthKey,
    parseCalendarDate,
    startOfWeek,
    toggleExpandedDateKeys,
    weekDayCount,
  };
  global.ClassViewTimetable = api;

  if (typeof document === "undefined") return;

  const demoMode = isDemoMode(window.location.search);
  const courseDetailUrlForMode = (courseId, returnTo = "") => {
    const detailUrl = courseDetailUrl(courseId);
    if (!detailUrl) return "";
    const url = new URL(detailUrl, document.baseURI);
    url.searchParams.set("demo", demoMode ? "1" : "0");
    url.searchParams.set("from", returnTo ? "personal" : "timetable");
    url.searchParams.set("return", returnTo || `${location.pathname}${location.search}`);
    return url.href;
  };
  const personalReturnUrl = () => {
    const url = new URL(window.location.href);
    url.searchParams.set("resumePersonal", "1");
    return `${url.pathname}${url.search}${url.hash}`;
  };
  const DATA_ROOT = new URL(demoMode ? "./data/demo/timetable/" : "./data/timetable/", document.baseURI);
  const manifestUrl = new URL("manifest.json", DATA_ROOT);
  const periodsUrl = new URL("periods.json", DATA_ROOT);
  const coursesUrl = new URL(demoMode ? "./data/demo/courses.json" : "./data/courses.json", document.baseURI);
  const siteVersionUrl = new URL("./data/site-version.json", document.baseURI);
  const personal = global.ClassViewPersonalTimetable;
  const personalUi = global.ClassViewPersonalTimetableUi;
  const contentRoot = document.querySelector("#timetable-content");
  const dateHeading = document.querySelector("#timetable-date-heading");
  const updatedAt = document.querySelector("#timetable-updated-at");
  const dayButton = document.querySelector("#day-view-button");
  const weekButton = document.querySelector("#week-view-button");
  const previousButton = document.querySelector("#previous-date-button");
  const todayButton = document.querySelector("#today-button");
  const nextButton = document.querySelector("#next-date-button");
  const pageRoot = document.querySelector(".timetable-page");
  const personalModeButton = document.querySelector("#personal-mode-button");
  const schoolModeButton = document.querySelector("#school-mode-button");
  const personalSettingsButton = document.querySelector("#personal-settings-button");
  const personalProfileSummary = document.querySelector("#personal-profile-summary");
  const personalStatus = document.querySelector("#personal-timetable-status");
  const personalWizardApi = global.ClassViewPersonalTimetableWizard;
  const demoBanner = document.querySelector("#demo-mode-banner");
  const demoModeLink = document.querySelector("#demo-mode-link");

  const state = {
    mode: "day",
    selectedDate: null,
    manifest: null,
    periods: null,
    monthCache: new Map(),
    mobileWeekKey: "",
    mobileExpandedDateKeys: [],
    courses: [],
    allEntries: [],
    siteVersion: null,
    profileStorage: null,
    profileLoad: { status: "unset", profile: null },
    displayMode: "school",
    gradeFilter: personal?.ALL_FILTER || "all",
    categoryFilter: personal?.ALL_FILTER || "all",
    personalModel: null,
    activeCandidateSlot: "",
    interactionMessage: "",
    personalWizard: null,
    demoMode,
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
          if (!document || document.yearMonth !== key || typeof document.days !== "object") {
            throw new Error(`Invalid monthly timetable: ${key}`);
          }
          return document;
        }),
      );
    }
    return state.monthCache.get(key);
  };

  const filterEntries = (entries) => {
    if (state.displayMode !== "personal") return entries;
    if (!state.personalModel?.active) return [];
    return entries.filter((entry) => personal.entryVisibility(
      entry,
      state.personalModel.profile,
      state.personalModel.enrollment.effectiveCourseIds,
    ).visible);
  };

  const getEntriesForDate = async (dateParts) => {
    const document = await loadMonth(monthKey(dateParts));
    if (!document) return [];
    const entries = document.days[formatDateKey(dateParts)];
    return filterEntries(Array.isArray(entries) ? entries : []);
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
    return `${label(start)} – ${label(end)}`;
  };

  const formatShortDate = (dateParts) => {
    const date = toLocalDate(dateParts);
    return `${dateParts.month}/${dateParts.day} ${DAY_NAMES[date.getDay()]}`;
  };

  const createBadge = (label, modifier) => {
    const badge = element("span", `timetable-entry__badge ${modifier}`, label);
    return badge;
  };

  const createEntry = (entry, compact = false) => {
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
    const detailUrl = courseDetailUrlForMode(entry.courseId);
    if (detailUrl) {
      const link = element("a", "timetable-entry__link", entry.subjectName || "授業");
      link.href = detailUrl;
      link.setAttribute("aria-label", `${entry.subjectName || "授業"}の授業詳細を見る`);
      title.append(link);
    } else {
      title.textContent = entry.subjectName || "時間割項目";
    }
    item.append(title);

    const facts = [
      ["教室", arrayText(entry.rooms)],
      ["対象", [formatGrades(entry.grades, entry.gradeRaw), arrayText(entry.groupTags, "・")].filter(Boolean).join(" / ")],
    ].filter(([, value]) => value);
    const instructors = arrayText(entry.instructors);
    if (instructors) {
      item.title = `講師 ${instructors}`;
      item.append(element("span", "visually-hidden", item.title));
    }
    if (facts.length) {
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

  const createMobileWeekEntry = (entry) => {
    const data = compactEntryData(entry);
    const item = element("article", "timetable-mobile-entry");
    const category = state.categoryByCourse.get(entry.courseId);
    item.dataset.tone = entry.kind === "class" ? global.ClassViewLayout.courseTone(category || "") : "neutral";
    const detailUrl = courseDetailUrlForMode(data.courseId);
    const compact = element(
      detailUrl ? "a" : "div",
      `timetable-mobile-entry__compact${detailUrl ? " timetable-mobile-entry__compact--link" : ""}`,
    );
    if (detailUrl) {
      compact.href = detailUrl;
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
    stateNode.append(element("p", "empty-state__title", message));
    return stateNode;
  };

  const currentDataVersion = () => ({
    site: state.siteVersion,
    timetable: state.manifest?.version || null,
  });

  const homeroomLabel = (id) => state.manifest?.homerooms?.find(
    (item) => item.id === id,
  )?.label || id;

  const refreshPersonalModel = () => {
    if (!personal || !personalUi || !state.manifest || !state.selectedDate) return;
    state.personalModel = personalUi.buildModel({
      manifest: state.manifest,
      dateKey: formatDateKey(state.selectedDate),
      courses: state.courses,
      entries: state.allEntries,
      profileLoad: state.profileLoad,
      gradeFilter: state.gradeFilter,
      categoryFilter: state.categoryFilter,
      dataVersion: currentDataVersion(),
    });
  };

  const renderPersonalUi = () => {
    refreshPersonalModel();
    const model = state.personalModel;
    const profile = model?.profile;
    const isPersonal = state.displayMode === "personal";
    pageRoot.dataset.scope = state.displayMode;
    const url = new URL(window.location.href);
    if (url.searchParams.get("scope") !== state.displayMode) {
      url.searchParams.set("scope", state.displayMode);
      window.history.replaceState(window.history.state, "", url);
    }
    personalModeButton.setAttribute("aria-pressed", String(isPersonal));
    schoolModeButton.setAttribute("aria-pressed", String(!isPersonal));
    personalSettingsButton.textContent = profile ? "履修を編集" : "自分の時間割を設定";
    personalProfileSummary.textContent = profile
      ? `${profile.grade}年 / ${homeroomLabel(profile.homeroomId)} / ${profile.term === "first" ? "前期" : "後期"}`
      : "";
    personalProfileSummary.hidden = !profile;

    let statusMessage = state.interactionMessage;
    if (!statusMessage && model?.profileStatus === "unavailable") {
      statusMessage = "ブラウザ保存を利用できないため、学校全体の時間割を表示しています。";
    } else if (!statusMessage && ["malformed", "unsupported", "needs-reconfiguration"].includes(model?.profileStatus)) {
      statusMessage = "保存済みの設定を現在の形式で利用できません。学校全体表示のまま、学年と所属組を再設定してください。";
    } else if (!statusMessage && model?.reason === "term-unresolved") {
      statusMessage = "表示日の期間を解決できません。以前の履修は適用せず、学校全体表示へ切り替えて確認できます。";
    } else if (!statusMessage && model?.reason === "period-reconfiguration-required") {
      statusMessage = "年度または期間が変わっています。以前の履修は適用していません。設定を更新してください。";
    } else if (!statusMessage && model?.active) {
      const stale = model.enrollment.staleManualSelectedCourseIds.length;
      const unresolved = model.conflicts.scopeDiagnostics.unknownScopedEntries.length;
      statusMessage = [
        stale ? `以前選択した${stale}授業が現在のデータにありません。` : "",
        unresolved ? `対象学年・組が未確認の時間割項目が${unresolved}件あります。` : "",
      ].filter(Boolean).join(" ");
    }
    personalStatus.textContent = statusMessage;
  };

  let renderVersion = 0;
  const renderDay = async (version) => {
    const entries = await getEntriesForDate(state.selectedDate);
    if (version !== renderVersion) return;
    const { month, day } = state.selectedDate;
    dateHeading.textContent = `${month}月${day}日（${DAY_NAMES[toLocalDate(state.selectedDate).getDay()]}）`;
    document.title = `${formatLongDate(state.selectedDate)}の時間割 | ClassView`;
    if (!entries.length) {
      contentRoot.replaceChildren(emptyState("この日の時間割は登録されていません。"));
      return;
    }

    const schedule = element("div", "timetable-day-schedule");
    sortedPeriodKeys(entries).forEach((key) => {
      const periodEntries = entries.filter((entry) => String(entry.period) === key);
      const section = element("section", "timetable-period");
      section.append(createPeriodHeader(key));
      const list = element("div", "timetable-period__entries");
      if (periodEntries.length) {
        periodEntries.forEach((entry) => list.append(createEntry(entry)));
      } else {
        list.append(element("p", "timetable-period__empty", "空き"));
      }
      section.append(list);
      schedule.append(section);
    });
    contentRoot.replaceChildren(schedule);
  };

  const loadWeek = async () => {
    const weekStart = startOfWeek(state.selectedDate);
    const dates = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
    await Promise.all([...new Set(dates.map(monthKey))].map(loadMonth));
    const entriesByDate = new Map();
    await Promise.all(
      dates.map(async (dateParts) => {
        entriesByDate.set(formatDateKey(dateParts), await getEntriesForDate(dateParts));
      }),
    );
    return { weekStart, dates, entriesByDate };
  };

  const renderWeekTable = (dates, entriesByDate, periodKeys) => {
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
      const cell = element("th", "", DAY_NAMES[toLocalDate(dateParts).getDay()]);
      cell.scope = "col";
      cell.setAttribute("aria-label", formatShortDate(dateParts));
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
        if (entries.length) entries.forEach((entry) => cell.append(createEntry(entry, true)));
        row.append(cell);
      });
      body.append(row);
    });
    table.append(body);
    tableWrapper.append(table);
    wrapper.append(tableWrapper);
    return wrapper;
  };

  const renderWeekMobile = (dates, entriesByDate, periodKeys) => {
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
        element("span", "timetable-mobile-day__count", `${dayEntries.length}件`),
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
        panel.append(element("p", "timetable-mobile-day__empty", "この日の登録はありません。"));
      } else {
        periodKeys.forEach((key) => {
          const entries = dayEntries.filter((entry) => String(entry.period) === key);
          if (!entries.length) return;
          const period = element("section", "timetable-mobile-period");
          period.append(createPeriodHeader(key, "h4"));
          const list = element("div", "timetable-mobile-period__entries");
          entries.forEach((entry) => list.append(createMobileWeekEntry(entry)));
          period.append(list);
          panel.append(period);
        });
      }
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
    const { weekStart, dates, entriesByDate } = await loadWeek();
    if (version !== renderVersion) return;
    const visibleDates = dates.slice(0, weekDayCount(entriesByDate, weekStart));
    const allEntries = visibleDates.flatMap((dateParts) => entriesByDate.get(formatDateKey(dateParts)) || []);
    const weekEnd = visibleDates.at(-1);
    dateHeading.textContent = formatWeekRange(weekStart, weekEnd);
    document.title = `${formatDateKey(weekStart)}の週の時間割 | ClassView`;
    if (!allEntries.length) {
      contentRoot.replaceChildren(emptyState("この週の時間割は登録されていません。"));
      return;
    }
    const periodKeys = sortedPeriodKeys(allEntries);
    contentRoot.replaceChildren(
      renderWeekTable(visibleDates, entriesByDate, periodKeys),
      renderWeekMobile(visibleDates, entriesByDate, periodKeys),
    );
  };

  const setLoading = () => {
    contentRoot.setAttribute("aria-busy", "true");
    contentRoot.replaceChildren(element("p", "loading", "時間割を読み込んでいます…"));
  };

  const renderError = () => {
    dateHeading.textContent = "時間割";
    contentRoot.replaceChildren(
      element("p", "error-message", "時間割データを読み込めませんでした。時間をおいて再度お試しください。"),
    );
  };

  const render = async () => {
    if (!state.personalWizard) return;
    const version = ++renderVersion;
    renderPersonalUi();
    state.calendar?.sync();
    setLoading();
    try {
      if (state.mode === "day") await renderDay(version);
      else await renderWeek(version);
    } catch (error) {
      if (version !== renderVersion) return;
      console.error("時間割の表示に失敗しました。", error);
      renderError();
    } finally {
      if (version === renderVersion) contentRoot.setAttribute("aria-busy", "false");
    }
  };

  const updateNavigationLabels = () => {
    const isDay = state.mode === "day";
    pageRoot?.classList.toggle("timetable-page--week", !isDay);
    previousButton.textContent = "‹";
    previousButton.setAttribute("aria-label", isDay ? "前の日" : "前の週");
    previousButton.title = previousButton.getAttribute("aria-label");
    todayButton.textContent = "今日";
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
    if (state.mode === "week") url.searchParams.set("view", "week");
    else url.searchParams.delete("view");
    window.history[replace ? "replaceState" : "pushState"]({}, "", url);
  };

  const selectDate = (dateParts, { replace = false, updateHistory = true, expandMobileDay = false } = {}) => {
    if (!parseCalendarDate(formatDateKey(dateParts))) return;
    if (
      state.mode === "week" &&
      state.selectedDate &&
      formatDateKey(startOfWeek(state.selectedDate)) !== formatDateKey(startOfWeek(dateParts))
    ) {
      resetMobileWeekExpansion();
    }
    state.selectedDate = dateParts;
    if (expandMobileDay && state.mode === "week") {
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
    return demoMode ? parseCalendarDate(DEMO_DEFAULT_DATE) : fromDate(new Date());
  };

  const initialMode = () => {
    const params = new URLSearchParams(window.location.search);
    return params.get("view") === "week" ? "week" : "day";
  };

  dayButton.addEventListener("click", () => {
    if (state.mode === "day") return;
    state.mode = "day";
    updateNavigationLabels();
    updateUrl();
    void render();
  });
  weekButton.addEventListener("click", () => {
    if (state.mode === "week") return;
    state.mode = "week";
    resetMobileWeekExpansion();
    updateNavigationLabels();
    updateUrl();
    void render();
  });
  previousButton.addEventListener("click", () =>
    selectDate(addDays(state.selectedDate, state.mode === "day" ? -1 : -7)),
  );
  nextButton.addEventListener("click", () =>
    selectDate(addDays(state.selectedDate, state.mode === "day" ? 1 : 7)),
  );
  todayButton.addEventListener("click", () => selectDate(fromDate(new Date())));

  const openSetup = () => {
    state.personalWizard?.open();
  };

  personalSettingsButton.addEventListener("click", openSetup);
  personalModeButton.addEventListener("click", () => {
    if (!state.personalModel?.profile) {
      openSetup();
      return;
    }
    state.displayMode = "personal";
    state.interactionMessage = "";
    void render();
  });
  schoolModeButton.addEventListener("click", () => {
    state.displayMode = "school";
    state.interactionMessage = "";
    void render();
  });
  window.addEventListener("popstate", () => {
    const nextSelectedDate = initialDate();
    const nextMode = initialMode();
    const weekChanged =
      state.selectedDate &&
      formatDateKey(startOfWeek(state.selectedDate)) !==
        formatDateKey(startOfWeek(nextSelectedDate));
    if (state.mode !== nextMode || (nextMode === "week" && weekChanged)) {
      resetMobileWeekExpansion();
    }
    state.selectedDate = nextSelectedDate;
    state.mode = nextMode;
    const scope = new URLSearchParams(window.location.search).get("scope");
    if (scope === "school" || (scope === "personal" && state.profileLoad.profile)) state.displayMode = scope;
    updateNavigationLabels();
    void render();
  });

  const initialize = async () => {
    if (demoBanner) demoBanner.hidden = !demoMode;
    if (demoModeLink) demoModeLink.closest(".demo-mode-entry").hidden = demoMode;
    document.body.classList.toggle("is-demo-mode", demoMode);
    state.selectedDate = initialDate();
    state.mode = initialMode();
    updateNavigationLabels();
    updateUrl(true);
    try {
      if (!personal || !personalUi || !personalWizardApi) throw new Error("Personal timetable modules are unavailable");
      const manifest = await fetchJson(manifestUrl);
      if (typeof manifest?.version !== "string" || !manifest.version) {
        throw new Error("Invalid timetable manifest version");
      }
      const [periods, courseDocument, siteVersionDocument] = await Promise.all([
        fetchJson(new URL(`periods.json?v=${encodeURIComponent(manifest.version)}`, DATA_ROOT)),
        fetchJson(coursesUrl),
        fetchJson(siteVersionUrl).catch(() => ({ version: null })),
      ]);
      validateBaseData(manifest, periods);
      state.manifest = manifest;
      state.periods = periods;
      state.courses = Array.isArray(courseDocument?.courses) ? courseDocument.courses : [];
      state.categoryByCourse = new Map(state.courses.map((course) => [course.id, course.category]));
      state.siteVersion = typeof siteVersionDocument?.version === "string" ? siteVersionDocument.version : null;
      const monthlyDocuments = await Promise.all(manifest.months.map(loadMonth));
      state.allEntries = monthlyDocuments.flatMap((monthly) =>
        personal.flattenTimetableDays(monthly?.days),
      );
      const storageResult = personal.resolveBrowserStorage(global);
      state.profileStorage = demoMode
        ? createKeyMappedStorage(storageResult.storage, personal.STORAGE_KEY, DEMO_PROFILE_STORAGE_KEY)
        : storageResult.storage;
      state.profileLoad = storageResult.status === "ready"
        ? personal.loadProfile(state.profileStorage, { homerooms: manifest.homerooms })
        : { status: "unavailable", profile: null, error: storageResult.error };
      if (state.profileLoad.status === "migrated") {
        const migrationSave = personal.saveProfile(state.profileStorage, state.profileLoad.profile);
        state.profileLoad = migrationSave.saved
          ? { status: "ready", profile: state.profileLoad.profile, error: null }
          : { status: "unavailable", profile: null, error: migrationSave.error };
      }
      state.personalWizard = personalWizardApi.createController({
        getContext: () => ({
          manifest: state.manifest,
          periods: state.periods,
          courses: state.courses,
          entries: state.allEntries,
          dateKey: formatDateKey(state.selectedDate),
          dataVersion: currentDataVersion(),
        }),
        getSavedProfile: () => state.personalModel?.profile || state.profileLoad.profile,
        getCourseDetailUrl: (courseId) => courseDetailUrlForMode(courseId, personalReturnUrl()),
        draftStorage: resolveSessionStorage(),
        draftKey: demoMode ? DEMO_PERSONAL_DRAFT_STORAGE_KEY : PERSONAL_DRAFT_STORAGE_KEY,
        saveProfile: async (profile) => {
          const saved = personal.saveProfile(state.profileStorage, profile);
          if (!saved.saved) {
            return {
              saved: false,
              message: "このブラウザへ設定を保存できませんでした。学校全体表示は引き続き利用できます。",
            };
          }
          state.profileLoad = { status: "ready", profile, error: null };
          state.displayMode = "personal";
          state.interactionMessage = "設定を保存しました。";
          await render();
          return { saved: true };
        },
        onClose: (result) => {
          if (result !== "saved") state.interactionMessage = "";
        },
      });
      const requestedScope = new URLSearchParams(window.location.search).get("scope");
      state.displayMode = requestedScope === "school" ? "school" : personalUi.initialDisplayMode(state.profileLoad);
      state.calendar = global.ClassViewCalendar.attach({
        selectedDate: () => state.selectedDate,
        selectDate,
        viewMode: () => state.mode,
        datesWithEntries: () => new Set(filterEntries(state.allEntries).map((entry) => entry.dateKey)),
      });
      showUpdatedAt();
      await render();
      const restored = state.personalWizard.resumePending();
      if (!restored && requestedScope === "personal" && !state.profileLoad.profile) openSetup();
      const currentUrl = new URL(window.location.href);
      if (currentUrl.searchParams.has("resumePersonal")) {
        currentUrl.searchParams.delete("resumePersonal");
        window.history.replaceState({}, "", currentUrl);
      }
    } catch (error) {
      console.error("時間割データの読み込みに失敗しました。", error);
      renderError();
      contentRoot.setAttribute("aria-busy", "false");
    }
  };

  void initialize();
})(globalThis);
