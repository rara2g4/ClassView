(() => {
  "use strict";

  const key = "classview.displayPreferences";
  const fields = {
    theme: { label: "外観", options: { light: "ライト", dark: "ダーク", system: "システム" } },
    density: { label: "表示密度", options: { compact: "コンパクト", standard: "標準", roomy: "ゆったり" } },
    textSize: { label: "文字サイズ", options: { small: "小", standard: "標準", large: "大" } },
  };
  const defaults = { theme: "dark", density: "standard", textSize: "standard" };
  const read = () => {
    const result = { ...defaults };
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      for (const [name, field] of Object.entries(fields)) {
        if (typeof saved?.[name] === "string" && Object.hasOwn(field.options, saved[name])) {
          result[name] = saved[name];
        }
      }
    } catch { /* Storage can be disabled or contain invalid JSON. */ }
    return result;
  };

  let preferences = read();
  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    const { theme, density, textSize } = preferences;
    Object.assign(document.documentElement.dataset, {
      theme: theme === "system" ? (dark.matches ? "dark" : "light") : theme,
      density,
      textSize,
    });
  };
  apply();
  dark.addEventListener("change", apply);

  document.addEventListener("DOMContentLoaded", () => {
    const trigger = document.querySelector("#display-preferences-button");
    const menu = document.createElement("section");
    menu.className = "preferences-popover";
    menu.id = "display-preferences";
    menu.setAttribute("popover", "auto");
    menu.setAttribute("aria-label", "表示設定");

    const radios = [];
    for (const [name, field] of Object.entries(fields)) {
      const group = document.createElement("fieldset");
      const legend = document.createElement("legend");
      legend.textContent = field.label;
      group.append(legend);
      const row = document.createElement("div");
      row.className = "preference-options";
      for (const [value, text] of Object.entries(field.options)) {
        const label = document.createElement("label");
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = name;
        radio.value = value;
        label.append(radio, text);
        row.append(label);
        radios.push(radio);
      }
      group.append(row);
      menu.append(group);
    }
    document.body.append(menu);

    const sync = () => {
      for (const radio of radios) radio.checked = preferences[radio.name] === radio.value;
    };
    menu.addEventListener("change", ({ target }) => {
      preferences[target.name] = target.value;
      apply();
      followTrigger();
      try { localStorage.setItem(key, JSON.stringify(preferences)); }
      catch { /* The current page can still use the selected settings. */ }
    });
    window.addEventListener("storage", (event) => {
      if (event.key !== key && event.key !== null) return;
      preferences = read();
      apply();
      sync();
      followTrigger();
    });
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) { preferences = read(); apply(); sync(); }
    });
    const positionMenu = (anchor) => {
      const above = anchor.top;
      const below = window.innerHeight - anchor.bottom;
      menu.dataset.placement = below < 176 && above > below ? "above" : "below";
      menu.style.setProperty("--preferences-anchor-left", `${anchor.left}px`);
      menu.style.setProperty("--preferences-anchor-top", `${above}px`);
      menu.style.setProperty("--preferences-anchor-bottom", `${below}px`);
    };
    const followTrigger = () => {
      if (!menu.matches(":popover-open")) return;
      const anchor = trigger.getBoundingClientRect();
      if (anchor.bottom <= 0 || anchor.top >= window.innerHeight) menu.hidePopover();
      else positionMenu(anchor);
    };
    menu.addEventListener("beforetoggle", (event) => {
      const open = event.newState === "open";
      trigger.setAttribute("aria-expanded", String(open));
      if (!open) return;
      sync();
      positionMenu(trigger.getBoundingClientRect());
    });
    window.addEventListener("resize", followTrigger);
    window.addEventListener("scroll", followTrigger, { passive: true });
  });
})();
