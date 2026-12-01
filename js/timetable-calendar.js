((global) => {
  "use strict";

  const attach = ({ selectedDate, selectDate, datesWithEntries, viewMode }) => {
    const { addDays, daysInMonth, formatDateKey, fromDate, parseCalendarDate, startOfWeek, toLocalDate } = global.ClassViewTimetable;
    const trigger = document.querySelector("#calendar-button");
    const dialog = document.querySelector("#timetable-calendar");
    const heading = dialog.querySelector("#calendar-month");
    const grid = dialog.querySelector(".calendar-days");
    const previous = dialog.querySelector("[data-month-prev]");
    const next = dialog.querySelector("[data-month-next]");
    const todayButton = dialog.querySelector("[data-calendar-today]");
    const dock = matchMedia("(min-width: 761px)");
    const close = dialog.querySelector("[data-calendar-close]");
    let cursor;

    const moveMonth = (offset) => {
      const date = toLocalDate({ ...cursor, day: 1 });
      date.setMonth(date.getMonth() + offset);
      const parts = fromDate(date);
      parts.day = Math.min(cursor.day, daysInMonth(parts.year, parts.month));
      return parts;
    };
    const valid = (parts) => Boolean(parseCalendarDate(formatDateKey(parts)));
    const focusDay = () => grid.querySelector('[tabindex="0"]').focus();
    const render = () => {
      heading.textContent = `${cursor.year}年${cursor.month}月`;
      previous.disabled = !valid(moveMonth(-1));
      next.disabled = !valid(moveMonth(1));
      const start = (toLocalDate({ ...cursor, day: 1 }).getDay() + 6) % 7;
      const selected = formatDateKey(selectedDate());
      const weekStart = startOfWeek(selectedDate());
      const first = formatDateKey(weekStart);
      const available = datesWithEntries();
      const weekEnd = [6, 5].find((offset) => available.has(formatDateKey(addDays(weekStart, offset)))) ?? 4;
      const last = formatDateKey(addDays(weekStart, weekEnd));
      const today = formatDateKey(fromDate(new Date()));
      const isWeek = viewMode() === "week";
      todayButton.textContent = isWeek ? "今週へ" : "今日へ";
      const days = document.createDocumentFragment();
      for (let day = 1; day <= daysInMonth(cursor.year, cursor.month); day++) {
        const key = formatDateKey({ ...cursor, day });
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.date = key;
        button.textContent = String(day);
        button.tabIndex = day === cursor.day ? 0 : -1;
        if (day === 1) button.style.gridColumnStart = start + 1;
        const hasEntries = available.has(key);
        const inWeek = isWeek && key >= first && key <= last;
        button.classList.toggle("has-entries", hasEntries);
        button.classList.toggle("is-displayed-week", inWeek);
        button.setAttribute("aria-label", heading.textContent + day + "日" + (inWeek ? "、表示中の週" : "") + (hasEntries ? "、時間割あり" : ""));
        button.setAttribute("aria-pressed", String(key === selected));
        if (key === today) button.setAttribute("aria-current", "date");
        days.append(button);
      }
      grid.replaceChildren(days);
    };
    const changeCursor = (parts, focus) => {
      if (!valid(parts)) return;
      cursor = parts;
      render();
      if (focus) focusDay();
    };
    const closeCalendar = (refocus = false) => {
      dialog.removeAttribute("open");
      trigger.setAttribute("aria-expanded", "false");
      if (refocus) trigger.focus();
    };
    const choose = (parts) => {
      const keepFocus = dock.matches && dialog.contains(document.activeElement);
      if (!dock.matches) closeCalendar(true);
      selectDate(parts, { expandMobileDay: true });
      if (keepFocus) focusDay();
    };
    const sync = () => {
      if (dialog.open) changeCursor(selectedDate(), false);
    };
    const syncDock = () => {
      if (dialog.open) closeCalendar();
      if (dock.matches) {
        dialog.setAttribute("open", "");
        sync();
      }
    };
    trigger.addEventListener("click", () => {
      if (dialog.open) {
        closeCalendar(true);
        return;
      }
      cursor = selectedDate();
      render();
      dialog.setAttribute("open", "");
      trigger.setAttribute("aria-expanded", "true");
      focusDay();
    });
    previous.addEventListener("click", () => changeCursor(moveMonth(-1), true));
    next.addEventListener("click", () => changeCursor(moveMonth(1), true));
    grid.addEventListener("click", (event) => {
      const date = parseCalendarDate(event.target.dataset.date);
      if (date) choose(date);
    });
    grid.addEventListener("keydown", (event) => {
      const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      let target;
      if (Object.hasOwn(offsets, event.key)) target = addDays(cursor, offsets[event.key]);
      else if (["PageUp", "PageDown"].includes(event.key)) target = moveMonth(event.key === "PageUp" ? -1 : 1);
      else if (event.key === "Home") target = { ...cursor, day: 1 };
      else if (event.key === "End") target = { ...cursor, day: daysInMonth(cursor.year, cursor.month) };
      else return;
      event.preventDefault();
      changeCursor(target, true);
    });
    todayButton.addEventListener("click", () => choose(fromDate(new Date())));
    close.addEventListener("click", () => closeCalendar(true));
    dialog.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || dock.matches) return;
      event.preventDefault();
      closeCalendar(true);
    });
    window.addEventListener("popstate", () => {
      if (dialog.open && !dock.matches) closeCalendar();
    });
    trigger.disabled = false;
    dock.addEventListener("change", syncDock);
    syncDock();
    return { sync };
  };
  global.ClassViewCalendar = { attach };
})(globalThis);
