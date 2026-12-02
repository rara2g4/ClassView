(() => {
  "use strict";

  const deck = document.querySelector("#deck");
  const slideArea = document.querySelector("#slides");
  const slides = [...slideArea.querySelectorAll(".slide")];
  const position = document.querySelector("#slide-position");
  const label = document.querySelector("#slide-label");
  const previous = document.querySelector("#previous-slide");
  const next = document.querySelector("#next-slide");
  const picker = document.querySelector("#slide-picker");
  const jump = document.querySelector("#open-jump");
  const startDemo = document.querySelector("#start-demo");
  const startLocalDemo = document.querySelector("#start-local-demo");
  const demoStage = document.querySelector("#demo-stage");
  const demoFrame = document.querySelector("#classview-demo");
  const demoReturn = document.querySelector("#return-to-slide");
  const fullscreenButtons = [...document.querySelectorAll("[data-fullscreen]")];
  const fullscreenStatus = document.querySelector("#fullscreen-status");
  const publishedClassView = "https://rara2g4.github.io/ClassView/";
  const number = (value) => String(value).padStart(2, "0");
  let current = 0;
  let demoTrigger = startDemo;

  const options = slides.map((slide, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const optionNumber = document.createElement("span");
    button.type = "button";
    optionNumber.textContent = number(index + 1);
    optionNumber.setAttribute("aria-hidden", "true");
    button.append(optionNumber, slide.dataset.label);
    button.addEventListener("click", () => {
      picker.close();
      showSlide(index, true);
    });
    item.append(button);
    document.querySelector("#slide-options").append(item);
    return button;
  });

  function indexFromHash() {
    const index = slides.findIndex((slide) => `#${slide.id}` === location.hash);
    return Math.max(0, index);
  }

  function showSlide(index, focus = false) {
    if (index < 0 || index >= slides.length) return;
    const slide = slides[index];
    const slideLabel = slide.dataset.label;
    const hash = `#${slide.id}`;
    slides[current].hidden = true;
    options[current].removeAttribute("aria-current");
    current = index;
    slide.hidden = false;
    options[index].setAttribute("aria-current", "step");
    position.textContent = `${number(index + 1)} / ${number(slides.length)}`;
    label.textContent = slideLabel;
    jump.setAttribute("aria-label", `スライド一覧（${position.textContent} ${slideLabel}）`);
    previous.disabled = index === 0;
    next.disabled = index === slides.length - 1;
    document.title = `${slideLabel} | ClassView 中間発表`;
    if (location.hash !== hash) history.replaceState(null, "", hash);
    slideArea.scrollTop = 0;
    if (focus) document.getElementById(slide.getAttribute("aria-labelledby")).focus({ preventScroll: true });
  }

  function openPicker() {
    picker.showModal();
    options[current].focus();
  }

  function openDemo(base, trigger) {
    const url = new URL(base, document.baseURI);
    url.search = new URLSearchParams({
      date: "2026-12-02",
      scope: "school",
      view: "week",
    }).toString();
    if (demoFrame.getAttribute("src") !== url.href) demoFrame.src = url.href;
    demoTrigger = trigger;
    deck.hidden = true;
    demoStage.hidden = false;
    demoReturn.focus({ preventScroll: true });
  }

  function closeDemo() {
    demoStage.hidden = true;
    deck.hidden = false;
    demoTrigger.focus({ preventScroll: true });
  }

  function handleDemoEscape(event) {
    if (demoStage.hidden || event.key !== "Escape" || event.defaultPrevented) return;
    if (event.target?.closest?.("dialog[open]") || event.currentTarget.querySelector("dialog:modal")) return;
    event.preventDefault();
    closeDemo();
  }

  function updateFullscreenButtons() {
    const title = document.fullscreenElement ? "全画面を終了" : "全画面";
    for (const button of fullscreenButtons) {
      button.hidden = !document.fullscreenEnabled;
      button.textContent = title;
    }
  }

  async function toggleFullscreen() {
    if (!document.fullscreenEnabled) return;
    fullscreenStatus.textContent = "";
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      fullscreenStatus.textContent = "全画面表示を切り替えられませんでした。";
    }
  }

  previous.addEventListener("click", () => showSlide(current - 1, true));
  next.addEventListener("click", () => showSlide(current + 1, true));
  jump.addEventListener("click", openPicker);
  startDemo.addEventListener("click", () => openDemo(publishedClassView, startDemo));
  startLocalDemo.addEventListener("click", () => openDemo("../", startLocalDemo));
  demoReturn.addEventListener("click", closeDemo);
  demoFrame.addEventListener("load", () => {
    demoFrame.contentDocument?.addEventListener("keydown", handleDemoEscape);
  });
  for (const button of fullscreenButtons) button.addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", updateFullscreenButtons);
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!demoStage.hidden) {
      handleDemoEscape(event);
      return;
    }
    if (picker.open || event.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    switch (event.key) {
      case "ArrowLeft":
      case "PageUp":
        event.preventDefault();
        showSlide(current - 1, true);
        break;
      case "ArrowRight":
      case "PageDown":
        event.preventDefault();
        showSlide(current + 1, true);
        break;
      case "Home":
      case "End":
        event.preventDefault();
        showSlide(event.key === "Home" ? 0 : slides.length - 1, true);
        break;
      case "f":
        if (!event.repeat) void toggleFullscreen();
        break;
    }
  });
  window.addEventListener("hashchange", () => {
    if (!demoStage.hidden) closeDemo();
    showSlide(indexFromHash(), true);
  });

  showSlide(indexFromHash());
  startLocalDemo.hidden = !["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
  updateFullscreenButtons();
})();
