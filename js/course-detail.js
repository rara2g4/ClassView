(() => {
  "use strict";

  const searchParams = new URLSearchParams(window.location.search);
  const site = globalThis.ClassViewLayout;
  // 現在のHTMLファイルを基準に解決するため、GitHub Pagesの
  // リポジトリ名付きURL（/ClassView/）でも正しい場所を参照します。
  const COURSES_DATA_URL = new URL(
    "./data/courses.json",
    document.baseURI,
  );
  const root = document.querySelector("#course");
  const returnSource = searchParams.get("from");
  const returnUrl = site.returnPage(returnSource)?.href;
  const courseListUrl = returnUrl || "courses.html";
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
    header.append(element("h1", "", course.title || "授業詳細"));
    const metadata = [course.category, course.classStyle].filter(hasText);
    if (metadata.length) {
      const meta = element("p", "cv-detail-meta", metadata.join("　・　"));
      if (hasText(course.category)) meta.dataset.tone = site.courseTone(course.category);
      header.append(meta);
    }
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

  const parseDate = (key) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key || "")) return null;
    const date = new Date(`${key}T00:00:00Z`);
    return !Number.isNaN(+date) && date.toISOString().slice(0, 10) === key ? date : null;
  };
  const dateKey = (date) => date.toISOString().slice(0, 10);
  const shiftDate = (date, offset) => new Date(+date + offset * 86400000);
  const formatDate = new Intl.DateTimeFormat("ja-JP", {
    year: "numeric", month: "numeric", day: "numeric", weekday: "short", timeZone: "UTC",
  });
  const weekdays = "日月火水木金土";
  const textList = (values) => (Array.isArray(values) ? values.filter(hasText) : []);

  const readPresentationFacts = async (read, manifest, courseId) => {
    if (manifest.academicYear !== "2026" || manifest.termPeriods?.length || manifest.homerooms?.length) return null;
    const source = await read("../presentation-enrollment.json", manifest.version);
    const start = parseDate(source.sourcePeriod?.startDate);
    const end = parseDate(source.sourcePeriod?.endDate);
    if (source.schemaVersion !== 1 || source.timetableVersion !== manifest.version ||
        !start || !end || start > end || !source.days || typeof source.days !== "object") return null;
    const rows = [];
    for (const [key, entries] of Object.entries(source.days).sort(([a], [b]) => a.localeCompare(b))) {
      const date = parseDate(key);
      if (!date || date < start || date > end || !Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (entry.kind === "class" && entry.courseId === courseId && Number.isInteger(entry.period)) {
          rows.push({ key, entry });
        }
      }
    }
    if (!rows.length) return null;
    const timing = await read("periods.json", manifest.version).catch(() => null);
    return { start, end, rows, periods: timing?.periods };
  };

  const readTimetableFacts = async (courseId) => {
    const directory = new URL("./data/timetable/", document.baseURI);
    const read = async (name, version) => {
      const url = new URL(name, directory);
      if (version) url.searchParams.set("v", version);
      const response = await fetch(url, { cache: version ? "default" : "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${name}`);
      return response.json();
    };
    const manifest = await read("manifest.json");
    if (!Array.isArray(manifest.months) || !hasText(manifest.version)) throw new Error("Invalid timetable manifest");
    const months = manifest.months.filter((month) => /^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)).sort();
    const requested = ["personal", "timetable"].includes(returnSource) && returnUrl
      ? parseDate(searchParams.get("date")) : null;
    const requestedEntry = requested && searchParams.get("entry");
    const viewed = requested || parseDate(new URL(site.scheduleUrl()).searchParams.get("date"));
    const monday = viewed && shiftDate(viewed, -((viewed.getUTCDay() + 6) % 7));
    const start = requested ? dateKey(requested) : monday ? dateKey(monday) : months.at(-1) || "";
    const end = requested ? start : monday ? dateKey(shiftDate(monday, 6)) : `${start}-31`;
    const includedMonths = months.filter((month) => month >= start.slice(0, 7) && month <= end.slice(0, 7));
    const [outcomes, presentation] = await Promise.all([
      Promise.allSettled(includedMonths.map(async (month) => {
        const data = await read(`${month}.json`, manifest.version);
        if (data?.yearMonth !== month || !data.days || typeof data.days !== "object") throw new Error("Invalid timetable month");
        return data.days;
      })),
      readPresentationFacts(read, manifest, courseId).catch(() => null),
    ]);
    const homerooms = new Map((manifest.homerooms || []).map(({ id, label }) => [id, label]));
    const rows = [];
    for (const outcome of outcomes) {
      if (outcome.status !== "fulfilled") continue;
      for (const [key, entries] of Object.entries(outcome.value)) {
        if (key < start || key > end || !parseDate(key) || !Array.isArray(entries)) continue;
        entries.filter((entry) => entry.kind === "class" && entry.courseId === courseId &&
          (!requestedEntry || entry.entryId === requestedEntry)).forEach((entry) => {
          rows.push({ key, entry });
        });
      }
    }
    const selectedCandidates = !rows.length && requested && returnSource === "personal"
      ? presentation?.rows.filter(({ key, entry }) => key === start && (!requestedEntry || entry.entryId === requestedEntry))
      : [];
    if (selectedCandidates?.length) rows.push(...selectedCandidates);
    return { rows: rows.sort((a, b) => a.key.localeCompare(b.key) || a.entry.period - b.entry.period),
      presentation, homerooms, requested, failed: outcomes.some(({ status }) => status === "rejected"),
      label: selectedCandidates?.length ? "PDF掲載の履修候補（発表用）" : requested ? formatDate.format(requested)
        : monday ? `${formatDate.format(monday)}からの1週間`
          : start ? `${start.replace("-", "年")}月の登録分` : "" };
  };

  const formatPeriods = (entries) => {
    const ranges = [];
    for (const period of [...new Set(entries.map(({ period }) => period))].sort((a, b) => a - b)) {
      const last = ranges.at(-1);
      if (last && period === last[1] + 1) last[1] = period;
      else ranges.push([period, period]);
    }
    return ranges.map(([first, last]) => first === last ? `${first}限` : `${first}〜${last}限`).join("・");
  };

  const createPresentationSummary = ({ start, end, rows, periods }) => {
    const byDate = new Map();
    const byWeekday = new Map();
    for (const { key, entry } of rows) {
      if (!byDate.has(key)) byDate.set(key, []);
      byDate.get(key).push(entry);
      const weekday = parseDate(key).getUTCDay();
      if (!byWeekday.has(weekday)) byWeekday.set(weekday, []);
      byWeekday.get(weekday).push(entry);
    }
    const section = element("section", "cv-detail-summary cv-presentation-summary");
    const heading = element("h2", "", "開講の概要");
    heading.id = "presentation-offerings";
    const facts = element("dl", "cv-presentation-summary__facts");
    const sortedDays = [...byWeekday].sort(([a], [b]) => ((a + 6) % 7) - ((b + 6) % 7));
    const slots = sortedDays.map(([weekday, entries]) =>
      `${weekdays[weekday]}曜${formatPeriods(entries)}`).join(" / ");
    const periodNumbers = [...new Set(rows.map(({ entry }) => entry.period))].sort((a, b) => a - b);
    const hours = periodNumbers.flatMap((period) => {
      const time = periods?.[period];
      return hasText(time?.start) && hasText(time?.end) ? [`${period}限 ${time.start}〜${time.end}`] : [];
    }).join(" / ");
    const valuesFor = (field) => [...new Set(rows.flatMap(({ entry }) => textList(entry[field])))].join("・");
    facts.append(createFact("掲載曜日・時限", slots));
    if (hours) facts.append(createFact("授業時間", hours));
    const rooms = valuesFor("rooms");
    const notes = valuesFor("notes");
    if (rooms) facts.append(createFact("教室・開催場所", rooms));
    if (notes) facts.append(createFact("時間割の補足", notes));

    const dates = element("details", "cv-presentation-summary__dates");
    dates.append(element("summary", "", `掲載日を確認（${byDate.size}日）`));
    const list = element("ul", "content-list");
    for (const [key, entries] of byDate) {
      const time = element("time", "", formatDate.format(parseDate(key)));
      time.dateTime = key;
      const item = element("li");
      // Keep the room and notes attached to the periods where they actually appear.
      const byDetails = new Map();
      for (const entry of entries) {
        const label = [...textList(entry.rooms), ...textList(entry.notes)].join("・");
        if (!byDetails.has(label)) byDetails.set(label, []);
        byDetails.get(label).push(entry);
      }
      const descriptions = [...byDetails].map(([label, group]) =>
        label ? `${formatPeriods(group)}（${label}）` : formatPeriods(group));
      item.append(time, document.createTextNode(`　${descriptions.join(" / ")}`));
      list.append(item);
    }
    dates.append(list);
    section.append(heading, element("p", "cv-offering-range",
      `発表用時間割の掲載分（${formatDate.format(start)}〜${formatDate.format(end)}）`), facts, dates);
    return section;
  };

  const renderTimetableFacts = async (section, courseId, showPresentation) => {
    section.setAttribute("aria-busy", "true");
    section.replaceChildren(element("p", "loading", "開講情報を読み込んでいます。"));
    let data;
    try { data = await readTimetableFacts(courseId); }
    catch { data = { rows: [], failed: true }; }
    if (data.presentation) showPresentation(data.presentation);
    const panel = section.parentElement;
    panel.hidden = Boolean(data.presentation && !data.rows.length && !data.failed);
    panel.open = !data.presentation || Boolean(data.requested || data.failed);
    section.replaceChildren();
    if (data.label) section.append(element("p", "cv-offering-range", data.label));
    let more;
    for (const [index, { key, entry }] of data.rows.entries()) {
      if (index === 4) {
        more = element("details", "cv-offering-more");
        more.append(element("summary", "", `残り${data.rows.length - index}件の開講情報`));
        section.append(more);
      }
      const item = element("div", "cv-offering");
      item.append(element("h3", "", `${formatDate.format(parseDate(key))} ${entry.period}限${entry.status === "tentative" ? "（予定）" : ""}`));
      const grades = Array.isArray(entry.grades) ? entry.grades.filter(Number.isInteger) : [];
      const groups = textList(entry.groupTags);
      const homerooms = textList(entry.homeroomIds).map((id) => data.homerooms.get(id)).filter(hasText);
      const audience = [grades.length ? `${grades.join("・")}年` : entry.gradeRaw,
        homerooms.join("・"), groups.join("・")].filter(hasText);
      const list = element("dl", "course-facts");
      for (const [label, value] of [
        ["教室", textList(entry.rooms).join("・")],
        ["対象", [...new Set(audience)].join(" / ")],
        ["担当", textList(entry.instructors).join("・")],
        ["補足", textList(entry.notes).join("・")],
      ]) {
        if (value) list.append(createFact(label, value));
      }
      item.append(list);
      (more || section).append(item);
    }
    if (data.failed) {
      section.append(element("p", "error-message", data.rows.length
        ? "一部の開講情報を取得できませんでした。" : "開講情報を取得できませんでした。"));
      const retry = element("button", "cv-secondary", "開講情報を再試行");
      retry.type = "button";
      retry.addEventListener("click", () => { void renderTimetableFacts(section, courseId, showPresentation); });
      section.append(retry);
    } else if (!data.rows.length) {
      const link = element("a", "text-link", "時間割で確認");
      link.href = site.scheduleUrl();
      section.append(element("p", "cv-offering-range", "この期間に開講情報は登録されていません。"), link);
    }
    section.setAttribute("aria-busy", "false");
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

  const createSupplementaryInfo = (course) => {
    const shortSections = [
      createListSection("主な学習内容", course.topics),
      createListSection("使用するソフトウェアや教材", course.tools),
    ].filter(Boolean);
    const fullWidthSections = [
      createListSection("課題や制作物の例", course.assignments),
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
    if (link.dataset.courseReturn === "personal") link.classList.add("cv-detail-back-link--personal");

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
        "授業について、先生に伝えたいことを一言から送れます。"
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

  const renderCourse = (course, sample, reference) => {
    const lesson = reference || sample || course;
    const fragment = document.createDocumentFragment();
    fragment.append(createReturnNavigation(), createCourseHeader(course));
    const layout = element("div", "cv-detail-grid");
    const prose = element("article", "cv-detail-article");
    const details = element("aside", "cv-detail-info");
    const facts = createCourseFacts(course);
    details.append(element("h2", "", "基本情報"), facts);
    const offering = element("details", "cv-offering-section");
    offering.open = true;
    const offeringSummary = element("summary");
    offeringSummary.append(element("h2", "", "時間割での開講情報"));
    const offeringContent = element("div", "cv-offering-content");
    offering.append(offeringSummary, offeringContent);
    details.append(offering);
    if (reference || sample) {
      const note = reference
        ? "授業紹介と制作例には、関連授業の架空のサンプルを使用しています。"
        : "授業紹介は架空の参考例です。";
      prose.append(element("p", "cv-detail-sample-note", note));
    }
    if (hasText(lesson.summary)) {
      const summary = element("section", "cv-detail-summary");
      summary.append(element("h2", "", "授業概要"), element("p", "course-summary", lesson.summary));
      prose.append(summary);
    }

    const primary = createPrimaryInfo(lesson);
    if (primary) prose.append(primary);

    const presentationPlaceholder = element("div");
    prose.append(presentationPlaceholder);
    const suitableFor = createSuitableForSection(lesson.suitableFor);
    if (suitableFor) prose.append(suitableFor);

    const supplementary = createSupplementaryInfo(lesson);
    if (supplementary) prose.append(supplementary);

    const worksPlaceholder = element("div");
    prose.append(worksPlaceholder);
    const feedback = createFeedbackSection(course);
    if (feedback) prose.append(feedback);
    layout.append(details, prose);
    fragment.append(layout);
    if (prose.querySelectorAll("section").length >= 4) {
      const back = createReturnLink(true);
      back.removeAttribute("data-course-return");
      prose.append(element("div", "cv-detail-back cv-detail-back--end"));
      prose.lastElementChild.append(back);
    }

    root.setAttribute("aria-busy", "false");
    root.replaceChildren(fragment);
    document.body.classList.add("course-page-ready");
    document.title = `${course.title || "授業詳細"}${reference || sample ? "（参考例）" : ""} | ClassView`;
    const updateContents = () => site.showDetailContents(
      [...prose.querySelectorAll("h2:not(.visually-hidden), h3:not(.visually-hidden)")],
    );
    updateContents();
    void renderTimetableFacts(offeringContent, course.id, (data) => {
      presentationPlaceholder.replaceChildren(createPresentationSummary(data));
      updateContents();
    });
    const works = globalThis.ClassViewWorks;
    void works?.loadForCourse(course, reference).then((items) => {
      const usesReferenceWorks = Boolean(reference && items[0]?.courseId === reference.id);
      const section = works.createSection(items, usesReferenceWorks);
      if (section) {
        worksPlaceholder.replaceWith(section);
        updateContents();
      } else worksPlaceholder.remove();
    }).catch(() => worksPlaceholder.remove());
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
    const retry = element("button", "cv-secondary", "再試行");
    retry.type = "button";
    retry.addEventListener("click", () => {
      retry.disabled = true;
      root.setAttribute("aria-busy", "true");
      void loadCourse();
    });
    section.append(retry);
    section.append(createReturnLink());
    root.setAttribute("aria-busy", "false");
    root.replaceChildren(section);
  };

  const loadCourse = async () => {
    const courseId = searchParams.get("id");

    try {
      const [response, groups, samples] = await Promise.all([
        fetch(COURSES_DATA_URL, { cache: "no-cache" }),
        site.loadCourseGroups(),
        site.loadCourseSamples(),
      ]);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const courses = Array.isArray(data.courses) ? data.courses : [];
      const course = courses.find((item) => item.id === courseId);

      if (!course) {
        renderNotFound();
        return;
      }

      const sample = site.courseSampleFor(course, samples);
      const referenceId = samples[course.id]?.referenceCourseId;
      const canUseReference = !hasText(course.summary) || course.summary.startsWith("【架空の参考例】");
      const reference = referenceId && canUseReference
        ? courses.find((item) => item.id === referenceId)
        : null;
      renderCourse({ ...course, category: groups.get(course.id) || course.category }, sample, reference);
    } catch (error) {
      console.error("授業情報の読み込みに失敗しました。", error);
      renderLoadError();
    }
  };

  loadCourse();
})();
