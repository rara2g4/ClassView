(() => {
  "use strict";

  // 現在のHTMLファイルを基準に解決するため、GitHub Pagesの
  // リポジトリ名付きURL（/ClassView/）でも正しい場所を参照します。
  const initialParams = new URLSearchParams(location.search);
  const layout = globalThis.ClassViewLayout;
  const COURSES_DATA_URL = new URL("./data/courses.json", document.baseURI);
  const listRoot = document.querySelector("#course-list");
  const resultCount = document.querySelector("#result-count");
  const sampleNote = document.querySelector(".cv-catalog-sample-note");
  const keywordInput = document.querySelector("#keyword");
  const categoryFilter = document.querySelector("#category-filter");
  const styleFilter = document.querySelector("#style-filter");
  const clearFilters = document.querySelector("#course-filter-clear");
  const filterToggle = document.querySelector("#course-filter-toggle");
  const filterGroups = [...document.querySelectorAll(".cv-filter-group")];
  let courses = [];
  let catalogReady = false;
  keywordInput.value = initialParams.get("q") || "";

  const hasText = (value) =>
    typeof value === "string" && value.trim().length > 0;

  const element = (tagName, className, text) => {
    const node = document.createElement(tagName);
    if (className) node.className = className;
    if (hasText(text)) node.textContent = text.trim();
    return node;
  };

  const normalizeText = (value) =>
    String(value ?? "")
      .normalize("NFKC")
      .toLocaleLowerCase("ja")
      .replace(/\s+/g, " ")
      .trim();

  const searchFields = (course) => [
    course.summary, course.learningGoals, course.outcomes,
    ...(Array.isArray(course.topics) ? course.topics : []),
  ].filter(hasText).map((value) => {
    const text = value.replace(/\s+/g, " ").trim();
    return { text, normalized: normalizeText(text) };
  });

  const excerptFor = (record, terms) => {
    let best = { text: record.summary, matches: 0, position: 0 };
    if (terms.length) {
      for (const { text, normalized } of record.fields) {
        const positions = terms.map((term) => normalized.indexOf(term)).filter((index) => index >= 0);
        if (positions.length > best.matches) {
          best = { text, matches: positions.length, position: Math.min(...positions) };
        }
      }
    }
    if (!hasText(best.text)) return "";
    const start = Math.max(0, best.position - 18);
    const end = start + 76;
    return `${start ? "…" : ""}${best.text.slice(start, end).trim()}${end < best.text.length ? "…" : ""}`;
  };

  const populateFilter = (group, values, activeValues) => {
    const uniqueValues = [...new Set(values.filter(hasText))].sort((a, b) =>
      a.localeCompare(b, "ja")
    );
    for (const value of uniqueValues) {
      const label = element("label");
      if (group === categoryFilter) label.dataset.tone = layout.courseTone(value);
      const input = element("input");
      input.type = "checkbox";
      input.value = value;
      input.checked = activeValues.includes(value);
      label.append(input, document.createTextNode(value));
      group.append(label);
    }
  };

  const courseDetailUrl = (courseId) => {
    const url = new URL(`course.html?id=${encodeURIComponent(courseId)}`, document.baseURI);
    url.searchParams.set("from", "catalog");
    url.searchParams.set("return", `${location.pathname}${location.search}`);
    return url.href;
  };

  const createCourseCard = (record, terms) => {
    const { course } = record;
    const card = element("article", "course-card");
    card.dataset.tone = layout.courseTone(course.category);
    const titleText = course.title || "名称未設定の授業";
    const heading = element("h3");
    const titleLink = element("a", "course-card__title-link", titleText);
    titleLink.href = courseDetailUrl(course.id);
    titleLink.dataset.returnKey = course.id;
    titleLink.setAttribute("aria-label", `${titleText}の授業詳細を見る`);
    heading.append(titleLink);
    card.append(heading);

    const metadata = [course.category, course.classStyle, course.grade, record.hasSample ? "参考例" : ""].filter(hasText);
    if (metadata.length) card.append(element("p", "course-card__summary", metadata.join("　")));
    const excerpt = excerptFor(record, terms);
    if (excerpt) card.append(element("p", "cv-course-excerpt", excerpt));

    return card;
  };

  const renderCourses = (filteredCourses, terms) => {
    resultCount.textContent = `${filteredCourses.length}件の授業`;
    sampleNote.hidden = !filteredCourses.some(({ hasSample }) => hasSample);
    listRoot.setAttribute("aria-busy", "false");

    if (!filteredCourses.length) {
      const emptyState = element("div", "empty-state");
      emptyState.append(element("p", "empty-state__title", "条件に一致する授業がありません。"));
      emptyState.append(
        element("p", "", "検索語や絞り込み条件を変更してください。")
      );
      listRoot.replaceChildren(emptyState);
      return;
    }

    const fragment = document.createDocumentFragment();
    filteredCourses.forEach((record) => fragment.append(createCourseCard(record, terms)));
    listRoot.replaceChildren(fragment);
  };

  const applyFilters = () => {
    if (!catalogReady) return;
    const terms = normalizeText(keywordInput.value).split(" ").filter(Boolean);
    const selectedValues = (group) => [...group.querySelectorAll("input:checked")].map((input) => input.value);
    const categories = selectedValues(categoryFilter);
    const classStyles = selectedValues(styleFilter);
    const count = categories.length + classStyles.length;
    clearFilters.disabled = !count;
    filterToggle.textContent = count ? `絞り込み（${count}）` : "絞り込み";

    const url = new URL(location.href);
    for (const [name, values] of [["q", keywordInput.value ? [keywordInput.value] : []],
      ["category", categories], ["style", classStyles]]) {
      url.searchParams.delete(name);
      values.forEach((value) => url.searchParams.append(name, value));
    }
    if (url.href !== location.href) history.replaceState(history.state, "", url);

    const filteredCourses = courses.filter(({ course, text }) => {
      const matchesKeyword = terms.every((term) => text.includes(term));
      const matchesCategory = !categories.length || categories.includes(course.category);
      const matchesStyle = !classStyles.length || classStyles.includes(course.classStyle);
      return matchesKeyword && matchesCategory && matchesStyle;
    });

    renderCourses(filteredCourses, terms);
  };

  const showLoadError = () => {
    resultCount.textContent = "授業を表示できませんでした";
    listRoot.setAttribute("aria-busy", "false");
    const retry = element("button", "cv-secondary", "再試行");
    retry.type = "button";
    retry.addEventListener("click", () => { void loadCourses(); });
    listRoot.replaceChildren(element("p", "error-message", "授業情報を読み込めませんでした。"), retry);
  };

  const loadCourses = async () => {
    listRoot.setAttribute("aria-busy", "true");
    listRoot.replaceChildren(element("p", "loading", "授業情報を読み込んでいます。"));
    try {
      const [response, groups, samples] = await Promise.all([
        fetch(COURSES_DATA_URL, { cache: "no-cache" }),
        layout.loadCourseGroups(),
        layout.loadCourseSamples(),
      ]);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data.courses)) throw new Error("Invalid course catalog");
      courses = data.courses.map((course) => {
        const sample = layout.courseSampleFor(course, samples);
        const lesson = sample || course;
        const fields = searchFields(lesson);
        const category = groups.get(course.id) || course.category;
        return { course: { ...course, category }, summary: lesson.summary, fields, hasSample: Boolean(sample),
          text: [normalizeText(course.title), normalizeText(course.category), normalizeText(category),
          ...fields.map(({ normalized }) => normalized)].join(" ") };
      });

      populateFilter(categoryFilter, courses.map(({ course }) => course.category), initialParams.getAll("category"));
      populateFilter(styleFilter, data.courses.map((course) => course.classStyle), initialParams.getAll("style"));
      catalogReady = true;
      applyFilters();
      const view = layout.savedView("catalog");
      if (view?.filterOpen && filterToggle.getAttribute("aria-expanded") === "false") filterToggle.click();
      if (Array.isArray(view?.groups)) {
        filterGroups.forEach((group, index) => { group.open = Boolean(view.groups[index]); });
      }
      layout.restoreView(view);
    } catch (error) {
      console.error("授業一覧の読み込みに失敗しました。", error);
      showLoadError();
    }
  };

  keywordInput.addEventListener("input", applyFilters);
  keywordInput.addEventListener("search", applyFilters);
  categoryFilter.addEventListener("change", applyFilters);
  styleFilter.addEventListener("change", applyFilters);
  clearFilters.addEventListener("click", () => {
    document.querySelectorAll("#course-search-filters input:checked").forEach((input) => { input.checked = false; });
    applyFilters();
    keywordInput.focus({ preventScroll: true });
  });

  window.addEventListener("pagehide", () => layout.rememberView("catalog", {
    filterOpen: filterToggle.getAttribute("aria-expanded") === "true",
    groups: filterGroups.map((group) => group.open),
  }));
  loadCourses();
})();
