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
  const params = new URLSearchParams(location.search);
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

  function navigationUrl(page, values) {
    const url = new URL(page, document.baseURI);
    for (const [key, value] of Object.entries(values)) {
      if (value) url.searchParams.set(key, value);
    }
    return url.href;
  }

  function readScheduleReturn() {
    const value = params.get("return");
    if (!value) return null;
    try {
      const url = new URL(value, document.baseURI);
      if (url.origin !== location.origin) return null;
      const isSchedule = ["index.html", "timetable.html", "./"].some(
        (name) => url.pathname === new URL(name, document.baseURI).pathname,
      );
      return isSchedule ? url.searchParams : null;
    } catch {
      return null;
    }
  }
  const scheduleReturn = readScheduleReturn();
  const mode = params.get("demo");
  const scope = scheduleReturn?.get("scope");

  function destination(id, kind, label) {
    const existing = document.getElementById(id);
    const target = existing || element("a", "site-navigation__link");
    if (!existing) {
      target.href = navigationUrl("index.html", {
        scope: kind, demo: mode, date: scheduleReturn?.get("date"), view: scheduleReturn?.get("view"),
      });
      if (scope === kind) target.setAttribute("aria-current", "page");
    }
    return labelled(target, kind === "school" ? "school" : "calendar", label);
  }

  courses.href = navigationUrl("courses.html", { demo: mode === "1" ? mode : null });
  if (params.get("from") === "catalog") courses.setAttribute("aria-current", "page");
  links.replaceChildren(
    destination("personal-mode-button", "personal", "自分の時間割"),
    destination("school-mode-button", "school", "学校全体の時間割"),
    labelled(courses, "search", "授業を探す"),
  );
  labelled(settings, "settings", "表示設定");

  const shell = element("div", "cv-shell");
  const context = element("div", "cv-context");
  const actions = element("div", "cv-sidebar-actions");
  const support = element("div", "cv-support");
  sidebar.replaceChildren(brand, links, actions, context, support);
  actions.append(settings);
  sidebar.before(shell);
  shell.append(sidebar, root);
  document.documentElement.classList.add("classview-v2");

  function mountSchedule() {
    const title = element("div", "cv-date-stack");
    const toolbar = root.querySelector(".timetable-toolbar");
    const right = element("div", "cv-toolbar-right");
    const dateButton = document.querySelector("#calendar-button");
    const summary = document.querySelector("#personal-profile-summary");
    title.append(document.querySelector("#timetable-date-heading"),
      toolbar.querySelector(".timetable-date-navigation"));
    right.append(toolbar.querySelector(".timetable-view-switch"), document.querySelector("#personal-settings-button"));
    toolbar.append(title, right);
    dateButton.textContent = "カレンダー・補助情報";
    dateButton.classList.add("cv-secondary", "cv-mobile-context");
    dateButton.setAttribute("aria-expanded", "false");
    dateButton.removeAttribute("aria-haspopup");
    actions.prepend(dateButton);
    calendar.querySelector("[data-month-prev]").textContent = "‹";
    calendar.querySelector("[data-month-next]").textContent = "›";
    context.append(calendar);
    root.querySelector(".timetable-date-row").remove();
    root.querySelector(".personal-timetable-controls").remove();
    support.append(summary, root.querySelector(".timetable-notice"),
      document.querySelector("#demo-mode-banner"), root.querySelector(".demo-mode-entry"));
    if (!support.parentNode) sidebar.append(support);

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
    const input = document.querySelector("#keyword");
    input.before(icon("search"));
    context.append(filters);
    const trigger = element("button", "cv-secondary cv-mobile-context", "絞り込み");
    trigger.type = "button";
    trigger.setAttribute("aria-controls", filters.id);
    trigger.setAttribute("aria-expanded", "false");
    trigger.addEventListener("click", () => {
      trigger.setAttribute("aria-expanded", String(context.classList.toggle("is-open")));
    });
    actions.prepend(trigger);
  }

  function showDetailContents(headings) {
    if (headings.length < 2) return;
    const contents = element("nav", "cv-toc");
    contents.setAttribute("aria-label", "授業詳細の目次");
    headings.forEach((heading, index) => {
      if (!heading.id) heading.id = `course-section-${index + 1}`;
      const link = element("a", "", heading.textContent);
      link.href = `#${heading.id}`;
      contents.append(link);
    });
    const trigger = element("button", "cv-secondary cv-mobile-context", "ページ内目次");
    trigger.type = "button";
    contents.id = "course-contents";
    trigger.setAttribute("aria-controls", contents.id);
    trigger.setAttribute("aria-expanded", "false");
    trigger.addEventListener("click", () => {
      trigger.setAttribute("aria-expanded", String(context.classList.toggle("is-open")));
    });
    actions.prepend(trigger);
    context.append(contents);
  }

  function courseTone(category) {
    if (/デザイン|映像|美術|写真|サウンド|メディア|CG/.test(category)) return "purple";
    if (/ビジネス|キャリア|資格|基礎教養|プロジェクト/.test(category)) return "gold";
    if (/データベース|ネットワーク|セキュリティ|インフラ|システム/.test(category)) return "green";
    return "blue";
  }

  if (calendar) mountSchedule();
  else if (filters) mountCatalog();
  globalThis.ClassViewLayout = Object.freeze({ showDetailContents, courseTone });
})();
