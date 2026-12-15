// Color data and contrast rules shared by first paint, the editor and the thumbnails.
((root) => {
  "use strict";

  const labels = {
    page: "ページ背景", main: "メイン背景", sidebar: "サイドバー",
    card: "カード", accent: "アクセント", text: "文字",
  };
  const fields = Object.keys(labels);
  const palette = (...values) => Object.fromEntries(fields.map((key, i) => [key, values[i]]));
  // Original uses the existing stylesheet. These values seed its editor and preview only.
  const palettes = {
    dark: {
      Original:  palette("#202020", "#2c2c2c", "#333333", "#303030", "#6688b8", "#d4d4d4"),
      Graphite:  palette("#111214", "#1c1e21", "#232528", "#202224", "#939da9", "#e3e5e8"),
      Midnight:  palette("#101622", "#1b2434", "#202c40", "#1e283a", "#82aef3", "#e1e9f4"),
      Forest:    palette("#131c18", "#202e26", "#26372e", "#23322a", "#82b99a", "#e0ebe0"),
      Mocha:     palette("#201a17", "#2e2723", "#382f29", "#332b26", "#d9aa82", "#efe3d7"),
      Aubergine: palette("#1b1622", "#292334", "#30283e", "#2c2639", "#bd9be0", "#eee5f2"),
      Petrol:    palette("#0f2022", "#1b2e31", "#23383b", "#1f3336", "#74c2c2", "#dfefed"),
      Bordeaux:  palette("#211719", "#302326", "#3a2a2e", "#35262a", "#e29ca9", "#f2e5e8"),
    },
    light: {
      Original:  palette("#eff0f2", "#fafafb", "#f2f3f5", "#ffffff", "#41679a", "#25292f"),
      Paper:     palette("#ecebea", "#fcfcfb", "#f2f1ef", "#f7f6f5", "#496c9b", "#262b31"),
      Mist:      palette("#e1e8f0", "#f6f9fc", "#eaf0f6", "#f0f4f9", "#3f73ad", "#24364c"),
      Sage:      palette("#e2e8df", "#f6f8f2", "#e9eee4", "#f0f3eb", "#437c61", "#293b32"),
      Linen:     palette("#ebe2d3", "#fcf8ef", "#f1e9da", "#f6f0e4", "#99633e", "#40372c"),
      Lavender:  palette("#eae3f0", "#fbf8fd", "#f0eaf7", "#f6f1fa", "#7951a5", "#382d45"),
      Clay:      palette("#f1e2df", "#fff9f7", "#f7eae6", "#fbf2ee", "#a74d61", "#463238"),
      Mono:      palette("#e4e4e4", "#fdfdfd", "#f1f1f1", "#f7f7f7", "#383838", "#252525"),
    },
  };
  const modes = Object.keys(palettes);
  const hex = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  const normalize = (saved) => Object.fromEntries(modes.map((mode) => {
    const entry = saved?.[mode];
    const preset = typeof entry?.preset === "string" && Object.hasOwn(palettes[mode], entry.preset)
      ? entry.preset : "Original";
    const custom = entry?.custom;
    if (!fields.every((key) => hex(custom?.[key]))) return [mode, { preset }];
    return [mode, { preset, custom: palette(...fields.map((key) => custom[key].toLowerCase())) }];
  }));
  const values = (mode, entry) => entry.custom || palettes[mode][entry.preset];
  const rgb = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const mix = (a, b, t) => {
    const end = rgb(b);
    return "#" + rgb(a).map((v, i) => Math.round(v + (end[i] - v) * t).toString(16).padStart(2, "0")).join("");
  };
  const luminance = (color) => {
    const [r, g, b] = rgb(color).map((v) => {
      const x = v / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
  };
  const contrast = (a, b) => {
    const x = luminance(a) + 0.05;
    const y = luminance(b) + 0.05;
    return Math.max(x, y) / Math.min(x, y);
  };
  const black = "#000000", white = "#ffffff";
  const on = (bg) => contrast(bg, white) > contrast(bg, black) ? white : black;
  // Only move as far as needed toward the safe endpoint. Never rewrite the user's HEX values.
  const adjust = (color, endpoint, test) => {
    if (test(color)) return color;
    let low = 0, high = 1;
    for (let n = 0; n < 10; n++) {
      const middle = (low + high) / 2;
      if (test(mix(color, endpoint, middle))) high = middle;
      else low = middle;
    }
    return mix(color, endpoint, high);
  };
  const tones = {
    blue: "#448edc", purple: "#9966dc", pink: "#da558b", teal: "#22ad99",
    orange: "#dc772b", slate: "#858e9e", green: "#70a15a", gold: "#cd9a36",
  };
  function derive(input) {
    // One foreground is shared across the site. Keep all its surfaces on the same
    // side of the luminance range, even for contradictory custom backgrounds.
    const ink = on(input.main);
    const paper = ink === white ? black : white;
    const surface = (color) => adjust(color, paper, (c) => contrast(c, ink) >= 5.5);
    const [page, main, sidebar, card] = ["page", "main", "sidebar", "card"].map((key) => surface(input[key]));
    const shade = (from, to, amount) => surface(mix(from, to, amount));
    const wash = (color, fraction) => shade(card, color, fraction);
    const selected = wash(input.accent, 0.22);
    const required = wash(tones.green, 0.19);
    const vars = {
      "--color-canvas": page, "--cv-shell": main, "--cv-sidebar": sidebar,
      "--color-panel": card, "--color-surface": card,
      "--cv-hover": wash(ink, 0.09), "--cv-secondary": wash(ink, 0.055),
      "--cv-primary-hover": wash(input.accent, 0.32), "--cv-selected": selected,
      "--color-accent-soft": selected, "--cv-week-mark": shade(sidebar, input.accent, 0.2),
      "--cv-picked": wash(input.accent, 0.28), "--cv-mini-picked": wash(input.accent, 0.3),
      "--cv-required": required, "--cv-mini-required": required, "--color-warning-soft": required,
      "--color-error-soft": wash("#da4b43", 0.15),
    };
    for (const [name, color] of Object.entries(tones)) {
      vars["--cv-card-" + name] = wash(color, ink === white ? 0.225 : 0.14);
    }

    const backgrounds = Object.values(vars);
    const limit = backgrounds.reduce((worst, c) => contrast(c, ink) < contrast(worst, ink) ? c : worst);
    const readable = (color, ratio = 4.5) => adjust(color, ink, (c) =>
      contrast(c, limit) >= ratio && on(c) === paper);
    const text = readable(input.text);
    const accent = readable(input.accent, 3);
    const link = readable(input.accent);
    const muted = readable(mix(main, text, 0.7));
    Object.assign(vars, {
      "--color-text": text, "--color-subtle": muted, "--cv-faint": muted,
      "--cv-muted-text": readable(mix(main, text, 0.84)),
      "--cv-blue": accent, "--cv-on-blue": on(accent), "--cv-linked": link,
      "--color-accent": link, "--color-on-accent": on(link),
      "--color-line": mix(main, text, 0.16), "--cv-border": mix(main, text, 0.2),
      "--color-control-line": mix(card, text, 0.4),
      "--color-warning": readable("#b1852d"), "--color-warning-line": readable(tones.green, 3),
      "--color-error": readable("#d4413b"),
    });
    for (const [name, color] of Object.entries(tones)) vars["--cv-mark-" + name] = readable(color, 3);
    const corrected = fields.filter((key) => ({ page, main, sidebar, card, accent, text })[key] !== input[key]);
    return { vars, corrected };
  }
  root.ClassViewColors = Object.freeze({ labels, modes, palettes, hex, normalize, values, contrast, derive });
})(window);
