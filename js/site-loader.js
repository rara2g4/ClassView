((global) => {
  "use strict";

  const VERSION_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

  const normalizeVersion = (value) =>
    typeof value === "string" && VERSION_PATTERN.test(value) ? value : "";

  const versionedUrl = (path, version, baseUri) => {
    const url = new URL(path, baseUri);
    const safeVersion = normalizeVersion(version);
    if (safeVersion) url.searchParams.set("v", safeVersion);
    return url.href;
  };

  let version = "";
  const api = Object.freeze({ normalizeVersion, versionedUrl, get version() { return version; } });
  global.ClassViewSiteLoader = api;

  if (typeof document === "undefined") return;

  const loadScript = (path, version) =>
    new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = versionedUrl(path, version, document.baseURI);
      script.async = false;
      script.addEventListener("load", resolve, { once: true });
      script.addEventListener("error", reject, { once: true });
      document.head.append(script);
    });

  const loadSiteVersion = async () => {
    const url = new URL("./data/site-version.json", document.baseURI);
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
    const data = await response.json();
    return normalizeVersion(data?.version);
  };

  const applyStylesheetVersion = (version) => {
    if (!version) return;
    for (const stylesheet of document.querySelectorAll("link[data-site-stylesheet]")) {
      const path = stylesheet.dataset.siteHref;
      if (!path) continue;
      const url = versionedUrl(path, version, document.baseURI);
      if (stylesheet.href !== url) stylesheet.href = url;
    }
  };

  const loadPageAssets = async () => {
    try {
      version = await loadSiteVersion();
      applyStylesheetVersion(version);
    } catch (error) {
      console.warn("公開バージョンを確認できないため、通常URLで表示します。", error);
    }

    const scripts = [...document.querySelectorAll("script[data-site-src]")];
    // Insertion order still controls execution; downloads can overlap.
    const results = await Promise.allSettled(scripts.map((placeholder) => loadScript(placeholder.dataset.siteSrc, version)));
    if (results[0]?.status === "rejected") throw results[0].reason;
    if (results.at(-1)?.status === "rejected") throw results.at(-1).reason;
  };

  void loadPageAssets().catch((error) => {
    console.error("ClassViewの画面資産を読み込めませんでした。", error);
    const status = document.querySelector("#main-content [aria-busy=true]");
    if (!status) return;
    const message = document.createElement("p");
    message.className = "error-message";
    message.textContent = "画面を読み込めませんでした。";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "再試行";
    retry.addEventListener("click", () => global.location.reload());
    status.replaceChildren(message, retry);
    status.setAttribute("aria-busy", "false");
  });
})(globalThis);
