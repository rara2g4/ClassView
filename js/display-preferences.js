(() => {
  "use strict";

  const key = "classview.displayPreferences";
  const colors = window.ClassViewColors;
  const fields = {
    theme: { label: "外観", options: { light: "ライト", dark: "ダーク", system: "システム設定" } },
    density: { label: "表示密度", options: { compact: "コンパクト", standard: "標準", roomy: "ゆったり" } },
    textSize: { label: "文字サイズ", options: { small: "小", standard: "標準", large: "大" } },
  };
  const defaults = { theme: "dark", density: "standard", textSize: "standard" };
  const read = () => {
    const result = { ...defaults, colors: colors.normalize() };
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      result.colors = colors.normalize(saved?.colors);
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
  const resolved = () => preferences.theme === "system" ? (dark.matches ? "dark" : "light") : preferences.theme;
  const root = document.documentElement;
  let overrides = [];
  let draft = null;
  let mode;
  const apply = () => {
    const theme = draft ? mode : resolved();
    const entry = (draft || preferences.colors)[theme];
    Object.assign(root.dataset, { theme, density: preferences.density, textSize: preferences.textSize });
    const original = entry.preset === "Original" && !entry.custom;
    if (original) {
      for (const name of overrides) root.style.removeProperty(name);
      overrides = [];
      delete root.dataset.palette;
      return [];
    }
    const { vars, corrected } = colors.derive(colors.values(theme, entry));
    root.dataset.palette = entry.custom ? "custom" : entry.preset;
    overrides = Object.keys(vars);
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    return corrected;
  };
  const save = (next) => {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      return true;
    } catch { return false; }
  };
  apply();
  dark.addEventListener("change", apply);

  document.addEventListener("DOMContentLoaded", () => {
    const trigger = document.querySelector("#display-preferences-button");
    const panel = document.createElement("dialog");
    panel.className = "preferences-panel";
    panel.id = "display-preferences";
    panel.setAttribute("aria-labelledby", "display-preferences-title");
    panel.innerHTML = '<header class="panel-heading"><h2 id="display-preferences-title">表示設定</h2><button type="button" aria-label="表示設定を閉じる">×</button></header>';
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
      panel.append(group);
    }
    const editor = createEditor(panel, {
      begin() {
        mode = resolved();
        draft = colors.normalize(preferences.colors);
      },
      get mode() { return mode; },
      get entry() { return draft[mode]; },
      get system() { return preferences.theme === "system"; },
      switchMode(value) { mode = value; },
      set(entry) { draft[mode] = entry; },
      reset() { draft = colors.normalize(); },
      preview: apply,
      commit() {
        const next = { ...preferences, theme: this.system ? "system" : mode, colors: draft };
        if (!save(next)) return false;
        preferences = next;
        return true;
      },
      end() {
        draft = null;
        apply();
        sync();
      },
    });
    const sync = () => {
      editor.describe(resolved(), preferences.colors[resolved()]);
      for (const radio of radios) radio.checked = preferences[radio.name] === radio.value;
    };
    panel.addEventListener("change", ({ target }) => {
      if (!radios.includes(target)) return;
      preferences[target.name] = target.value;
      apply();
      sync();
      save(preferences);
    });
    dark.addEventListener("change", sync);
    const reload = () => {
      if (draft) editor.cancel();
      preferences = read();
      apply();
      sync();
    };
    window.addEventListener("storage", (event) => {
      if (event.key === key || event.key === null) reload();
    });
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) reload();
    });
    trigger.addEventListener("click", () => {
      sync();
      panel.showModal();
      panel.querySelector("input:checked").focus();
    });
    panel.querySelector("button").addEventListener("click", () => panel.close());
    panel.addEventListener("click", (event) => {
      if (event.target !== panel) return;
      const { left, right, top, bottom } = panel.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) panel.close();
    });
    panel.addEventListener("close", () => { if (draft) editor.cancel(); });
    document.body.append(panel);
  });
  function createEditor(panel, state) {
    const make = (tag, className, text) => {
      const node = document.createElement(tag);
      node.className = className;
      if (text) node.textContent = text;
      return node;
    };
    const button = (className, text, action) => {
      const node = make("button", className, text);
      node.type = "button";
      node.addEventListener("click", action);
      return node;
    };
    const modeLabels = { light: "ライト", dark: "ダーク" };
    const swatch = (node, values) => {
      for (const [key, value] of Object.entries(values)) node.style.setProperty("--sample-" + key, value);
    };
    const opener = button("color-open", "", () => {
      state.begin();
      panel.classList.add("editing-colors");
      panel.setAttribute("aria-labelledby", "color-heading");
      editor.hidden = false;
      details.open = false;
      render();
      scroll.scrollTop = 0;
      grid.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    });
    const strip = make("span", "color-strip");
    strip.setAttribute("aria-hidden", "true");
    const name = make("span", "color-name");
    opener.append(make("span", "", "カラーを変更"), strip, name, make("span", "color-chevron", "›"));
    panel.querySelector("fieldset").after(opener);

    const editor = make("section", "color-editor");
    editor.hidden = true;
    const title = make("h2", "", "カラーテーマ");
    title.id = "color-heading";
    const tabs = make("div", "color-modes");
    const modes = {};
    for (const value of colors.modes) {
      modes[value] = button("", modeLabels[value], () => {
        if (!validate() || value === state.mode) return;
        state.switchMode(value);
        render();
      });
      tabs.append(modes[value]);
    }
    const header = make("div", "color-heading");
    const inspect = button("color-inspect", "全体を見る", () => {
      const viewing = panel.classList.toggle("inspecting");
      inspect.textContent = viewing ? "配色の編集に戻る" : "全体を見る";
    });
    header.append(title, inspect, tabs);
    const hint = make("p", "color-help");
    const grid = make("div", "color-presets");
    const details = make("details", "color-details");
    const summary = make("summary", "", "色をカスタマイズ");
    details.append(summary);
    const inputs = {};
    const warning = make("p", "color-warning");
    warning.setAttribute("role", "status");
    const footer = make("div", "color-actions");
    const cancel = () => {
      editor.hidden = true;
      panel.classList.remove("editing-colors", "inspecting");
      inspect.textContent = "全体を見る";
      panel.setAttribute("aria-labelledby", "display-preferences-title");
      state.end();
      if (panel.open) opener.focus();
    };
    const confirm = button("color-save", "保存", () => {
      if (!validate()) return;
      if (!state.commit()) {
        warning.textContent = "このブラウザでは保存できません。端末の保存設定をご確認ください。";
        return;
      }
      panel.close();
      cancel();
    });
    const reset = button("color-reset", "初期配色に戻す", () => {
      state.reset();
      render();
      warning.textContent = "ライト・ダーク両方の配色をOriginalに戻しました。保存すると確定します。";
    });
    footer.append(reset, button("color-cancel", "キャンセル", cancel), confirm);
    const actions = make("div", "color-footer");
    actions.append(warning, footer);

    const parse = (text) => {
      const value = text.trim().replace(/^#/, "");
      const full = "#" + (value.length === 3 ? [...value].map((c) => c + c).join("") : value);
      return colors.hex(full) ? full.toLowerCase() : null;
    };
    function validate() {
      const invalid = Object.values(inputs).some(({ code }) => !parse(code.value));
      confirm.disabled = invalid;
      if (invalid) restore.disabled = false;
      if (invalid) warning.textContent = "HEXは #123ABC のように3桁または6桁で入力してください。";
      return !invalid;
    }
    function preview() {
      const corrected = state.preview();
      if (!validate()) return;
      warning.textContent = state.entry.custom && corrected.length
        ? "コントラスト不足のため、" + corrected.map((key) => colors.labels[key]).join("・") +
          "の表示色を自動調整しています。入力値は保持します。" : "";
      restore.disabled = !state.entry.custom;
      summary.textContent = state.entry.custom ? "色をカスタマイズ（変更あり）" : "色をカスタマイズ";
    }
    function fill() {
      const values = colors.values(state.mode, state.entry);
      for (const [field, { picker, code }] of Object.entries(inputs)) {
        picker.value = code.value = values[field];
        code.removeAttribute("aria-invalid");
      }
      preview();
    }
    for (const [field, text] of Object.entries(colors.labels)) {
      const row = make("div", "color-field");
      const picker = make("input", "");
      picker.type = "color";
      picker.setAttribute("aria-label", text + "の色を選択");
      const code = make("input", "");
      code.type = "text";
      code.spellcheck = false;
      code.autocomplete = "off";
      code.setAttribute("aria-label", text + "のHEX");
      const edit = (value) => {
        code.setAttribute("aria-invalid", String(!value));
        if (!value) { validate(); return; }
        const { preset } = state.entry;
        const custom = { ...colors.values(state.mode, state.entry), [field]: value };
        const changed = Object.keys(custom).some((k) => custom[k] !== colors.palettes[state.mode][preset][k]);
        state.set(changed ? { preset, custom } : { preset });
        picker.value = value;
        preview();
      };
      picker.addEventListener("input", () => { code.value = picker.value; edit(picker.value); });
      code.addEventListener("input", () => edit(parse(code.value)));
      code.addEventListener("blur", () => { if (parse(code.value)) code.value = picker.value; });
      row.append(make("span", "", text), picker, code);
      details.append(row);
      inputs[field] = { picker, code };
    }
    const restore = button("color-restore", "", () => {
      state.set({ preset: state.entry.preset });
      fill();
    });
    details.append(restore);
    const scroll = make("div", "color-scroll");
    scroll.append(header, hint, grid, details);
    editor.append(scroll, actions);
    details.addEventListener("toggle", () => {
      if (details.open) scroll.scrollTop = scroll.scrollHeight;
    });
    panel.append(editor);
    function render() {
      hint.textContent = state.system
        ? "システム設定中。OSの外観に合わせて、保存した2つの配色を切り替えます。"
        : "ライトとダークの配色を別々に保存します。";
      confirm.textContent = state.system ? "保存" : modeLabels[state.mode] + "で保存";
      for (const [key, tab] of Object.entries(modes)) tab.setAttribute("aria-pressed", String(key === state.mode));
      grid.replaceChildren();
      for (const [preset, values] of Object.entries(colors.palettes[state.mode])) {
        const choice = button("color-preset", "", () => {
          state.set({ preset });
          for (const b of grid.children) b.setAttribute("aria-pressed", String(b === choice));
          restore.textContent = preset + " の配色に戻す";
          fill();
        });
        choice.setAttribute("aria-pressed", String(preset === state.entry.preset));
        choice.dataset.preset = preset;
        const screen = make("span", "color-screen");
        screen.setAttribute("aria-hidden", "true");
        swatch(screen, values);
        screen.append(make("span", "color-rail"), make("span", "color-board"));
        choice.append(screen, make("span", "", preset));
        grid.append(choice);
      }
      restore.textContent = state.entry.preset + " の配色に戻す";
      fill();
    }
    return {
      cancel,
      describe(value, entry) {
        swatch(strip, colors.values(value, entry));
        name.textContent = entry.custom ? entry.preset + "・編集済み" : entry.preset;
      },
    };
  }
})();
