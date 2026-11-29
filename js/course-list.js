(() => {
  "use strict";

  // 現在のHTMLファイルを基準に解決するため、GitHub Pagesの
  // リポジトリ名付きURL（/ClassView/）でも正しい場所を参照します。
  const initialParams = new URLSearchParams(location.search);
  const demoMode = initialParams.get("demo") === "1";
  const COURSES_DATA_URL = new URL(demoMode ? "./data/demo/courses.json" : "./data/courses.json", document.baseURI);
  const listRoot = document.querySelector("#course-list");
  const resultCount = document.querySelector("#result-count");
  const keywordInput = document.querySelector("#keyword");
  const categoryFilter = document.querySelector("#category-filter");
  const styleFilter = document.querySelector("#style-filter");
  const clearFilters = document.querySelector("#course-filter-clear");
  let courses = [];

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

  const searchableText = (course) =>
    normalizeText(
      [
        course.title,
        course.summary,
        course.category,
        course.learningGoals,
        course.outcomes,
        ...(Array.isArray(course.topics) ? course.topics : []),
      ].join(" ")
    );

  const populateFilter = (group, values, activeValues) => {
    const uniqueValues = [...new Set(values.filter(hasText))].sort((a, b) =>
      a.localeCompare(b, "ja")
    );
    for (const value of uniqueValues) {
      const label = element("label");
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
    if (demoMode) url.searchParams.set("demo", "1");
    url.searchParams.set("from", "catalog");
    url.searchParams.set("return", `${location.pathname}${location.search}`);
    return url.href;
  };

  const createCourseCard = (course) => {
    const card = element("article", "course-card");
    const titleText = course.title || "名称未設定の授業";
    const heading = element("h3");
    const titleLink = element("a", "course-card__title-link", titleText);
    titleLink.href = courseDetailUrl(course.id);
    titleLink.setAttribute("aria-label", `${titleText}の授業詳細を見る`);
    heading.append(titleLink);
    card.append(heading);

    const metadata = [course.category, course.classStyle, course.grade].filter(hasText);
    if (metadata.length) card.append(element("p", "course-card__summary", metadata.join("　")));

    return card;
  };

  const renderCourses = (filteredCourses) => {
    resultCount.textContent = `${filteredCourses.length}件の授業`;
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
    filteredCourses.forEach((course) => fragment.append(createCourseCard(course)));
    listRoot.replaceChildren(fragment);
  };

  const applyFilters = () => {
    const terms = normalizeText(keywordInput.value).split(" ").filter(Boolean);
    const selectedValues = (group) => [...group.querySelectorAll("input:checked")].map((input) => input.value);
    const categories = selectedValues(categoryFilter);
    const classStyles = selectedValues(styleFilter);

    const url = new URL(location.href);
    for (const [name, values] of [["q", keywordInput.value ? [keywordInput.value] : []],
      ["category", categories], ["style", classStyles]]) {
      url.searchParams.delete(name);
      values.forEach((value) => url.searchParams.append(name, value));
    }
    if (url.href !== location.href) history.replaceState(history.state, "", url);

    const filteredCourses = courses.filter((course) => {
      const text = searchableText(course);
      const matchesKeyword = terms.every((term) => text.includes(term));
      const matchesCategory = !categories.length || categories.includes(course.category);
      const matchesStyle = !classStyles.length || classStyles.includes(course.classStyle);
      return matchesKeyword && matchesCategory && matchesStyle;
    });

    renderCourses(filteredCourses);
  };

  const showLoadError = () => {
    resultCount.textContent = "授業を表示できませんでした";
    listRoot.setAttribute("aria-busy", "false");
    listRoot.replaceChildren(
      element(
        "p",
        "error-message",
        "授業情報を読み込めませんでした。時間をおいて再度お試しください。"
      )
    );
  };

  const loadCourses = async () => {
    try {
      const response = await fetch(COURSES_DATA_URL, { cache: "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      courses = Array.isArray(data.courses) ? data.courses : [];

      populateFilter(categoryFilter, courses.map((course) => course.category), initialParams.getAll("category"));
      populateFilter(styleFilter, courses.map((course) => course.classStyle), initialParams.getAll("style"));
      keywordInput.value = initialParams.get("q") || "";
      applyFilters();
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
    categoryFilter.querySelector("input")?.focus();
  });

  loadCourses();
})();
