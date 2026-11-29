(() => {
  "use strict";

  const searchParams = new URLSearchParams(window.location.search);
  const demoMode = searchParams.get("demo") === "1";
  // 現在のHTMLファイルを基準に解決するため、GitHub Pagesの
  // リポジトリ名付きURL（/ClassView/）でも正しい場所を参照します。
  const COURSES_DATA_URL = new URL(
    demoMode ? "./data/demo/courses.json" : "./data/courses.json",
    document.baseURI,
  );
  const root = document.querySelector("#course");
  const returnSource = searchParams.get("from");
  const returnUrl = (() => {
    if (!["personal", "timetable", "catalog"].includes(returnSource)) return "";
    const value = searchParams.get("return");
    if (!value) return "";
    try {
      const url = new URL(value, window.location.href);
      const pages = returnSource === "catalog" ? ["courses.html"] : ["index.html", "timetable.html", "./"];
      const validPage = pages.some((page) => new URL(page, document.baseURI).pathname === url.pathname);
      if (url.origin !== window.location.origin || !validPage) return "";
      return `${url.pathname}${url.search}${url.hash}`;
    } catch (_error) {
      return "";
    }
  })();
  const courseListUrl = returnUrl || `courses.html?demo=${demoMode ? "1" : "0"}`;
  const returnLabel = returnUrl && returnSource === "personal" ? "履修選択へ戻る" :
    returnUrl && returnSource === "timetable" ? "時間割に戻る" : "授業一覧へ戻る";

  const hasText = (value) =>
    typeof value === "string" && value.trim().length > 0;

  const element = (tagName, className, text) => {
    const node = document.createElement(tagName);
    if (className) node.className = className;
    if (hasText(text)) node.textContent = text.trim();
    return node;
  };

  const createCourseHeader = (course) => {
    const header = element("header", "course-header");
    if (demoMode) header.append(element("p", "course-demo-label", "デモデータ"));
    header.append(element("h1", "", course.title || "授業詳細"));
    const metadata = [course.category, course.classStyle].filter(hasText);
    if (metadata.length) header.append(element("p", "cv-detail-meta", metadata.join("　・　")));
    return header;
  };

  const createFact = (label, value, wide = false) => {
    const item = element("div", `course-facts__item course-facts__item--${wide ? "wide" : "compact"}`);
    item.append(element("dt", "", label), element("dd", "", value));
    return item;
  };

  const createCourseFacts = (course) => {
    const academicYear = hasText(course.academicYear)
      ? course.academicYear.trim().endsWith("年度")
        ? course.academicYear.trim()
        : `${course.academicYear.trim()}年度`
      : "";
    const facts = [
      { label: "講師", value: course.instructor },
      { label: "対象学年", value: course.grade },
      { label: "授業形式", value: course.classStyle },
      { label: "区分", value: course.courseType },
      { label: "年度", value: academicYear },
      ...(globalThis.ClassViewCourseMeasurements?.facts(course) || []),
      { label: "前提知識", value: course.prerequisites, wide: true },
    ].filter(({ value }) => hasText(value));
    const list = element("dl", "course-facts");
    facts.forEach(({ label, value, wide }) => list.append(createFact(label, value, wide)));
    return list;
  };

  const readTimetableFacts = async (courseId) => {
    const directory = new URL(demoMode ? "./data/demo/timetable/" : "./data/timetable/", document.baseURI);
    const read = async (name, version) => {
      const url = new URL(name, directory);
      if (version) url.searchParams.set("v", version);
      const response = await fetch(url, { cache: version ? "default" : "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${name}`);
      return response.json();
    };
    const manifest = await read("manifest.json");
    const months = await Promise.all(manifest.months.map((month) => read(`${month}.json`, manifest.version)));
    const slots = new Map();
    const rooms = new Set();
    const instructors = new Set();
    const weekdays = ["月", "火", "水", "木", "金", "土", "日"];
    for (const month of months) {
      for (const [date, entries] of Object.entries(month.days)) {
        const day = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
        for (const entry of entries) {
          if (entry.courseId !== courseId) continue;
          slots.set(day * 100 + entry.period, `${weekdays[day]}曜 ${entry.period}限`);
          entry.rooms?.filter(hasText).forEach((room) => rooms.add(room));
          entry.instructors?.filter(hasText).forEach((instructor) => instructors.add(instructor));
        }
      }
    }
    return {
      slots: [...slots].sort(([left], [right]) => left - right).map(([, label]) => label).join("・"),
      rooms: [...rooms].join("・"),
      instructors: [...instructors].join("・"),
    };
  };

  const createPrimaryInfo = (course) => {
    const items = [
      ["到達目標", course.learningGoals],
      ["授業の進め方", course.classFlow],
      ["身につく知識・できるようになること", course.outcomes],
    ].filter(([, value]) => hasText(value));

    if (!items.length) return null;

    const section = element("section", "primary-info");
    section.setAttribute("aria-label", "授業の主要情報");

    items.forEach(([heading, body]) => {
      const item = element("article", "primary-info__item");
      item.append(element("h2", "", heading));
      item.append(element("p", "", body));
      section.append(item);
    });

    return section;
  };

  const createListSection = (heading, items) => {
    const validItems = Array.isArray(items) ? items.filter(hasText) : [];
    if (!validItems.length) return null;

    const section = element("section", "content-section");
    section.append(element("h3", "", heading));
    const list = element("ul", "content-list");
    validItems.forEach((item) => list.append(element("li", "", item)));
    section.append(list);
    return section;
  };

  const createSuitableForSection = (body) => {
    if (!hasText(body)) return null;

    const section = element("section", "suitable-for");
    section.append(
      element("h2", "suitable-for__heading", "向いている学生")
    );
    section.append(element("p", "", body));
    return section;
  };

  const formatSessionLabel = (session, index) => {
    if (!hasText(session)) return `第${index + 1}回`;

    const value = session.trim();
    if (/^第.+回$/.test(value)) return value;

    const numericSession = value.match(/^(\d+)(?:\s*[〜～~-]\s*(\d+))?$/);
    if (!numericSession) return value;

    const [, start, end] = numericSession;
    return end ? `第${start}〜${end}回` : `第${start}回`;
  };

  const createScheduleSection = (schedule) => {
    const validItems = Array.isArray(schedule)
      ? schedule.filter(
          (item) => item && (hasText(item.title) || hasText(item.description))
        )
      : [];
    if (!validItems.length) return null;

    const section = element(
      "section",
      "content-section content-section--schedule"
    );
    section.append(element("h3", "", "授業回ごとの内容"));
    const list = element("ul", "schedule-list");

    validItems.forEach((item, index) => {
      const row = element("li");
      row.append(
        element(
          "span",
          "schedule-list__session",
          formatSessionLabel(item.session, index)
        )
      );
      const detail = element("p", "schedule-list__detail");
      if (hasText(item.title)) detail.append(element("strong", "", item.title));
      if (hasText(item.title) && hasText(item.description)) {
        detail.append(document.createTextNode(" — "));
      }
      if (hasText(item.description)) {
        detail.append(document.createTextNode(item.description.trim()));
      }
      row.append(detail);
      list.append(row);
    });

    section.append(list);
    return section;
  };

  const createImageSection = (images) => {
    const validImages = Array.isArray(images)
      ? images.filter((image) => image && hasText(image.src))
      : [];
    if (!validImages.length) return null;

    const section = element("section", "content-section");
    section.append(element("h3", "", "授業風景"));
    const grid = element("div", "image-grid");

    validImages.forEach((image) => {
      const figure = element("figure", "course-image");
      const img = element("img");
      img.src = image.src.trim();
      img.alt = hasText(image.alt) ? image.alt.trim() : "授業風景";
      img.loading = "lazy";
      figure.append(img);
      if (hasText(image.caption)) {
        figure.append(element("figcaption", "", image.caption));
      }
      grid.append(figure);
    });

    section.append(grid);
    return section;
  };

  const createSupplementaryInfo = (course, works = []) => {
    const shortSections = [
      createListSection("主な学習内容", course.topics),
      createListSection("使用するソフトウェアや教材", course.tools),
    ].filter(Boolean);
    const fullWidthSections = [
      createListSection("課題や制作物の例", course.assignments),
      globalThis.ClassViewWorks?.createSection(works),
      createScheduleSection(course.schedule),
      createImageSection(course.images),
    ].filter(Boolean);

    if (!shortSections.length && !fullWidthSections.length) return null;

    const wrapper = element("div", "supplementary");
    wrapper.append(element("h2", "visually-hidden", "授業について詳しく"));

    if (shortSections.length) {
      const grid = element("div", "supplementary__short-grid");
      shortSections.forEach((section) => grid.append(section));
      wrapper.append(grid);
    }

    fullWidthSections.forEach((section) => wrapper.append(section));
    return wrapper;
  };

  const createReturnLink = (withArrow = false) => {
    const link = element("a", "text-link");
    link.href = courseListUrl;
    link.dataset.courseReturn = returnUrl ? returnSource : "catalog";

    if (withArrow) {
      const arrow = element("span", "", "←");
      arrow.setAttribute("aria-hidden", "true");
      link.append(arrow, document.createTextNode(returnLabel));
    } else {
      link.textContent = returnLabel;
    }

    return link;
  };

  const createReturnNavigation = () => {
    const navigation = element("nav", "cv-detail-back");
    navigation.setAttribute("aria-label", "元の画面に戻る");
    navigation.append(createReturnLink(true));
    return navigation;
  };

  const createFeedbackSection = (course) => {
    if (demoMode) return null;
    const feedback = globalThis.ClassViewFeedback;
    if (!feedback?.config?.enabled) return null;

    const feedbackUrl = feedback.createFeedbackUrl(course);
    if (!feedbackUrl) {
      console.warn(
        "授業IDまたは授業名を確認できないため、フィードバック導線を表示しません。"
      );
      return null;
    }

    const section = element("section", "course-feedback");
    const heading = element(
      "h2",
      "course-feedback__heading",
      "この授業を受講した方へ"
    );
    heading.id = "course-feedback-heading";
    section.setAttribute("aria-labelledby", heading.id);
    section.append(heading);
    section.append(
      element(
        "p",
        "course-feedback__description",
        "今後の授業改善やClassViewの情報改善に役立てるため、実際に授業を受講した方からフィードバックを募集しています。"
      )
    );

    const link = element("a", "text-link course-feedback__link");
    link.href = feedbackUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.append(
      document.createTextNode("フィードバックを送る"),
      element("span", "", "→")
    );
    section.append(link);
    return section;
  };

  const renderCourse = (course, works = []) => {
    const fragment = document.createDocumentFragment();
    fragment.append(createReturnNavigation(), createCourseHeader(course));
    const layout = element("div", "cv-detail-grid");
    const prose = element("article", "cv-detail-article");
    const details = element("aside", "cv-detail-info");
    const facts = createCourseFacts(course);
    details.hidden = facts.childElementCount === 0;
    details.append(element("h2", "", "基本情報"), facts);
    if (hasText(course.summary)) {
      const summary = element("section", "cv-detail-summary");
      summary.append(element("h2", "", "授業概要"), element("p", "course-summary", course.summary));
      prose.append(summary);
    }

    const primary = createPrimaryInfo(course);
    if (primary) prose.append(primary);

    const suitableFor = createSuitableForSection(course.suitableFor);
    if (suitableFor) prose.append(suitableFor);

    const supplementary = createSupplementaryInfo(course, works);
    if (supplementary) prose.append(supplementary);

    const feedback = createFeedbackSection(course);
    if (feedback) prose.append(feedback);
    layout.append(prose, details);
    fragment.append(layout);

    root.setAttribute("aria-busy", "false");
    root.replaceChildren(fragment);
    document.body.classList.add("course-page-ready");
    document.title = `${course.title || "授業詳細"} | ClassView`;
    globalThis.ClassViewLayout?.showDetailContents(
      [...prose.querySelectorAll("h2:not(.visually-hidden), h3:not(.visually-hidden)")],
    );
    void readTimetableFacts(course.id).then(({ slots, rooms, instructors }) => {
      if (!hasText(course.instructor) && instructors) facts.prepend(createFact("講師", instructors));
      if (slots) facts.append(createFact("開講時限", slots));
      if (rooms) facts.append(createFact("教室", rooms));
      details.hidden = facts.childElementCount === 0;
    }).catch(() => { /* Course details are still available if timetable data cannot be opened. */ });
  };

  const renderNotFound = () => {
    const section = element("section", "not-found");
    section.append(element("h1", "", "授業が見つかりません"));
    section.append(
      element("p", "", "指定された授業は存在しないか、URLが正しくありません。")
    );
    section.append(createReturnLink());
    root.setAttribute("aria-busy", "false");
    root.replaceChildren(section);
    document.title = "授業が見つかりません | ClassView";
  };

  const renderLoadError = () => {
    const section = element("section", "not-found");
    section.append(element("h1", "", "授業情報を読み込めませんでした"));
    section.append(
      element("p", "error-message", "時間をおいて再度お試しください。")
    );
    section.append(createReturnLink());
    root.setAttribute("aria-busy", "false");
    root.replaceChildren(section);
  };

  const loadCourse = async () => {
    const courseId = searchParams.get("id");

    try {
      const response = await fetch(COURSES_DATA_URL, { cache: "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const courses = Array.isArray(data.courses) ? data.courses : [];
      const course = courses.find((item) => item.id === courseId);

      if (!course) {
        renderNotFound();
        return;
      }

      const works = globalThis.ClassViewWorks
        ? await globalThis.ClassViewWorks.loadForCourse(course)
        : [];
      renderCourse(course, works);
    } catch (error) {
      console.error("授業情報の読み込みに失敗しました。", error);
      renderLoadError();
    }
  };

  document.body.classList.toggle("is-demo-mode", demoMode);
  loadCourse();
})();
