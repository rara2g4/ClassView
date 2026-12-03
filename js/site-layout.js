(() => {
  "use strict";

  const root = document.querySelector("#main-content");
  const sidebar = document.querySelector(".site-header");
  const links = sidebar.querySelector(".site-navigation");
  const brand = sidebar.querySelector(".site-name");
  const courses = links.querySelector('a[href="courses.html"]');
  const settings = document.querySelector("#display-preferences-button");
  const calendar = document.querySelector("#timetable-calendar");
  const filters = document.querySelector("#course-search-filters");
  const currentUrl = new URL(location.href);
  const params = currentUrl.searchParams;
  // Old bookmarks open the live data without importing their old demo state.
  if (params.has("demo") || params.get("preview") === "sample") {
    params.delete("demo");
    if (params.get("preview") === "sample") params.delete("preview");
    history.replaceState(history.state, "", currentUrl);
  }
  const iconPaths = {
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
    school: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M11 9v12"/>',
    search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
    settings: '<path d="m10 3 4 0 1 3 3 1 3 2-1 4 1 3-3 3-3-1-1 3h-4l-1-3-3 1-3-3 1-3-1-4 3-2 3-1z"/><circle cx="12" cy="12" r="3"/>',
  };

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function icon(name) {
    const wrapper = element("span", "cv-icon");
    wrapper.setAttribute("aria-hidden", "true");
    wrapper.innerHTML = `<svg viewBox="0 0 24 24">${iconPaths[name]}</svg>`;
    return wrapper;
  }

  function labelled(node, glyph, label) {
    node.replaceChildren(icon(glyph), element("span", "", label));
    return node;
  }

  const schedulePages = ["index.html", "timetable.html", "./"];
  const scheduleStateKey = "classview.navigation.schedule";
  const personalViewKey = "classview.navigation.schedule.personalView.v2";

  function readTab(key) {
    try { return JSON.parse(sessionStorage.getItem(key)); }
    catch { return null; }
  }

  function writeTab(key, value) {
    try { sessionStorage.setItem(key, JSON.stringify(value)); }
    catch { /* Navigation remains available without tab storage. */ }
  }

  function localPage(value, pages) {
    if (!value) return null;
    try {
      const url = new URL(value, document.baseURI);
      if (url.origin !== location.origin || url.username || url.password) return null;
      return pages.some((name) => url.pathname === new URL(name, document.baseURI).pathname) ? url : null;
    } catch {
      return null;
    }
  }

  function returnPage(source) {
    if (!["timetable", "personal", "catalog"].includes(source)) return null;
    const url = localPage(params.get("return"), source === "catalog" ? ["courses.html"] : schedulePages);
    if (!url) return null;
    url.searchParams.delete("demo");
    return url;
  }

  function savedPersonalView() {
    const saved = readTab(personalViewKey);
    return saved === "day" || saved === "week" ? saved : null;
  }

  function scheduleUrl(scope) {
    const origin = calendar ? new URL(location.href) : returnPage(params.get("from"));
    const remembered = origin && localPage(origin.href, schedulePages)
      ? origin : localPage(readTab(scheduleStateKey), schedulePages);
    const url = remembered || new URL("index.html", document.baseURI);
    url.searchParams.delete("resumePersonal");
    if (scope === "school") url.searchParams.set("view", "week");
    if (scope === "personal" && url.searchParams.get("scope") !== "personal") {
      const view = savedPersonalView();
      if (view) url.searchParams.set("view", view);
      else url.searchParams.delete("view");
    }
    if (scope) url.searchParams.set("scope", scope);
    return url.href;
  }

  function rememberSchedule(personalView) {
    writeTab(scheduleStateKey, scheduleUrl());
    writeTab(personalViewKey, personalView);
    brand.href = scheduleUrl("personal");
  }

  let followedKey;
  root.addEventListener("click", (event) => {
    const target = event.target.closest("[data-return-key]");
    if (target) followedKey = target.dataset.returnKey;
  });

  function rememberView(kind, extra = {}) {
    const focus = followedKey || document.activeElement?.dataset.returnKey;
    writeTab(`classview.navigation.view.${kind}`, {
      page: location.pathname + location.search, scroll: window.scrollY, focus, ...extra,
    });
    followedKey = undefined;
  }

  function savedView(kind) {
    const saved = readTab(`classview.navigation.view.${kind}`);
    return saved?.page === location.pathname + location.search ? saved : null;
  }

  function restoreView(saved) {
    if (!saved) return;
    requestAnimationFrame(() => {
      const target = saved.focus && [...root.querySelectorAll("[data-return-key]")]
        .find((item) => item.dataset.returnKey === saved.focus && item.getClientRects().length);
      target?.focus({ preventScroll: true });
      window.scrollTo(0, saved.scroll);
    });
  }

  function destination(id, kind, label) {
    const existing = document.getElementById(id);
    const target = existing || element("a", "site-navigation__link");
    if (!existing) {
      target.href = scheduleUrl(kind);
    }
    return labelled(target, kind === "school" ? "school" : "calendar", label);
  }

  if (params.get("from") === "catalog") courses.setAttribute("aria-current", "page");
  const staticShell = sidebar.closest(".cv-shell");
  const context = sidebar.querySelector(".cv-context") || element("div", "cv-context");
  const actions = sidebar.querySelector(".cv-sidebar-actions") || element("div", "cv-sidebar-actions");
  const support = sidebar.querySelector(".cv-support") || element("div", "cv-support");
  if (staticShell) {
    const personal = links.querySelector("a:not([href='courses.html'])");
    const school = actions.querySelector(".cv-secondary-navigation a");
    if (personal) personal.href = scheduleUrl("personal");
    if (school) school.href = scheduleUrl("school");
  } else {
    // A previously cached page can still be paired with an updated site version.
    links.replaceChildren(
      destination("personal-mode-button", "personal", "自分の時間割"),
      labelled(courses, "search", "授業を探す"),
    );
    labelled(settings, "settings", "表示設定");
    const secondaryNavigation = element("nav", "cv-secondary-navigation");
    secondaryNavigation.setAttribute("aria-label", "補助ナビゲーション");
    secondaryNavigation.append(destination("school-mode-button", "school", "学校全体の時間割"));
    sidebar.replaceChildren(brand, links, actions, context, support);
    actions.append(secondaryNavigation, settings);
    const shell = element("div", "cv-shell");
    sidebar.before(shell);
    shell.append(sidebar, root);
    document.documentElement.classList.add("classview-v2");
  }
  brand.href = scheduleUrl("personal");

  function moveLegacyScheduleControls() {
    const title = element("div", "cv-date-stack");
    const toolbar = root.querySelector(".timetable-toolbar");
    const right = element("div", "cv-toolbar-right");
    const dateButton = document.querySelector("#calendar-button");
    const summary = document.querySelector("#personal-profile-summary");
    title.append(document.querySelector("#timetable-date-heading"),
      toolbar.querySelector(".timetable-date-navigation"));
    right.append(toolbar.querySelector(".timetable-view-switch"), document.querySelector("#personal-settings-button"),
      toolbar.querySelector("#school-week-details"));
    toolbar.append(title, right);
    dateButton.textContent = "カレンダー";
    dateButton.classList.add("cv-secondary", "cv-mobile-context");
    dateButton.setAttribute("aria-expanded", "false");
    dateButton.removeAttribute("aria-haspopup");
    actions.prepend(dateButton);
    calendar.querySelector("[data-month-prev]").textContent = "‹";
    calendar.querySelector("[data-month-next]").textContent = "›";
    context.append(calendar);
    root.querySelector(".timetable-date-row").remove();
    root.querySelector(".personal-timetable-controls").remove();
    support.append(summary, root.querySelector(".timetable-notice"));
  }

  function mountSchedule() {
    if (!staticShell) moveLegacyScheduleControls();
    const wizard = document.querySelector("#personal-wizard-dialog");
    const form = wizard.querySelector("#personal-wizard-form");
    const original = wizard.querySelector(".personal-wizard-header");
    const footer = wizard.querySelector(".personal-wizard-actions");
    const editorHead = element("header", "cv-editor-head");
    const editorBack = element("div", "personal-wizard-actions cv-editor-actions cv-editor-back");
    const editorActions = element("div", "personal-wizard-actions cv-editor-actions");
    const titleLabel = document.querySelector("#personal-wizard-title");
    titleLabel.classList.add("visually-hidden");
    editorBack.append(document.querySelector("#personal-wizard-back"));
    editorActions.append(footer.querySelector("[data-personal-close]"),
      document.querySelector("#personal-wizard-next"), document.querySelector("#personal-wizard-save"));
    editorHead.append(titleLabel, editorBack, form.querySelector(".personal-wizard-progress"), editorActions);
    original.replaceWith(editorHead);

    const controlBar = element("div", "cv-editor-controls");
    const filterBar = wizard.querySelector(".personal-week-filters");
    filterBar.before(controlBar);
    controlBar.append(filterBar, wizard.querySelector(".personal-week-actions"));
    new ResizeObserver(() => wizard.style.setProperty("--cv-editor-head", `${editorHead.offsetHeight}px`)).observe(editorHead);
    new ResizeObserver(() => wizard.style.setProperty("--cv-editor-foot", `${footer.offsetHeight}px`)).observe(footer);
  }

  function mountCatalog() {
    if (!staticShell) {
      document.querySelector("#keyword").before(icon("search"));
      context.append(filters);
    }
    const trigger = contextToggle("絞り込み", filters.id, document.querySelector("#course-filter-toggle"));
    trigger.id = "course-filter-toggle";
    const mobile = matchMedia("(max-width: 760px)");
    const clear = document.querySelector("#course-filter-clear");
    const syncFilters = () => {
      (mobile.matches ? root.querySelector(".results-header") : filters).append(clear);
      for (const group of filters.querySelectorAll(".cv-filter-group")) group.open = !mobile.matches;
    };
    mobile.addEventListener("change", syncFilters);
    syncFilters();
  }

  function contextToggle(label, controls, existing = null) {
    const trigger = existing || element("button", "cv-secondary cv-mobile-context", label);
    trigger.type = "button";
    trigger.setAttribute("aria-controls", controls);
    trigger.setAttribute("aria-expanded", "false");
    trigger.addEventListener("click", () => {
      trigger.setAttribute("aria-expanded", String(context.classList.toggle("is-open")));
    });
    if (!existing) actions.prepend(trigger);
    return trigger;
  }

  let detailContents;
  function showDetailContents(headings) {
    if (headings.length < 2) return;
    if (!detailContents) {
      detailContents = element("nav", "cv-toc");
      detailContents.id = "course-contents";
      detailContents.setAttribute("aria-label", "授業詳細の目次");
      contextToggle("ページ内目次", detailContents.id);
      context.append(detailContents);
    }
    const entries = document.createDocumentFragment();
    headings.forEach((heading, index) => {
      if (!heading.id) heading.id = `course-section-${index + 1}`;
      const link = element("a", "", heading.textContent);
      link.href = `#${heading.id}`;
      entries.append(link);
    });
    detailContents.replaceChildren(entries);
  }

  const courseGroupTones = new Map([
    ["プログラム系", "blue"],
    ["ゲーム", "purple"],
    ["デザイン", "pink"],
    ["ドローン", "teal"],
    ["セキュリティ", "orange"],
    ["その他", "slate"],
  ]);

  function courseTone(category) {
    if (courseGroupTones.has(category)) return courseGroupTones.get(category);
    if (/デザイン|映像|美術|写真|サウンド|メディア|CG/.test(category)) return "purple";
    if (/ビジネス|キャリア|資格|基礎教養|プロジェクト/.test(category)) return "gold";
    if (/データベース|ネットワーク|セキュリティ|インフラ|システム/.test(category)) return "green";
    return category ? "blue" : "neutral";
  }

  async function loadCourseGroups() {
    const byCourse = new Map();
    try {
      const url = new URL("./data/presentation-course-groups.json", document.baseURI);
      const response = await fetch(url, { cache: "no-cache" });
      if (!response.ok) return byCourse;
      for (const [label, courseIds] of Object.entries(await response.json())) {
        for (const id of courseIds) byCourse.set(id, label);
      }
    } catch {
      byCourse.clear();
    }
    return byCourse;
  }

  async function loadCourseSamples() {
    try {
      const response = await fetch(new URL("./data/course-detail-samples.json", document.baseURI), { cache: "no-cache" });
      return response.ok ? (await response.json() ?? {}) : {};
    } catch {
      return {};
    }
  }

  function courseSampleFor(course, samples) {
    const hasSummary = typeof course.summary === "string" && course.summary.trim();
    return !hasSummary && Object.hasOwn(samples, course.id) ? samples[course.id] : null;
  }

  if (calendar) mountSchedule();
  else if (filters) mountCatalog();
  globalThis.ClassViewLayout = Object.freeze({
    scheduleUrl, rememberSchedule, savedPersonalView, returnPage, rememberView, savedView, restoreView,
    showDetailContents, courseTone, loadCourseGroups, loadCourseSamples, courseSampleFor,
  });
})();
