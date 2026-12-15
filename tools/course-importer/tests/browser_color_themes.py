"""Exercise the real settings UI. Run against a static server with Python Playwright."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

from browser_display_preferences import (
    WEEK, card, course_ready, own_slot, pick, selected, setup_enrollment, snapshot, timetable_ready,
)

KEY = "classview.displayPreferences"
PRESETS = {
    "dark": ["Original", "Graphite", "Midnight", "Forest", "Mocha", "Aubergine", "Petrol", "Bordeaux"],
    "light": ["Original", "Paper", "Mist", "Sage", "Linen", "Lavender", "Clay", "Mono"],
}


def stored(page):
    return page.evaluate("key => JSON.parse(localStorage.getItem(key))", KEY)


def open_editor(page):
    page.locator("#display-preferences-button").click()
    page.locator(".color-open").click()


def check_width(page):
    assert page.evaluate("""() => [document.documentElement, ...document.querySelectorAll(
        'dialog[open], .color-scroll, .color-footer, .color-field')].every(el => el.scrollWidth <= el.clientWidth + 1)""")


def style(page, variable):
    return page.locator("html").evaluate("(e, name) => getComputedStyle(e).getPropertyValue(name).trim()", variable)


def assert_theme(page, name, mode):
    expect(page.locator("html")).to_have_attribute("data-theme", mode)
    assert page.locator("html").get_attribute("data-palette") == (None if name == "Original" else name)
    if name != "Original":
        expected = page.evaluate("([mode, name]) => ClassViewColors.palettes[mode][name]", [mode, name])
        assert style(page, "--cv-shell") == expected["main"]
        assert style(page, "--cv-sidebar") == expected["sidebar"]
        assert style(page, "--color-panel") == expected["card"]
        assert style(page, "--color-canvas") == expected["page"]


def check_all(browser, base, width, folder):
    mobile = width < 600
    ctx = browser.new_context(viewport={"width": width, "height": 844}, has_touch=mobile, is_mobile=mobile)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.goto(base + WEEK)
    timetable_ready(page)
    assert stored(page) is None
    if mobile:
        page.locator('[aria-controls="timetable-mobile-day-2026-12-01"]').click()
    for mode, names in PRESETS.items():
        for name in names:
            before = stored(page)
            open_editor(page)
            page.locator(".color-modes button").nth(int(mode == "light")).click()
            page.locator(f'[data-preset="{name}"]').click()
            assert_theme(page, name, mode)
            expect(page.locator(".color-preset[aria-pressed=true]")).to_have_count(1)
            assert stored(page) == before
            check_width(page)
            snapshot(page, folder, f"{width}-{mode}-{name}")
            if name == "Forest":
                page.locator(".color-inspect").click()
                expect(page.locator(".color-presets")).to_be_hidden()
                assert stored(page) == before
                page.locator(".color-inspect").click()
                expect(page.locator(".color-presets")).to_be_visible()
            page.locator(".color-save").click()
            expect(page.locator("#display-preferences")).to_be_hidden()
            assert stored(page)["colors"][mode]["preset"] == name
            assert_theme(page, name, mode)
    assert stored(page)["colors"]["dark"]["preset"] == "Bordeaux"
    page.reload()
    timetable_ready(page)
    assert_theme(page, "Mono", "light")
    open_editor(page)
    page.locator("[data-preset=Sage]").click()
    page.locator(".color-cancel").click()
    assert_theme(page, "Mono", "light")
    page.locator(".color-open").click()
    page.locator("[data-preset=Clay]").click()
    page.keyboard.press("Escape")
    expect(page.locator("html")).to_have_attribute("data-palette", "Mono")
    open_editor(page)
    page.locator("[data-preset=Mist]").click()
    page.locator(".color-details summary").click()
    text = page.locator('.color-field input[type="text"]')
    expect(text).to_have_count(6)
    text.first.fill("#xx")
    expect(page.locator(".color-save")).to_be_disabled()
    text.first.fill("abc")
    assert style(page, "--color-canvas") == "#aabbcc"
    text.last.fill("#fff")
    expect(page.locator(".color-warning")).to_contain_text("コントラスト")
    assert style(page, "--color-text") != "#ffffff"
    check_width(page)
    page.locator(".color-restore").click()
    assert_theme(page, "Mist", "light")
    expect(page.locator(".color-warning")).to_be_empty()
    picker = page.locator(".color-field input[type=color]").nth(4)
    picker.fill("#803366")
    expect(text.nth(4)).to_have_value("#803366")
    text.nth(3).fill("#fff5ef")
    text.nth(2).fill("#f2e3f4")
    assert style(page, "--cv-sidebar") == "#f2e3f4"
    page.locator(".color-save").click()
    assert stored(page)["colors"]["light"]["custom"]["accent"] == "#803366"
    assert stored(page)["colors"]["dark"]["preset"] == "Bordeaux"
    for path in ["timetable.html" + WEEK, "courses.html", "course.html?id=timetable-2026-092d90651130"]:
        page.goto(base + path)
        if path.startswith("timetable"):
            timetable_ready(page)
            if mobile:
                page.locator("#calendar-button").click()
            expect(page.locator(".calendar-days")).to_be_visible()
            if mobile:
                page.locator("#calendar-button").click()
        elif path.startswith("courses"):
            page.locator("#keyword").fill("Python")
            expect(page.locator(".course-card").first).to_have_css("background-color", "rgb(255, 245, 239)")
        else:
            course_ready(page)
            expect(page.locator("#course")).to_contain_text("Python1")
        expect(page.locator(".site-header")).to_have_css("background-color", "rgb(242, 227, 244)")
        assert style(page, "--cv-blue") == "#803366"
        check_width(page)
        snapshot(page, folder, f"{width}-custom-{path.split('.')[0]}")

    page.goto(base + "?date=2026-12-01&scope=school")
    timetable_ready(page)
    setup_enrollment(page)
    slot = own_slot(page, mobile, 2, 1)
    python, game = card(slot, "Python1"), card(slot, "ゲームデザイン1")
    assert python.evaluate("e => getComputedStyle(e).boxShadow") != game.evaluate("e => getComputedStyle(e).boxShadow")
    pick(python, mobile)
    selected(python)
    expect(python.locator(".personal-state-icon").first).to_be_visible()
    expect(game.locator(".personal-state-icon").first).to_be_visible()
    pick(game, mobile)
    expect(page.locator("#personal-conflict-dialog")).to_contain_text("Python1")
    expect(page.locator("#personal-conflict-dialog")).to_have_css("background-color", "rgb(255, 245, 239)")
    snapshot(page, folder, f"{width}-custom-conflict")
    page.locator("#personal-conflict-replace").click()
    page.locator("#personal-wizard-next").click()
    page.locator("#personal-wizard-save").click()
    timetable_ready(page)
    expect(page.locator("#personal-mode-button")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#timetable-content")).to_contain_text("ゲームデザイン1")
    assert style(page, "--cv-sidebar") == "#f2e3f4"
    snapshot(page, folder, f"{width}-custom-personal")
    open_editor(page)
    page.locator(".color-reset").click()
    assert_theme(page, "Original", "light")
    page.locator(".color-save").click()
    assert stored(page)["colors"] == {m: {"preset": "Original"} for m in PRESETS}
    assert not errors, errors
    ctx.close()
    print(f"Passed presets, cancel, HEX, picker, custom pages, enrollment, reset at {width}px", flush=True)


def check_system(browser, base):
    page = browser.new_page(viewport={"width": 320, "height": 620}, color_scheme="dark")
    page.goto(base + WEEK)
    timetable_ready(page)
    page.locator("#display-preferences-button").click()
    for value in ["system", "large", "roomy"]:
        page.locator(f'.preference-options input[value="{value}"]').check()
    page.locator(".color-open").click()
    page.locator("[data-preset=Midnight]").click()
    page.locator(".color-modes button").last.click()
    page.locator("[data-preset=Lavender]").click()
    check_width(page)
    page.locator(".color-save").click()
    assert_theme(page, "Midnight", "dark")
    page.emulate_media(color_scheme="light")
    expect(page.locator("html")).to_have_attribute("data-palette", "Lavender")
    for key, value in {"theme": "system", "density": "roomy", "textSize": "large"}.items():
        assert stored(page)[key] == value
    open_editor(page)
    page.locator(".color-details summary").click()
    page.locator(".color-field input[type=text]").last.fill("#ffffff")
    check_width(page)
    page.evaluate("() => { Storage.prototype.setItem = () => { throw Error('denied') }; }")
    page.locator(".color-save").click()
    expect(page.locator(".color-warning")).to_contain_text("保存できません")
    page.locator(".color-cancel").click()
    assert_theme(page, "Lavender", "light")
    page.context.close()
    print("Passed 320px, system appearance, storage failure and independent density / text size", flush=True)


def restart(pw, path, base):
    with TemporaryDirectory() as profile:
        for first in [True, False]:
            ctx = pw.chromium.launch_persistent_context(profile, executable_path=path)
            page = ctx.pages[0]
            page.goto(base + WEEK)
            timetable_ready(page)
            if first:
                open_editor(page)
                page.locator("[data-preset=Forest]").click()
                page.locator(".color-details summary").click()
                page.locator(".color-field input[type=text]").nth(2).fill("#203524")
                page.locator(".color-save").click()
            assert style(page, "--cv-sidebar") == "#203524"
            ctx.close()
    print("Passed custom color restore after closing and restarting Chrome", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("url")
    parser.add_argument("--browser-path")
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        base = args.url.rstrip("/") + "/"
        browser = pw.chromium.launch(executable_path=args.browser_path)
        for width in (1440, 390):
            check_all(browser, base, width, args.screenshots)
        check_system(browser, base)
        browser.close()
        restart(pw, args.browser_path, base)
