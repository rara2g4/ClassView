((global) => {
  "use strict";

  const personal = global.ClassViewPersonalTimetable;
  const personalUi = global.ClassViewPersonalTimetableUi;
  const weekly = global.ClassViewPersonalTimetableWeek;
  const { dayNames, slotKey, slotLabel } = weekly;
  const mobileLayout = window.matchMedia("(max-width: 1100px)");
  const SVG_NS = "http://www.w3.org/2000/svg";

  const element = (tagName, className = "", text = "") => {
    const node = document.createElement(tagName);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  const unique = (values) => [...new Set(values)];

  const createIcon = (name) => {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.classList.add("personal-state-icon");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const add = (tag, attributes) => {
      const child = document.createElementNS(SVG_NS, tag);
      Object.entries(attributes).forEach(([key, value]) => child.setAttribute(key, value));
      svg.append(child);
    };
    if (name === "circle") {
      add("circle", { cx: "12", cy: "12", r: "9" });
    } else if (name === "check-circle") {
      add("circle", { cx: "12", cy: "12", r: "9" });
      add("path", { d: "m8 12 2.5 2.5L16 9" });
    } else if (name === "lock-keyhole") {
      add("rect", { x: "4", y: "10", width: "16", height: "11", rx: "2" });
      add("path", { d: "M8 10V7a4 4 0 0 1 8 0v3" });
      add("path", { d: "M12 14v3" });
    } else if (name === "calendar-x") {
      add("rect", { x: "3", y: "4", width: "18", height: "17", rx: "2" });
      add("path", { d: "M8 2v4M16 2v4M3 9h18" });
      add("path", { d: "m9.5 13.5 5 5m0-5-5 5" });
    } else if (name === "arrow-left-right") {
      add("path", { d: "M8 3 4 7l4 4M4 7h16" });
      add("path", { d: "m16 21 4-4-4-4M20 17H4" });
    } else if (name === "file-text") {
      add("path", { d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8ZM14 2v6h6M8 13h8m-8 4h8" });
    } else {
      add("path", { d: "M12 3 2.7 20h18.6L12 3Z" });
      add("path", { d: "M12 9v4M12 17h.01" });
    }
    return svg;
  };

  const createController = ({
    getContext,
    getSavedProfile,
    saveProfile,
    onClose,
    getCourseDetailUrl,
    draftStorage,
    draftKey = "classview.personalTimetable.wizardDraft.v1",
  } = {}) => {
    if (!personal || !personalUi || typeof getContext !== "function") {
      throw new Error("Personal timetable wizard dependencies are unavailable.");
    }
    const dialog = document.querySelector("#personal-wizard-dialog");
    const conflictDialog = document.querySelector("#personal-conflict-dialog");
    if (!dialog || !conflictDialog) throw new Error("Personal timetable wizard markup is unavailable.");

    const dom = {
      dialog,
      conflictDialog,
      form: dialog.querySelector("#personal-wizard-form"),
      steps: [...dialog.querySelectorAll("[data-personal-step]")],
      progress: [...dialog.querySelectorAll("[data-personal-progress]")],
      gradeChoices: dialog.querySelector("#personal-grade-choices"),
      homeroomChoices: dialog.querySelector("#personal-homeroom-choices"),
      periodNotice: dialog.querySelector("#personal-period-notice"),
      dayTabs: dialog.querySelector("#personal-day-tabs"),
      periodTabs: dialog.querySelector("#personal-period-tabs"),
      slotHeading: dialog.querySelector("#personal-slot-heading"),
      candidateCount: dialog.querySelector("#personal-candidate-count"),
      candidates: dialog.querySelector("#personal-wizard-candidates"),
      weekCandidates: dialog.querySelector("#personal-week-candidates"),
      gradeFilter: dialog.querySelector("#personal-grade-filter"),
      categoryFilter: dialog.querySelector("#personal-category-filter"),
      filterReset: dialog.querySelector("#personal-filter-reset"),
      undo: dialog.querySelector("#personal-undo"),
      reset: dialog.querySelector("#personal-reset"),
      previewOpen: dialog.querySelector("#personal-preview-open"),
      previewExpand: dialog.querySelector("#personal-preview-expand"),
      mobileSummary: dialog.querySelector("#personal-mobile-summary"),
      previewDialog: document.querySelector("#personal-preview-dialog"),
      expandedPreview: document.querySelector("#personal-expanded-preview"),
      selectionStatus: dialog.querySelector("#personal-selection-status"),
      weeklySummary: dialog.querySelector("#personal-weekly-summary"),
      review: dialog.querySelector("#personal-wizard-review"),
      back: dialog.querySelector("#personal-wizard-back"),
      next: dialog.querySelector("#personal-wizard-next"),
      save: dialog.querySelector("#personal-wizard-save"),
      error: dialog.querySelector("#personal-wizard-error"),
      conflictIcon: conflictDialog.querySelector("#personal-conflict-icon"),
      conflictTitle: conflictDialog.querySelector("#personal-conflict-title"),
      conflictMessage: conflictDialog.querySelector("#personal-conflict-message"),
      conflictList: conflictDialog.querySelector("#personal-conflict-list"),
      conflictReplace: conflictDialog.querySelector("#personal-conflict-replace"),
      conflictCancel: conflictDialog.querySelector("#personal-conflict-cancel"),
    };

    const detailHint = element("span", "personal-wizard-detail-hint", "授業詳細");
    detailHint.setAttribute("aria-hidden", "true");
    detailHint.prepend(createIcon("file-text"));
    dom.candidateCount.after(detailHint);

    const state = {
      step: 1,
      grade: null,
      homeroomId: "",
      weekday: 1,
      period: 1,
      context: null,
      periodContext: null,
      draftProfile: null,
      model: null,
      pendingCourseId: "",
      returnFocus: null,
      message: "",
      notice: false,
      gradeFilter: personal.ALL_FILTER,
      categoryFilter: personal.ALL_FILTER,
      undo: [],
      week: null,
      linkedCourseId: "",
      touchCourseId: "",
    };

    const defaultGradeFilter = () => state.grade === 3 ? personal.ALL_FILTER : state.grade || personal.ALL_FILTER;

    const resetSelectionView = () => {
      state.gradeFilter = defaultGradeFilter();
      state.categoryFilter = personal.ALL_FILTER;
      state.undo = [];
      state.linkedCourseId = "";
      state.touchCourseId = "";
      state.notice = false;
    };

    const currentPageKey = () => {
      const url = new URL(window.location.href);
      url.searchParams.delete("resumePersonal");
      url.searchParams.sort();
      return `${url.pathname}${url.search}${url.hash}`;
    };

    const clearDraft = () => {
      try {
        draftStorage?.removeItem?.(draftKey);
      } catch (_error) {
        // sessionStorageを利用できない環境でも、通常の設定操作は継続します。
      }
    };

    const readDraft = () => {
      try {
        const raw = draftStorage?.getItem?.(draftKey);
        if (!raw) return null;
        const value = JSON.parse(raw);
        return value && typeof value === "object" ? value : null;
      } catch (_error) {
        clearDraft();
        return null;
      }
    };

    const courseFor = (courseId) => state.context.courses.find((course) => course.id === courseId) || {};
    const homeroomFor = (homeroomId) => state.context.manifest.homerooms?.find((item) => item.id === homeroomId);
    const candidateState = (courseId) => state.model?.conflicts.candidateStates.find((item) => item.courseId === courseId);
    const enrollmentItem = (courseId) => state.model?.enrollment.items.find((item) => item.courseId === courseId);
    const slotsForCourse = (courseId) => state.model?.conflicts.slotsByCourse?.find(
      (item) => item.courseId === courseId,
    )?.slots || [];
    const occupancyLabel = (courseId) => {
      const byDay = new Map();
      slotsForCourse(courseId).forEach((slot) => byDay.set(slot.weekday, [...(byDay.get(slot.weekday) || []), slot.period]));
      return [...byDay.entries()].map(([weekday, periods]) => {
        const values = unique(periods).sort((left, right) => left - right);
        const consecutive = values.length > 1 && values.every((value, index) => index === 0 || value === values[index - 1] + 1);
        const periodText = consecutive ? `${values[0]}〜${values.at(-1)}限` : `${values.join("・")}限`;
        return `${dayNames[weekday]}曜${periodText}`;
      }).join(" / ");
    };

    const rebuildDraft = (manualSelectedCourseIds) => {
      const identity = {
        academicYear: state.context.manifest.academicYear,
        term: state.periodContext.currentPeriod.term,
        grade: state.grade,
        homeroomId: state.homeroomId,
      };
      const created = personal.createProfile({
        ...identity,
        manualSelectedCourseIds,
        dataVersion: state.context.dataVersion,
      });
      if (!created.ok) return false;
      state.draftProfile = created.profile;
      state.model = personalUi.buildModel({
        manifest: state.context.manifest,
        dateKey: state.context.dateKey,
        courses: state.context.courses,
        entries: state.context.entries,
        profileLoad: { status: "ready", profile: created.profile },
        dataVersion: state.context.dataVersion,
        compareDates: state.context.presentation,
        categoryOptions: state.context.categoryOptions,
      });
      return state.model.active;
    };

    const syncDraftIdentity = () => {
      if (!state.periodContext?.valid || !state.grade || !state.homeroomId) {
        state.draftProfile = null;
        state.model = null;
        return false;
      }
      const identity = {
        academicYear: state.context.manifest.academicYear,
        term: state.periodContext.currentPeriod.term,
        grade: state.grade,
        homeroomId: state.homeroomId,
      };
      const draft = personalUi.createDraftProfile({
        currentProfile: getSavedProfile?.() || null,
        identity,
        dataVersion: state.context.dataVersion,
      });
      if (!draft.ok) return false;
      return rebuildDraft(draft.profile.manualSelectedCourseIds);
    };

    const persistDraft = () => {
      if (!draftStorage || !state.periodContext?.valid) return false;
      const { courseId: returnCourseId = "", slot = activeSlot() } = state.detailReturn || {};
      const draft = {
        schemaVersion: 2,
        pageKey: state.pageKey,
        step: state.step,
        grade: state.grade,
        homeroomId: state.homeroomId,
        weekday: slot.weekday,
        period: slot.period,
        gradeFilter: state.gradeFilter,
        categoryFilter: state.categoryFilter,
        undo: state.undo,
        manualSelectedCourseIds: state.draftProfile?.manualSelectedCourseIds || [],
        academicYear: state.context.manifest.academicYear,
        term: state.periodContext.currentPeriod.term,
        dataVersion: state.context.dataVersion,
        returnCourseId,
        dialogScrollTop: dom.dialog.scrollTop,
        windowScrollY: window.scrollY,
      };
      try {
        draftStorage.setItem(draftKey, JSON.stringify(draft));
        return true;
      } catch (_error) {
        return false;
      }
    };

    const restoreDraft = (draft) => {
      const validIdentity = [1, 2].includes(draft.schemaVersion) &&
        draft.dataVersion?.timetable === state.context.dataVersion.timetable &&
        (draft.grade === null || [1, 2, 3].includes(draft.grade)) &&
        (draft.homeroomId === "" || state.context.manifest.homerooms?.some(
          (item) => item.id === draft.homeroomId && item.grade === draft.grade,
        )) &&
        Array.isArray(draft.manualSelectedCourseIds) &&
        draft.manualSelectedCourseIds.every((courseId) => typeof courseId === "string");
      if (!validIdentity) return null;
      state.step = Math.min(4, Math.max(1, Number(draft.step) || 1));
      state.grade = draft.grade;
      state.homeroomId = draft.homeroomId;
      state.weekday = Number.isInteger(draft.weekday) && draft.weekday >= 1 && draft.weekday <= 7
        ? draft.weekday
        : 1;
      state.period = Number.isInteger(draft.period) ? draft.period : 1;
      resetSelectionView();
      state.gradeFilter = [1, 2, 3, personal.ALL_FILTER].includes(draft.gradeFilter)
        ? draft.gradeFilter : defaultGradeFilter();
      state.categoryFilter = state.context.categoryOptions.includes(draft.categoryFilter)
        ? draft.categoryFilter : personal.ALL_FILTER;
      if (Array.isArray(draft.undo)) {
        state.undo = draft.undo.filter((ids) => Array.isArray(ids) && ids.every((id) => typeof id === "string"));
      }
      state.message = "履修選択の下書きを復元しました。";
      if (state.grade && state.homeroomId) {
        if (!rebuildDraft(unique(draft.manualSelectedCourseIds))) return null;
      } else {
        state.draftProfile = null;
        state.model = null;
        state.step = state.grade ? Math.min(state.step, 2) : 1;
      }
      return {
        dialogScrollTop: Math.max(0, Number(draft.dialogScrollTop) || 0),
        windowScrollY: Math.max(0, Number(draft.windowScrollY) || 0),
        returnCourseId: typeof draft.returnCourseId === "string" ? draft.returnCourseId : "",
      };
    };

    const renderChoice = (target, name, value, label, checked, onChange) => {
      const wrapper = element("div", "personal-choice-card");
      const input = element("input");
      input.type = "radio";
      input.name = name;
      input.value = String(value);
      input.id = `personal-${name}-${value}`;
      input.checked = checked;
      const text = element("label", "", label);
      text.htmlFor = input.id;
      input.addEventListener("change", onChange);
      wrapper.append(input, text);
      target.append(wrapper);
    };

    const renderIdentity = () => {
      dom.gradeChoices.replaceChildren();
      [1, 2, 3].forEach((grade) => renderChoice(
        dom.gradeChoices,
        "grade",
        grade,
        `${grade}年`,
        state.grade === grade,
        () => {
          state.grade = grade;
          resetSelectionView();
          state.homeroomId = "";
          state.draftProfile = null;
          state.model = null;
          state.message = "";
          if (state.context.presentation) {
            state.homeroomId = state.context.manifest.homerooms.find((item) => item.grade === grade).id;
            syncDraftIdentity();
          }
          render();
        },
      ));
      dom.homeroomChoices.replaceChildren();
      const homerooms = (state.context.manifest.homerooms || []).filter((item) => item.grade === state.grade);
      homerooms.forEach((item) => renderChoice(
        dom.homeroomChoices,
        "homeroom",
        item.id,
        item.label,
        state.homeroomId === item.id,
        () => {
          state.homeroomId = item.id;
          resetSelectionView();
          state.message = "";
          syncDraftIdentity();
          render();
        },
      ));
      if (state.grade && !homerooms.length) {
        dom.homeroomChoices.append(element("p", "personal-wizard-empty", "この学年の所属組は登録されていません。"));
      }
      dom.periodNotice.hidden = state.periodContext.valid;
      if (!state.periodContext.valid) {
        dom.periodNotice.textContent = "正式な学期期間が未設定のため、個人時間割の設定は現在利用できません。学校全体の時間割は引き続き確認できます。";
      }
    };

    const handleTabKey = (event, values, current, select) => {
      const offsets = { ArrowLeft: -1, ArrowRight: 1 };
      if (!(event.key in offsets) && !["Home", "End"].includes(event.key)) return;
      event.preventDefault();
      let index = values.indexOf(current);
      if (event.key === "Home") index = 0;
      else if (event.key === "End") index = values.length - 1;
      else index = (index + offsets[event.key] + values.length) % values.length;
      select(values[index], true);
    };

    const renderTab = (root, { id, label, selected, hasSelection, onSelect, onKeyDown }) => {
      const button = element("button", `personal-wizard-tab${hasSelection ? " has-selection" : ""}`, label);
      button.type = "button";
      button.id = id;
      button.role = "tab";
      button.tabIndex = selected ? 0 : -1;
      button.setAttribute("aria-selected", String(selected));
      button.setAttribute("aria-controls", "personal-mobile-slot");
      button.addEventListener("click", () => onSelect(false));
      button.addEventListener("keydown", onKeyDown);
      root.append(button);
    };

    const activeSlot = () => ({ weekday: state.weekday, period: state.period });
    const selectionRoot = () => mobileLayout.matches ? dom.candidates : dom.weekCandidates;
    const findCardControl = (courseId, slot, selector) => selectionRoot().querySelector(
      `[data-slot-key="${slotKey(slot)}"] [data-course-id="${CSS.escape(courseId)}"] ${selector}`,
    );
    const paintHighlight = () => {
      const courseId = state.linkedCourseId || state.touchCourseId;
      const slots = slotsForCourse(courseId);
      dialog.querySelectorAll("[data-course-id], [data-weekday], [data-period], td[data-slot-key]").forEach((node) => {
        const linked = Boolean(courseId) && (
          node.dataset.courseId === courseId ||
          slots.some((slot) => node.dataset.slotKey === slotKey(slot) ||
            Number(node.dataset.weekday) === slot.weekday ||
            (slot.weekday === state.weekday && Number(node.dataset.period) === slot.period))
        );
        node.classList.toggle("is-linked", linked);
      });
      dom.expandedPreview.querySelectorAll("[data-course-id]").forEach((node) => {
        node.classList.toggle("is-linked", Boolean(courseId) && node.dataset.courseId === courseId);
      });
    };

    const selectDay = (weekday) => {
      state.weekday = weekday;
      renderMobileCandidates();
      dom.dayTabs.querySelector(`#personal-day-${weekday}`)?.focus({ preventScroll: true });
      persistDraft();
    };
    const selectPeriod = (period) => {
      state.period = period;
      renderMobileCandidates();
      dom.periodTabs.querySelector(`#personal-period-${period}`)?.focus({ preventScroll: true });
      persistDraft();
    };
    const renderTabs = () => {
      const { days, periodNumbers, booked } = state.week;
      dom.dayTabs.replaceChildren();
      days.forEach((weekday) => {
        renderTab(dom.dayTabs, {
          id: `personal-day-${weekday}`,
          label: `${dayNames[weekday]}曜`,
          selected: state.weekday === weekday,
          hasSelection: periodNumbers.some((period) => booked.has(slotKey({ weekday, period }))),
          onSelect: () => selectDay(weekday),
          onKeyDown: (event) => handleTabKey(event, days, state.weekday, selectDay),
        });
        dom.dayTabs.lastElementChild.dataset.weekday = weekday;
      });
      dom.periodTabs.replaceChildren();
      if (!days.length) return;
      periodNumbers.forEach((period) => {
        renderTab(dom.periodTabs, {
          id: `personal-period-${period}`,
          label: `${period}限`,
          selected: state.period === period,
          hasSelection: booked.has(slotKey({ weekday: state.weekday, period })),
          onSelect: () => selectPeriod(period),
          onKeyDown: (event) => handleTabKey(event, periodNumbers, state.period, selectPeriod),
        });
        dom.periodTabs.lastElementChild.dataset.period = period;
      });
    };

    const jumpToSlot = (slot) => {
      if (dom.previewDialog.open) dom.previewDialog.close();
      state.weekday = slot.weekday;
      state.period = slot.period;
      renderMobileCandidates();
      const target = mobileLayout.matches ? dom.slotHeading : dom.weekCandidates.querySelector(
        `[data-slot-key="${slotKey(slot)}"]`,
      );
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
    };

    const changeSelection = (courseIds, message) => {
      const previous = state.draftProfile.manualSelectedCourseIds;
      if (!rebuildDraft(courseIds)) return false;
      state.undo.push(previous);
      state.message = message;
      state.notice = false;
      return true;
    };

    const conflictDescription = (conflict) => `${conflict.title || courseFor(conflict.courseId).title || conflict.courseId}（${(conflict.slots || []).map(slotLabel).join("・")}）`;

    const openConflict = (courseId, slot, trigger) => {
      const conflicts = candidateState(courseId).conflicts;
      const required = conflicts.some((item) => item.required);
      const replacement = personalUi.replaceManualSelection(state.model, courseId);
      const changes = [];
      const addChange = (label, values) => {
        if (!values.length) return;
        const section = element("section");
        const list = element("ul");
        values.forEach((value) => list.append(element("li", "", value)));
        section.append(element("h3", "", label), list);
        changes.push(section);
      };
      state.pendingCourseId = courseId;
      state.returnFocus = { courseId, slot, trigger };
      dom.conflictIcon.replaceChildren(createIcon(required ? "lock-keyhole" : "arrow-left-right"));
      dom.conflictTitle.textContent = replacement.changed ? "授業を入れ替えますか？" : "この授業は選択できません";
      dom.conflictMessage.textContent = required ? "必修授業は解除できません。" : replacement.changed ? "" : "現在の選択状態では安全に入れ替えられません。";
      if (replacement.changed) {
        addChange("解除される授業", replacement.removedCourseIds.map((id) => `${courseFor(id).title || id}（${occupancyLabel(id)}）`));
        addChange("追加される授業", [`${courseFor(courseId).title || courseId}（${occupancyLabel(courseId)}）`]);
        const slots = [courseId, ...replacement.removedCourseIds].flatMap(slotsForCourse);
        const affected = new Map(slots.map((value) => [slotKey(value), value]));
        const remainingIds = new Set([...replacement.courseIds, ...state.model.enrollment.requiredCourseIds]);
        const remainingSlots = new Set([...remainingIds].flatMap(slotsForCourse).map(slotKey));
        const ordered = [...affected.values()].sort((a, b) => a.weekday - b.weekday || a.period - b.period);
        addChange("変更される時限", [ordered.map(slotLabel).join("・")]);
        const freed = ordered.filter((value) => !remainingSlots.has(slotKey(value)));
        addChange("空く時限", [freed.length ? freed.map(slotLabel).join("・") : "なし"]);
      } else {
        addChange("時間が重複する授業", conflicts.map(conflictDescription));
      }
      dom.conflictList.replaceChildren(...changes);
      dom.conflictReplace.hidden = !replacement.changed;
      conflictDialog.showModal();
      dom.conflictCancel.focus();
    };

    const updateCourse = (courseId, slot, trigger) => {
      if (mobileLayout.matches) {
        state.touchCourseId = courseId;
        paintHighlight();
      }
      const update = personalUi.updateManualSelection(state.model, courseId);
      if (update.reason === "conflict") {
        openConflict(courseId, slot, trigger);
      } else if (update.changed && changeSelection(update.courseIds,
        update.reason === "selected" ? "授業を選択しました。" : "授業の選択を解除しました。")) {
        render();
        const focus = findCardControl(courseId, slot, ".personal-wizard-card__select") ||
          (mobileLayout.matches ? dom.slotHeading : dom.weekCandidates.querySelector(`[data-slot-key="${slotKey(slot)}"]`));
        focus?.focus({ preventScroll: true });
      }
    };

    const courseCard = (courseId, entry, slot) => {
      const course = courseFor(courseId);
      const candidate = candidateState(courseId);
      const item = enrollmentItem(courseId);
      const required = Boolean(item?.required);
      const selected = Boolean(candidate?.selected);
      const ineligible = !candidate?.eligible;
      const blocked = !selected && !ineligible && Boolean(candidate.conflicts.length);
      const stateName = required ? "required" : selected ? "selected" : ineligible ? "ineligible" : blocked ? "blocked" : "available";
      const iconName = required ? "lock-keyhole" : selected ? "check-circle" : blocked ? "calendar-x" : "circle";
      const stateLabel = required ? "必修" : selected ? "選択済み" : ineligible ? "対象外" : blocked ? "時間競合" : "未選択";
      const title = course.title || entry.subjectName || courseId;
      const card = element("article", `personal-wizard-card is-${stateName}`);
      card.dataset.courseId = courseId;
      card.dataset.tone = global.ClassViewLayout?.courseTone(course.category || "") || "blue";
      const selectButton = element("button", "personal-wizard-card__select");
      selectButton.type = "button";
      selectButton.setAttribute("aria-pressed", String(selected));
      if (required || ineligible) selectButton.setAttribute("aria-disabled", "true");
      if (blocked) selectButton.setAttribute("aria-haspopup", "dialog");
      const titleRow = element("span", "personal-wizard-card__title-row");
      const detailLink = element("a", "personal-wizard-card__detail-link");
      detailLink.href = typeof getCourseDetailUrl === "function"
        ? getCourseDetailUrl(courseId, entry)
        : `course.html?id=${encodeURIComponent(courseId)}`;
      detailLink.title = "授業詳細";
      detailLink.setAttribute("aria-label", `${title}の授業詳細を見る`);
      detailLink.append(createIcon("file-text"));
      detailLink.addEventListener("click", (event) => {
        state.detailReturn = { courseId, slot };
        if (persistDraft()) return;
        state.detailReturn = null;
        event.preventDefault();
        state.message = "授業詳細を開くための選択内容を一時保存できませんでした。この画面で設定を続けてください。";
        state.notice = true;
        renderStatus();
      });
      const mark = element("span", "personal-wizard-card__state");
      mark.append(createIcon(iconName));
      titleRow.append(mark, element("span", "personal-wizard-card__title", title));
      const details = [];
      const grades = entry.grades?.filter(Number.isInteger) || [];
      if (grades.length) details.push(`${grades.join("・")}年`);
      if (course.category) details.push(course.category);
      if (entry.notes?.length) details.push(...entry.notes);
      const occupied = slotsForCourse(courseId);
      if (occupied.length > 1) details.push(`${occupied.length}コマ`);
      const metadata = element("span", "personal-wizard-card__details");
      if (required || blocked || ineligible) {
        metadata.append(element("span", "personal-wizard-card__state-label", stateLabel), " · ");
      }
      metadata.append(details.join(" · "));
      selectButton.append(titleRow, metadata);
      const occupancy = occupancyLabel(courseId);
      const conflictLabel = blocked ? candidate.conflicts.map(conflictDescription).join("、") : "";
      selectButton.setAttribute("aria-label", [title, stateLabel, occupancy, conflictLabel].filter(Boolean).join("。"));
      selectButton.addEventListener("click", () => {
        if (!required && !ineligible) updateCourse(courseId, slot, selectButton);
        else if (mobileLayout.matches) {
          state.touchCourseId = courseId;
          paintHighlight();
        }
      });
      card.append(selectButton, detailLink);
      return card;
    };

    const cardsFor = (slot) => {
      const records = state.week.candidates(slot);
      return records.length ? records.map(([id, entry]) => courseCard(id, entry, slot))
        : [element("p", "personal-week-empty", "該当する授業なし")];
    };

    const renderMobileCandidates = () => {
      renderTabs();
      const slot = activeSlot();
      const time = state.week.periods[slot.period];
      dom.slotHeading.textContent = state.week.days.length ? slotLabel(slot) : "";
      if (time && state.week.days.length) dom.slotHeading.append(element("span", "personal-week-time", `${time.start}–${time.end}`));
      dom.candidates.replaceChildren();
      const list = element("div", "personal-slot-cards");
      list.dataset.slotKey = slotKey(slot);
      list.append(...cardsFor(slot));
      dom.candidates.append(list);
      paintHighlight();
    };

    const renderStatus = () => {
      const requiredErrors = state.model.conflicts.requiredConflicts.length;
      const enrollmentErrors = state.model.conflicts.enrollmentConflicts.length;
      dom.selectionStatus.textContent = requiredErrors
        ? `必修授業同士の時間重複が${requiredErrors}件あります。学校側で時間割データの確認が必要です。`
        : enrollmentErrors
          ? `選択中の授業に時間重複が${enrollmentErrors}件あります。選択内容を確認してください。`
          : state.message;
      dom.selectionStatus.classList.toggle("visually-hidden", !enrollmentErrors && !state.notice);
      dom.selectionStatus.classList.toggle("is-error", Boolean(enrollmentErrors));
    };

    const organizeWeek = () => weekly.organize(state.model, state.context.periods.periods, {
      grade: state.gradeFilter,
      category: state.categoryFilter,
    });

    const renderSelection = () => {
      state.week = organizeWeek();
      const { days, periodNumbers, visibleCount, selectedCount, booked } = state.week;
      if (!days.includes(state.weekday)) state.weekday = days[0] || 1;
      if (!periodNumbers.includes(state.period)) state.period = periodNumbers[0] || 1;
      dom.gradeFilter.value = String(state.gradeFilter);
      dom.categoryFilter.value = state.categoryFilter;
      dom.filterReset.disabled = state.gradeFilter === personal.ALL_FILTER && state.categoryFilter === personal.ALL_FILTER;
      dom.undo.disabled = !state.undo.length;
      dom.reset.disabled = !state.draftProfile.manualSelectedCourseIds.length;
      dom.candidateCount.textContent = `${visibleCount}科目を表示`;
      detailHint.hidden = !visibleCount;
      dom.mobileSummary.textContent = `${selectedCount}科目・${booked.size}コマ`;
      dom.weekCandidates.replaceChildren(days.length
        ? weekly.table(state.week, "personal-week-table personal-candidate-table", "履修候補の週間時間割", (cell, slot) => {
          cell.dataset.slotKey = slotKey(slot);
          cell.tabIndex = -1;
          cell.setAttribute("aria-label", slotLabel(slot));
          const list = element("div", "personal-slot-cards");
          list.append(...cardsFor(slot));
          cell.append(list);
        }, true)
        : element("p", "personal-week-empty", "この学期の開講データはありません。"));
      dom.weeklySummary.replaceChildren(...weekly.preview(state.week, courseFor, jumpToSlot));
      dom.expandedPreview.replaceChildren(...weekly.preview(state.week, courseFor, jumpToSlot));
      renderMobileCandidates();
      renderStatus();
    };

    const reviewCards = (items) => {
      const cards = element("div", "personal-slot-cards");
      for (const { courseId, required } of items) {
        const course = courseFor(courseId);
        const card = element("div", "personal-review-course");
        card.dataset.courseId = courseId;
        card.dataset.tone = global.ClassViewLayout?.courseTone(course.category || "") || "blue";
        card.append(element("span", "personal-wizard-card__title", course.title || courseId));
        if (required) card.append(element("span", "personal-review-course__required", "必修"));
        cards.append(card);
      }
      return cards;
    };

    const reviewDays = (week) => {
      const days = element("div", "personal-review-days");
      for (const weekday of week.days) {
        const slots = element("ol", "personal-review-slots");
        for (const period of week.periodNumbers) {
          const courses = week.booked.get(slotKey({ weekday, period }));
          if (!courses?.length) continue;
          const row = element("li", "personal-review-slot");
          const periodLabel = element("span", "personal-review-slot__period", `${period}限`);
          const time = week.periods[period];
          if (time) periodLabel.append(element("span", "personal-week-time", `${time.start}–${time.end}`));
          row.append(periodLabel, reviewCards(courses));
          slots.append(row);
        }
        if (!slots.childElementCount) continue;
        const day = element("section", "personal-review-day");
        day.append(element("h4", "", `${dayNames[weekday]}曜日`), slots);
        days.append(day);
      }
      return days;
    };

    const renderReview = () => {
      dom.review.replaceChildren();
      if (!state.draftProfile || !state.model) return;
      const week = organizeWeek();
      const summary = element("div", "personal-review-summary");
      const profile = element("div", "personal-review-profile");
      profile.append(
        element("span", "", `${state.draftProfile.grade}年`),
        element("span", "", homeroomFor(state.draftProfile.homeroomId)?.label || state.draftProfile.homeroomId),
        element("span", "", state.draftProfile.term === "first" ? "前期" : "後期"),
      );
      summary.append(profile, element("p", "personal-preview-count", `${week.selectedCount}科目・${week.booked.size}コマ`));
      dom.review.append(summary);
      if (!week.selectedCount) {
        dom.review.append(element("p", "personal-wizard-empty", "選択した授業はありません。"));
        return;
      }

      if (week.booked.size) {
        const table = weekly.table(week, "personal-week-table personal-review-week", "選択した授業の週間時間割", (cell, slot) => {
          const courses = week.booked.get(slotKey(slot));
          if (courses?.length) cell.append(reviewCards(courses));
        }, true);
        dom.review.append(table, reviewDays(week));
      }

      const scheduled = new Set([...week.booked.values()].flat().map(({ courseId }) => courseId));
      const unplaced = state.model.enrollment.items.filter(({ courseId }) => !scheduled.has(courseId));
      if (unplaced.length) {
        const section = element("section", "personal-review-unplaced");
        section.append(element("h4", "", "曜日・時限を確認できない授業"), reviewCards(unplaced));
        dom.review.append(section);
      }
    };

    const canContinue = () => {
      if (state.step === 1) return Boolean(state.grade && (!state.context.presentation || state.model?.active));
      if (state.step === 2) return Boolean(state.homeroomId && state.periodContext.valid && state.model?.active);
      if (state.step === 3) return Boolean(state.model?.active && !state.model.conflicts.enrollmentConflicts.length);
      return false;
    };

    const render = () => {
      dialog.querySelector("#presentation-grade-note").hidden = !state.context.presentation;
      renderIdentity();
      dom.steps.forEach((section) => { section.hidden = Number(section.dataset.personalStep) !== state.step; });
      dom.progress.forEach((item) => {
        const step = Number(item.dataset.personalProgress);
        item.hidden = state.context.presentation && step === 2;
        item.classList.toggle("is-current", step === state.step);
        item.classList.toggle("is-complete", step < state.step);
        item.setAttribute("aria-current", step === state.step ? "step" : "false");
      });
      if (state.step === 3 && state.model?.active) {
        renderSelection();
      }
      if (state.step === 4) renderReview();
      dom.previewOpen.hidden = state.step !== 3;
      dom.back.hidden = state.step === 1;
      dom.next.hidden = state.step === 4;
      dom.save.hidden = state.step !== 4;
      dom.next.disabled = !canContinue();
      dom.save.disabled = !state.model?.active || Boolean(state.model?.conflicts.enrollmentConflicts.length);
      dom.error.hidden = true;
      if (dialog.open) persistDraft();
    };

    const open = ({ restorePending = false, explicit = false } = {}) => {
      state.context = getContext();
      state.context.categoryOptions ??= personal.OFFICIAL_CATEGORIES;
      state.periodContext = personal.periodContextForDate(state.context.dateKey, state.context.manifest);
      const draft = readDraft();
      const samePeriod = draft && draft.academicYear === state.context.manifest.academicYear &&
        draft.term === state.periodContext.currentPeriod?.term;
      if (restorePending && (!samePeriod || (!explicit && draft.pageKey !== currentPageKey()))) return false;
      const restoredScroll = samePeriod ? restoreDraft(draft) : null;
      if (restorePending && !restoredScroll) return false;
      dom.categoryFilter.options.length = 1;
      for (const category of state.context.categoryOptions) {
        const option = element("option", "", category);
        option.value = category;
        dom.categoryFilter.append(option);
      }
      const saved = getSavedProfile?.() || null;
      dialog.returnValue = "";
      state.detailReturn = null;
      state.pageKey = currentPageKey();
      if (!restoredScroll) {
        clearDraft();
        state.step = 1;
        state.grade = saved?.grade || null;
        state.homeroomId = saved?.homeroomId || "";
        resetSelectionView();
        state.weekday = 1;
        state.period = Number(Object.keys(state.context.periods.periods)[0] || 1);
        state.message = "";
      }
      state.pendingCourseId = "";
      if (!restoredScroll && state.periodContext.valid && state.grade && state.homeroomId) syncDraftIdentity();
      else if (!restoredScroll) {
        state.draftProfile = null;
        state.model = null;
      }
      render();
      dialog.showModal();
      if (restoredScroll) {
        requestAnimationFrame(() => {
          dialog.scrollTop = restoredScroll.dialogScrollTop;
          window.scrollTo(0, restoredScroll.windowScrollY);
          const target = restoredScroll.returnCourseId
            ? findCardControl(restoredScroll.returnCourseId, activeSlot(), ".personal-wizard-card__detail-link")
            : dialog.querySelector(`[data-personal-step="${state.step}"] h3`);
          target?.focus({ preventScroll: true });
          persistDraft();
        });
      } else {
        (dom.gradeChoices.querySelector("input:checked") || dom.gradeChoices.querySelector("input"))?.focus();
        persistDraft();
      }
      return true;
    };

    dom.back.addEventListener("click", () => {
      state.step = state.context.presentation && state.step === 3 ? 1 : Math.max(1, state.step - 1);
      state.message = "";
      render();
    });
    dom.next.addEventListener("click", () => {
      if (!canContinue()) return;
      state.step = state.context.presentation && state.step === 1 ? 3 : Math.min(4, state.step + 1);
      state.message = "";
      state.notice = false;
      render();
      dialog.scrollTop = 0;
      dialog.querySelector(`[data-personal-step="${state.step}"] h3`)?.focus();
    });
    dom.save.addEventListener("click", async () => {
      if (!state.draftProfile || dom.save.disabled) return;
      dom.save.disabled = true;
      const result = await saveProfile(state.draftProfile);
      if (!result?.saved) {
        dom.error.textContent = result?.message || "このブラウザへ設定を保存できませんでした。学校全体表示は引き続き利用できます。";
        dom.error.hidden = false;
        dom.save.disabled = false;
        return;
      }
      clearDraft();
      dialog.close("saved");
    });
    dialog.querySelectorAll("[data-personal-close]").forEach((button) => {
      button.textContent = "破棄";
      button.setAttribute("aria-label", "下書きを破棄して閉じる");
      button.addEventListener("click", () => {
        clearDraft();
        dialog.close("discarded");
      });
    });
    dialog.addEventListener("close", () => {
      if (["saved", "discarded"].includes(dialog.returnValue)) clearDraft();
      onClose?.(dialog.returnValue);
    });
    dialog.addEventListener("cancel", () => {
      persistDraft();
      dialog.returnValue = "paused";
    });
    window.addEventListener("pagehide", () => {
      if (dialog.open) persistDraft();
    });

    const updateFilters = (grade, category) => {
      state.gradeFilter = grade;
      state.categoryFilter = category;
      state.linkedCourseId = "";
      state.touchCourseId = "";
      renderSelection();
      persistDraft();
    };
    const applyFilters = () => updateFilters(
      dom.gradeFilter.value === personal.ALL_FILTER ? personal.ALL_FILTER : Number(dom.gradeFilter.value),
      dom.categoryFilter.value,
    );
    dom.gradeFilter.addEventListener("change", applyFilters);
    dom.categoryFilter.addEventListener("change", applyFilters);
    dom.filterReset.addEventListener("click", () => {
      updateFilters(personal.ALL_FILTER, personal.ALL_FILTER);
      dom.gradeFilter.focus();
    });
    dom.undo.addEventListener("click", () => {
      if (!state.undo.length || !rebuildDraft(state.undo.at(-1))) return;
      state.undo.pop();
      state.message = "直前の変更を元に戻しました。";
      state.notice = false;
      render();
      if (dom.undo.disabled) dom.gradeFilter.focus({ preventScroll: true });
    });
    dom.reset.addEventListener("click", () => {
      if (changeSelection([], "選択をリセットしました。必修授業は維持されます。")) {
        render();
        dom.undo.focus({ preventScroll: true });
      }
    });
    [dom.previewOpen, dom.previewExpand].forEach((button) => {
      button.addEventListener("click", () => dom.previewDialog.showModal());
    });

    const updateHighlight = (target) => {
      const next = target?.closest?.("[data-course-id]")?.dataset.courseId || "";
      if (next === state.linkedCourseId) return;
      state.linkedCourseId = next;
      paintHighlight();
    };
    for (const root of [dialog, dom.previewDialog]) {
      root.addEventListener("pointerover", (event) => {
        if (event.pointerType !== "touch") updateHighlight(event.target);
      });
      root.addEventListener("pointerout", (event) => {
        if (event.pointerType !== "touch") updateHighlight(event.relatedTarget || document.activeElement);
      });
      root.addEventListener("focusin", (event) => updateHighlight(event.target));
      root.addEventListener("focusout", (event) => updateHighlight(event.relatedTarget));
    }

    dom.conflictReplace.addEventListener("click", () => {
      const courseId = state.pendingCourseId;
      const replacement = personalUi.replaceManualSelection(state.model, courseId);
      if (replacement.changed && changeSelection(replacement.courseIds,
        `${replacement.removedCourseIds.map((id) => courseFor(id).title || id).join("・")}と入れ替えました。`)) {
        conflictDialog.close("replace");
        render();
      } else {
        dom.conflictMessage.textContent = "現在の選択状態では安全に入れ替えられません。選択内容を確認してください。";
        dom.conflictReplace.hidden = true;
      }
    });
    dom.conflictCancel.addEventListener("click", () => conflictDialog.close("cancel"));
    conflictDialog.addEventListener("close", () => {
      const focus = state.returnFocus;
      state.pendingCourseId = "";
      state.returnFocus = null;
      if (focus) {
        const target = focus.trigger.isConnected ? focus.trigger
          : findCardControl(focus.courseId, focus.slot, ".personal-wizard-card__select");
        target?.focus({ preventScroll: true });
      }
    });

    return Object.freeze({
      open,
      resumePending: (explicit = false) => open({ restorePending: true, explicit }),
      pause: () => {
        if (!dialog.open) return;
        if (conflictDialog.open) conflictDialog.close();
        if (dom.previewDialog.open) dom.previewDialog.close();
        persistDraft();
        dialog.close("paused");
      },
    });
  };

  global.ClassViewPersonalTimetableWizard = Object.freeze({ createController });
})(globalThis);
