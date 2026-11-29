"""Public-site browser checks. Run against a local static server or the preview Pages URL."""
import argparse
import json
from itertools import product
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright


def preference(page, name, value):
    page.locator(f'#display-preferences input[name="{name}"][value="{value}"]').check()


def snapshot(page, folder, name):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), name
    for dialog in page.locator("dialog:modal").all():
        assert dialog.evaluate("""d => {
          const r = d.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 &&
            r.bottom <= innerHeight + 1 && d.scrollWidth <= d.clientWidth + 1;
        }"""), name
    if folder:
        page.screenshot(path=folder / f"{name}.png")


def check_preferences(page, base):
    page.goto(base + "courses.html")
    expect(page.locator(".course-card").first).to_be_visible()
    root = page.locator("html")
    expect(root).to_have_attribute("data-theme", "dark")
    page.emulate_media(color_scheme="dark")
    expect(root).to_have_attribute("data-theme", "dark")
    page.locator("#display-preferences-button").press("Enter")
    heights, fonts = {}, {}
    for theme, density, size in product(("light", "dark", "system"), ("compact", "standard", "roomy"), ("small", "standard", "large")):
        for name, value in [("theme", theme), ("density", density), ("textSize", size)]:
            preference(page, name, value)
        expect(root).to_have_attribute("data-theme", "dark" if theme == "system" else theme)
        expect(root).to_have_attribute("data-density", density)
        expect(root).to_have_attribute("data-text-size", size)
        card = page.locator(".course-card").first
        heights[density, size] = card.bounding_box()["height"]
        fonts[size] = card.locator("h3").evaluate("el => parseFloat(getComputedStyle(el).fontSize)")
        snapshot(page, None, "settings")
    assert heights["compact", "standard"] < heights["standard", "standard"] < heights["roomy", "standard"]
    assert fonts["small"] < fonts["standard"] < fonts["large"]
    preference(page, "theme", "dark")
    page.emulate_media(color_scheme="light")
    expect(root).to_have_attribute("data-theme", "dark")
    page.keyboard.press("Escape")
    expect(page.locator("#display-preferences-button")).to_be_focused()
    page.reload()
    expect(root).to_have_attribute("data-text-size", "large")
    expect(root).to_have_attribute("data-density", "roomy")
    expect(root).to_have_attribute("data-theme", "dark")


def check_calendar(page, base, width, theme, folder):
    page.goto(base + "timetable.html?demo=1&date=2026-11-02")
    trigger = page.locator("#calendar-button")
    expect(trigger).to_be_enabled()
    requests = []
    page.on("request", lambda request: requests.append(request.url))
    mobile = width <= 760
    selected = page.locator('[data-date="2026-11-02"]')
    if mobile:
        trigger.tap()
    else:
        expect(page.locator("#timetable-calendar")).to_be_visible()
        selected.focus()
    expect(selected).to_be_focused()
    ratio = selected.evaluate(r"""node => {
        const css = getComputedStyle(node);
        const luminance = rgb => rgb.match(/\d+/g).slice(0, 3).map(Number)
            .map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
            .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
        const values = [luminance(css.color), luminance(css.backgroundColor)];
        return (Math.max(...values) + .05) / (Math.min(...values) + .05);
    }""")
    assert ratio >= 4.5
    assert page.locator(".calendar-days .has-entries").count() > 0
    snapshot(page, folder, f"{width}-{theme}-calendar")
    if mobile:
        page.keyboard.press("Escape")
        expect(trigger).to_be_focused()
        trigger.click()
    page.locator("[data-month-prev]").click()
    expect(page.locator("#calendar-month")).to_have_text("2026年10月")
    page.locator("[data-month-next]").click()
    assert not any(".json" in url for url in requests), requests
    page.keyboard.press("ArrowRight")
    page.keyboard.press("Enter")
    heading = page.locator("#timetable-date-heading")
    expect(heading).to_contain_text("11月3日")
    assert "date=2026-11-03" in page.url
    page.locator("#week-view-button").click()
    expect(heading).to_contain_text("11月2日")
    if mobile:
        trigger.click()
    page.locator("[data-month-next]").click()
    page.locator('[data-date="2026-12-13"]').click()
    expect(heading).to_contain_text("12月7日")
    expect(page.locator("#timetable-content")).to_contain_text("この週の時間割は登録されていません")
    assert parse_qs(urlsplit(page.url).query) == {
        "demo": ["1"], "view": ["week"], "date": ["2026-12-13"], "scope": ["school"],
    }
    page.go_back()
    expect(heading).to_contain_text("11月2日")
    expect(page.locator("#week-view-button")).to_have_attribute("aria-pressed", "true")
    if mobile:
        toggle = page.locator(".timetable-mobile-day__toggle").first
        toggle.click()
        expect(toggle).to_have_attribute("aria-expanded", "true")
    page.locator("#timetable-date-heading").evaluate("el => el.scrollIntoView()")
    snapshot(page, folder, f"{width}-{theme}-week")
    page.go_back()
    expect(heading).to_contain_text("11月3日")
    expect(page.locator("#day-view-button")).to_have_attribute("aria-pressed", "true")
    page.go_forward()
    expect(page.locator("#week-view-button")).to_have_attribute("aria-pressed", "true")
    page.locator("#today-button").click()
    today = page.evaluate("new Date().toLocaleDateString('sv-SE')")
    assert parse_qs(urlsplit(page.url).query)["date"] == [today]


def check_week_layout(browser, base):
    context = browser.new_context(viewport={"width": 1920, "height": 900})
    page = context.new_page()
    url = base + "?demo=1&date=2026-11-05&view=week"
    page.goto(url)
    table = page.locator(".timetable-week-table")
    days = page.locator(".timetable-mobile-day__toggle")
    entries = table.locator(".timetable-entry")
    expect(entries.first).to_be_visible()
    entry_count = entries.count()
    assert entry_count >= 100
    expect(page.get_by_role("heading", name="時間割", exact=True, level=1)).to_have_count(1)
    expect(page.locator("#personal-timetable-status")).to_be_empty()

    for width, show_table in ((1920, True), (1440, True), (1024, True), (900, False), (390, False), (320, False)):
        page.set_viewport_size({"width": width, "height": 900})
        snapshot(page, None, f"week {width}px")
        if show_table:
            expect(table).to_be_visible()
            expect(days.first).to_be_hidden()
            assert table.bounding_box()["width"] <= 1184
            assert table.locator("thead th").first.bounding_box()["width"] <= 96
            assert entries.count() == entry_count
            assert table.locator(".timetable-entry__title, .timetable-entry__fact dd").evaluate_all(
                "nodes => nodes.every(node => node.scrollWidth <= node.clientWidth + 1)"
            )
        else:
            expect(table).to_be_hidden()
            expect(days).to_have_count(5)
            for day in days.all():
                day.click()
            mobile_entries = page.locator(".timetable-mobile-entry:visible")
            expect(mobile_entries).to_have_count(entry_count)
            assert mobile_entries.locator(".timetable-mobile-entry__title").evaluate_all(
                "nodes => nodes.every(node => node.scrollWidth <= node.clientWidth + 1)"
            )
            for day in days.all():
                day.click()

    if not page.locator(".timetable-notice summary").is_visible():
        page.locator("#calendar-button").click()
    page.locator(".timetable-notice summary").click()
    expect(page.locator("#timetable-updated-at")).to_be_visible()

    # Exercise a seven-day week without modifying the public demo data.
    def add_weekend_class(route):
        response = route.fetch()
        data = response.json()
        entry = data["days"]["2026-11-05"][0]
        data["days"]["2026-11-07"] = [{**entry, "date": "2026-11-07"}]
        route.fulfill(response=response, json=data)

    page.route("**/2026-11.json*", add_weekend_class)
    page.set_viewport_size({"width": 1024, "height": 900})
    page.goto(url)
    expect(days).to_have_count(7)
    expect(days.nth(5)).to_be_visible()
    expect(table).to_be_hidden()
    page.set_viewport_size({"width": 1440, "height": 900})
    expect(table.get_by_role("columnheader")).to_have_count(8)
    expect(table).to_be_visible()
    expect(entries).to_have_count(entry_count + 1)
    snapshot(page, None, "week with weekend classes")
    context.close()
    print("Passed dense weekly layout (320-1920px, five and seven days)", flush=True)


def open_wizard(page, grade=None, homeroom=0):
    expect(page.locator("#calendar-button")).to_be_enabled()
    expect(page.locator("#timetable-content")).to_have_attribute("aria-busy", "false")
    edit = page.locator("#personal-settings-button")
    if not edit.is_visible():
        page.locator("#personal-mode-button").click()
    if not page.locator("#personal-wizard-dialog").is_visible():
        edit.click()
    if grade is not None:
        page.locator("#personal-grade-choices label").nth(grade - 1).click()
    page.locator("#personal-wizard-next").click()
    if grade is not None:
        page.locator("#personal-homeroom-choices label").nth(homeroom).click()
    page.locator("#personal-wizard-next").click()
    expect(page.locator('[data-personal-step="3"]')).to_be_visible()


def cards_for(page, course, root=".personal-candidate-table"):
    return page.locator(f'{root} .personal-wizard-card[data-course-id="{course}"]')


def selection_button(card):
    return card.locator(".personal-wizard-card__select")


def click_card_body(control, touch=False):
    # The card overlays an independent title link. Use the right edge, outside the link.
    control.evaluate("button => button.scrollIntoView({block: 'center'})")
    box = control.bounding_box()
    position = {"x": box["width"] - 5, "y": box["height"] / 2}
    if touch:
        control.tap(position=position)
    else:
        control.click(position=position)


def check_wizard(page, width, theme, folder):
    open_wizard(page, grade=1)
    mobile = width == 390
    grid = page.locator(".personal-candidate-table")
    if mobile:
        expect(grid).to_be_hidden()
        page.locator("#personal-period-3").click()
        slot = page.locator("#personal-wizard-candidates")
        preview_open = page.locator("#personal-preview-open")
    else:
        expect(grid).to_be_visible()
        slot = grid.locator('[data-slot-key="1:3"]')
        preview_open = page.locator("#personal-preview-expand")
    candidates = slot.locator(".personal-wizard-card.is-available")
    assert candidates.count() >= 6
    course = candidates.first.get_attribute("data-course-id")
    alternative = candidates.nth(1).get_attribute("data-course-id")
    first = cards_for(page, course, "#personal-wizard-candidates" if mobile else '.personal-candidate-table [data-slot-key="1:3"]')
    first_select = selection_button(first)
    first_title = first.locator(".personal-wizard-card__title")
    if not mobile:
        cell = grid.locator('td[data-slot-key="1:3"]')
        cell_background = cell.evaluate("cell => getComputedStyle(cell).backgroundColor")
        first_title.hover()
        expect(first).to_have_class("personal-wizard-card is-available is-linked")
        expect(first).to_have_css("outline-style", "solid")
        expect(cell).to_have_css("background-color", cell_background)
        first_select.focus()
        expect(first).to_have_class("personal-wizard-card is-available is-linked")

    if mobile:
        click_card_body(first_select, touch=True)
        assert page.locator("#personal-day-tabs .is-linked").count() >= 1
    else:
        click_card_body(first_select)
        all_occurrences = cards_for(page, course)
        expect(all_occurrences.locator('[aria-pressed="true"]')).to_have_count(all_occurrences.count())
    expect(first_select).to_have_attribute("aria-pressed", "true")
    click_card_body(first_select)
    expect(first_select).to_have_attribute("aria-pressed", "false")
    page.locator("#personal-undo").click()
    expect(first_select).to_have_attribute("aria-pressed", "true")

    preview_open.click()
    preview = page.locator("#personal-preview-dialog")
    expect(preview).to_be_visible()
    expect(preview.locator(f'[data-course-id="{course}"]').first).to_be_visible()
    expect(preview.get_by_role("button", name="空き", exact=False).first).to_be_visible()
    snapshot(page, folder, f"{width}-{theme}-wizard-preview")
    preview.locator('[data-jump-slot="1:3"]').click()
    expect(preview).to_be_hidden()

    key = "classview.demo.personalTimetable.profile"
    session_key = "classview.demo.personalTimetable.wizardDraft.v1"
    assert page.evaluate("key => localStorage.getItem(key)", key) is None
    page.locator("#personal-grade-filter").select_option("2")
    page.locator("#personal-category-filter").select_option("AI・データ")
    expect(first_select).to_have_attribute("aria-pressed", "true")
    first_title.click()
    expect(page.locator(".course-header h1")).to_be_visible()
    assert parse_qs(urlsplit(page.url).query)["demo"] == ["1"]
    expect(page.locator(".course-demo-label")).to_have_text("デモデータ")
    snapshot(page, folder, f"{width}-{theme}-wizard-detail")
    draft = page.evaluate("key => JSON.parse(sessionStorage.getItem(key))", session_key)
    assert draft["gradeFilter"] == 2 and draft["categoryFilter"] == "AI・データ"
    assert draft["undo"] == [[]] and draft["manualSelectedCourseIds"] == [course]
    assert page.evaluate("key => localStorage.getItem(key)", key) is None
    page.locator('[data-course-return="personal"]').click()
    expect(page.locator('[data-personal-step="3"]')).to_be_visible()
    expect(page.locator("#personal-grade-filter")).to_have_value("2")
    expect(page.locator("#personal-category-filter")).to_have_value("AI・データ")
    expect(first_select).to_have_attribute("aria-pressed", "true")
    expect(first_title).to_be_focused()
    expect(page.locator("#personal-undo")).to_be_enabled()
    assert page.evaluate("key => Boolean(sessionStorage.getItem(key))", session_key)
    assert page.evaluate("sessionStorage.getItem('classview.personalTimetable.wizardDraft.v1')") is None
    page.wait_for_function(
        "target => Math.abs(document.querySelector('#personal-wizard-dialog').scrollTop - target) <= 2",
        arg=draft["dialogScrollTop"],
    )

    page.reload()
    expect(first_select).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#personal-undo")).to_be_enabled()
    assert page.evaluate("key => localStorage.getItem(key)", key) is None

    first_title.click()
    expect(page.locator(".course-header h1")).to_be_visible()
    page.go_back()
    expect(first_select).to_have_attribute("aria-pressed", "true")
    page.locator("#personal-undo").click()
    expect(page.locator("#personal-undo")).to_be_disabled()
    page.locator("#personal-filter-reset").click()
    expect(page.locator("#personal-grade-filter")).to_have_value("all")
    expect(page.locator("#personal-category-filter")).to_have_value("all")
    page.locator("#personal-grade-filter").select_option("1")
    click_card_body(first_select)
    page.locator("#personal-wizard-dialog").evaluate("dialog => { dialog.scrollTop = 0; }")
    snapshot(page, folder, f"{width}-{theme}-wizard")
    click_card_body(selection_button(slot.locator(f'[data-course-id="{alternative}"]')))
    expect(page.locator("#personal-conflict-replace")).to_be_visible()
    snapshot(page, folder, f"{width}-{theme}-conflict")
    page.locator("#personal-conflict-replace").click()
    expect(first_select).to_have_attribute("aria-pressed", "false")
    page.locator("#personal-wizard-next").click()
    assert page.evaluate("key => localStorage.getItem(key)", key) is None
    page.locator("#personal-wizard-save").click()
    expect(page.locator("#personal-mode-button")).to_have_attribute("aria-pressed", "true")
    page.reload()
    expect(page.locator("#personal-mode-button")).to_have_attribute("aria-pressed", "true")
    profile = page.evaluate("key => JSON.parse(localStorage.getItem(key))", key)
    assert profile["manualSelectedCourseIds"] == [alternative]
    assert page.evaluate("key => sessionStorage.getItem(key)", session_key) is None
    page.locator("#week-view-button").click()
    if mobile:
        expect(page.locator(".timetable-week-desktop")).to_be_hidden()
        expect(page.locator(".timetable-mobile-day__toggle").first).to_be_visible()
    else:
        expect(page.locator(".timetable-week-desktop")).to_be_visible()
    original = page.evaluate("key => localStorage.getItem(key)", key)
    open_wizard(page)
    page.locator("#personal-reset").click()
    page.locator('#personal-wizard-dialog [data-personal-close]').first.click()
    assert page.evaluate("key => localStorage.getItem(key)", key) == original
    page.locator("#display-preferences-button").click()
    preference(page, "density", "compact")
    page.keyboard.press("Escape")
    assert page.evaluate("key => localStorage.getItem(key)", key) == original
    page.locator("#school-mode-button").click()
    expect(page.locator("#school-mode-button")).to_have_attribute("aria-pressed", "true")


def check_enrollment_cases(browser, base):
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    page = context.new_page()
    url = base + "?demo=1&date=2026-11-02"
    page.goto(url)

    for grade, group in product((1, 2, 3), (0, 1)):
        open_wizard(page, grade, group)
        expect(page.locator("#personal-grade-filter")).to_have_value(str(grade))
        required = page.locator(".personal-candidate-table .is-required .personal-wizard-card__select").first
        expect(required).to_have_attribute("aria-disabled", "true")
        required.press("Enter")
        expect(required).to_have_attribute("aria-pressed", "true")
        available = page.locator(".personal-candidate-table .is-available .personal-wizard-card__select").first
        available.press("Enter")
        expect(page.locator("#personal-undo")).to_be_enabled()
        page.locator("#personal-undo").click()
        expect(page.locator("#personal-undo")).to_be_disabled()
        page.locator('#personal-wizard-dialog [data-personal-close]').first.click()

    def add_slot_freed_by_replacement(route):
        response = route.fetch()
        data = response.json()
        entry = next(item for item in data["days"]["2026-11-02"] if item["courseId"] == "demo-visual-design")
        data["days"]["2026-11-08"] = [{**entry, "entryId": "fixture-freed-slot", "period": 5}]
        route.fulfill(response=response, json=data)

    page.route("**/data/demo/timetable/2026-11.json*", add_slot_freed_by_replacement)
    page.goto(url)
    open_wizard(page, 1)
    week_preview = page.locator("#personal-weekly-summary")
    preview_summary = week_preview.locator(".personal-preview-count")
    initial_preview = preview_summary.inner_text()
    page.locator("#personal-grade-filter").select_option("2")
    ineligible = page.locator(".personal-candidate-table .is-ineligible .personal-wizard-card__select").first
    expect(ineligible).to_have_attribute("aria-disabled", "true")
    ineligible.press("Enter")
    expect(ineligible).to_have_attribute("aria-pressed", "false")
    expect(preview_summary).to_have_text(initial_preview)
    page.locator("#personal-grade-filter").select_option("1")

    visual = cards_for(page, "demo-visual-design")
    game = cards_for(page, "demo-game-prototyping")
    cross = cards_for(page, "demo-cross-media")
    required_conflict = cards_for(page, "demo-required-overlap")
    selection_button(required_conflict.first).press("Enter")
    expect(page.locator("#personal-conflict-replace")).to_be_hidden()
    expect(page.locator("#personal-conflict-message")).to_contain_text("必修授業は解除できません")
    page.locator("#personal-conflict-cancel").click()

    selection_button(visual.first).press("Enter")
    selection_button(game.first).press("Enter")
    previous_preview = preview_summary.inner_text()
    selection_button(cross.first).press("Enter")
    changes = page.locator("#personal-conflict-list")
    expect(changes.locator("section").nth(0).locator("li")).to_have_count(2)
    expect(changes.get_by_text("追加される授業")).to_be_visible()
    expect(changes.get_by_text("変更される時限")).to_be_visible()
    expect(changes.locator("section", has_text="空く時限").locator("li")).to_have_text("日曜5限")
    page.locator("#personal-conflict-replace").click()
    assert cross.count() >= 2
    expect(cross.locator('[aria-pressed="true"]')).to_have_count(cross.count())
    expect(visual.locator('[aria-pressed="true"]')).to_have_count(0)
    expect(game.locator('[aria-pressed="true"]')).to_have_count(0)
    expect(week_preview.locator('[data-jump-slot="7:5"]')).to_have_attribute("aria-label", "日曜5限 空き")
    assert week_preview.locator('[data-course-id="demo-cross-media"]').count() == cross.count()
    page.locator("#personal-undo").click()
    expect(selection_button(visual.first)).to_have_attribute("aria-pressed", "true")
    expect(selection_button(game.first)).to_have_attribute("aria-pressed", "true")
    expect(preview_summary).to_have_text(previous_preview)
    page.locator("#personal-reset").click()
    expect(preview_summary).to_have_text(initial_preview)
    expect(week_preview.locator(".personal-preview-course.is-required").first).to_be_visible()
    page.locator("#personal-undo").click()
    expect(preview_summary).to_have_text(previous_preview)
    assert page.evaluate("localStorage.getItem('classview.demo.personalTimetable.profile')") is None
    assert page.evaluate("localStorage.getItem('classview.personalTimetable.profile')") is None
    context.close()
    print("Passed enrollment for all six demo cohorts, eligibility, multiple replacements and reset/undo", flush=True)



def check_normal_enrollment(browser, base):
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    page = context.new_page()
    url = base + "timetable.html?demo=0&date=2025-04-21"

    # Exercise ordinary-mode saving and data-driven axes without changing public data.
    def resolve_term(route):
        response = route.fetch()
        manifest = response.json()
        manifest["termPeriods"] = [{"term": "first", "startDate": "2025-04-01", "endDate": "2025-09-30"}]
        route.fulfill(response=response, json=manifest)

    def add_weekend_period(route):
        response = route.fetch()
        month = response.json()
        entry = next(item for item in month["days"]["2025-04-21"] if item["courseId"] == "robotics-introduction")
        month["days"]["2025-04-27"] = [{**entry, "entryId": "fixture-sunday", "period": 5}]
        route.fulfill(response=response, json=month)

    page.route("**/data/timetable/manifest.json*", resolve_term)
    page.route("**/data/timetable/2025-04.json*", add_weekend_period)
    page.goto(url)
    open_wizard(page, 1)
    grid = page.locator(".personal-candidate-table")
    expect(grid.get_by_role("columnheader", name="日", exact=True)).to_be_visible()
    sunday = grid.locator('[data-slot-key="7:5"]')
    card = cards_for(page, "robotics-introduction", '.personal-candidate-table [data-slot-key="7:5"]')
    expect(card).to_be_visible()
    card.locator(".personal-wizard-card__title").hover()
    expect(sunday).to_have_class("is-linked")
    expect(grid.locator('.personal-wizard-card.is-linked[data-course-id="robotics-introduction"]')).to_have_count(
        cards_for(page, "robotics-introduction").count()
    )
    selection_button(card).press("Enter")
    page.locator("#personal-preview-expand").click()
    expect(page.locator('#personal-expanded-preview [data-jump-slot="7:5"]')).to_contain_text(
        card.locator(".personal-wizard-card__title").inner_text(),
    )
    page.locator('#personal-expanded-preview [data-jump-slot="7:5"]').click()
    expect(sunday).to_be_focused()
    assert page.evaluate("localStorage.getItem('classview.personalTimetable.profile')") is None
    page.locator("#personal-wizard-next").click()
    page.locator("#personal-wizard-save").click()
    expect(page.locator("#personal-mode-button")).to_have_attribute("aria-pressed", "true")
    page.reload()
    expect(page.locator("#personal-mode-button")).to_have_attribute("aria-pressed", "true")
    saved = page.evaluate("JSON.parse(localStorage.getItem('classview.personalTimetable.profile'))")
    assert saved["manualSelectedCourseIds"] == ["robotics-introduction"]
    assert page.evaluate("localStorage.getItem('classview.demo.personalTimetable.profile')") is None
    page.goto(base + "?demo=1&date=2026-11-02")
    expect(page.locator(".cv-mode")).to_contain_text("デモモード")
    expect(page.locator("#school-mode-button")).to_have_attribute("aria-pressed", "true")
    assert page.evaluate("JSON.parse(localStorage.getItem('classview.personalTimetable.profile'))") == saved
    context.close()
    print("Passed normal-mode save isolation, Sunday and extra period", flush=True)


def check_view(browser, base, width, theme, folder):
    ctx = browser.new_context(viewport={"width": width, "height": 844 if width == 390 else 900},
                              has_touch=width == 390, color_scheme="light")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    check_preferences(page, base)
    page.locator("#display-preferences-button").click()
    preference(page, "theme", theme)
    snapshot(page, folder, f"{width}-{theme}-settings")
    page.keyboard.press("Escape")
    category = page.locator("#category-filter")
    if width <= 760:
        page.get_by_role("button", name="絞り込み", exact=True).click()
        page.locator(".cv-filter-group summary").first.click()
    category.get_by_label("情報・デザイン", exact=True).check()
    one_group = page.locator(".course-card").count()
    category.get_by_label("ネットワーク", exact=True).check()
    assert page.locator(".course-card").count() > one_group
    page.locator("#course-filter-clear").click()
    expect(page.locator(".course-card")).to_have_count(57)
    if width <= 760:
        page.get_by_role("button", name="絞り込み", exact=True).click()
    page.locator("#keyword").fill("Web")
    expect(page.locator(".course-card").first).to_be_visible()
    snapshot(page, folder, f"{width}-{theme}-catalog")
    assert page.locator(".course-card").count() < 57
    page.locator(".course-card__title-link").first.click()
    expect(page.locator(".course-header h1")).to_be_visible()
    expect(page.locator("html")).to_have_attribute("data-theme", theme)
    snapshot(page, folder, f"{width}-{theme}-detail")
    check_calendar(page, base, width, theme, folder)
    page.goto(base + "?demo=1&date=2026-11-02")
    expect(page.locator(".timetable-entry").first).to_be_visible()
    page.locator("#timetable-date-heading").evaluate("el => el.scrollIntoView()")
    snapshot(page, folder, f"{width}-{theme}-day")
    check_wizard(page, width, theme, folder)
    page.goto(base + "?demo=0&date=2025-04-21")
    expect(page.locator(".timetable-entry").first).to_be_visible()
    expect(page.locator(".cv-mode")).to_contain_text("通常版")
    expect(page.locator("#personal-settings-button")).to_be_disabled()
    expect(page.locator("#personal-timetable-status")).to_contain_text("学期期間が未設定")
    expect(page.locator("html")).to_have_attribute("data-theme", theme)
    assert page.evaluate("localStorage.getItem('classview.personalTimetable.profile')") is None
    if width <= 760:
        page.locator("#calendar-button").click()
    page.locator('[data-date="2025-04-30"]').click()
    expect(page.locator("#timetable-content")).to_contain_text("この日の時間割は登録されていません")
    assert not errors, errors
    ctx.close()
    print(f"Passed {width}px / {theme}", flush=True)


def check_redesign_navigation(browser, base):
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
    page = ctx.new_page()
    page.goto(base)
    expect(page.locator(".cv-mode")).to_contain_text("デモモード")
    page.get_by_role("link", name="授業を探す").click()
    expect(page.locator("#result-count")).to_have_text("116件の授業")
    expect(page.locator(".cv-mode")).to_contain_text("デモモード")
    page.locator("#course-filter-toggle").click()
    page.locator(".cv-filter-group summary").first.click()
    page.locator("#category-filter label").first.click()
    expect(page.locator("#course-filter-toggle")).to_have_text("絞り込み（1）")
    page.locator("#course-filter-toggle").click()
    expect(page.locator("#course-filter-clear")).to_be_visible()
    page.locator("#keyword").fill("zzzznoresult")
    expect(page.locator("#result-count")).to_have_text("0件の授業")
    page.locator("#course-filter-clear").click()
    assert page.locator("#category-filter input:checked").count() == 0
    page.locator("#keyword").fill("Web")
    chosen = page.locator(".course-card__title-link").last
    chosen.scroll_into_view_if_needed()
    scroll = page.evaluate("scrollY")
    assert scroll > 0
    href = chosen.get_attribute("href")
    chosen.click()
    expect(page.locator(".course-demo-label")).to_be_visible()
    page.locator('[data-course-return="catalog"]').click()
    expect(page.locator("#keyword")).to_have_value("Web")
    expect(page.locator(".course-card__title-link").last).to_be_focused()
    assert "demo=1" in href
    assert abs(page.evaluate("scrollY") - scroll) < 100

    page.goto(base + "timetable.html?demo=0&date=2025-04-21&view=week")
    expect(page.locator(".timetable-mobile-day__toggle").first).to_be_visible()
    page.get_by_role("link", name="授業を探す").click()
    expect(page.locator("#result-count")).to_have_text("57件の授業")
    page.get_by_role("link", name="学校全体の時間割").click()
    expect(page.locator("#timetable-date-heading")).to_contain_text("2025年4月21日")
    monday = page.locator('[aria-controls="timetable-mobile-day-2025-04-21"]')
    monday.click()
    drone = page.locator('#timetable-mobile-day-2025-04-21 a[href*="id=drone-introduction"]').first
    drone.click()
    offering = page.locator(".cv-offering")
    expect(offering).to_have_count(1)
    expect(offering).to_contain_text("4/21")
    expect(offering).to_contain_text("A組")
    expect(offering).to_contain_text("アリーナ")
    expect(offering).not_to_contain_text("B組")
    assert page.locator(".cv-detail-info").bounding_box()["y"] < page.locator(".cv-detail-article").bounding_box()["y"]
    page.locator('[data-course-return="timetable"]').click()
    expect(monday).to_have_attribute("aria-expanded", "true")
    expect(drone).to_be_focused()
    page.locator(".cv-mode a").click()
    expect(page.locator(".cv-mode")).to_contain_text("デモモード")
    expect(page.locator("#timetable-date-heading")).to_contain_text("11月2日")
    ctx.close()
    print("Passed mode switching, mobile filters and return state, exact timetable offering", flush=True)


def check_network_recovery(browser, base):
    ctx = browser.new_context()
    page = ctx.new_page()
    blocked = True
    months = []

    def manifest(route):
        response = route.fetch()
        data = response.json()
        data["months"] += ["2025-05", "2025-06"]
        route.fulfill(response=response, json=data)

    def monthly(route):
        month = urlsplit(route.request.url).path.rsplit("/", 1)[1][:-5]
        months.append(month)
        if month == "2025-04":
            response = route.fetch()
            payload = response.json()
            payload["days"]["2025-04-28"] = payload["days"]["2025-04-21"]
            route.fulfill(response=response, json=payload)
        elif month == "2025-05" and blocked:
            route.fulfill(status=503)
        else:
            route.fulfill(json={"yearMonth": month, "days": {}})

    page.route("**/data/timetable/manifest.json*", manifest)
    page.route("**/data/timetable/20*.json*", monthly)
    page.goto(base + "timetable.html?demo=0&date=2025-04-28&view=week")
    expect(page.locator(".timetable-entry__link:visible").first).to_be_visible()
    expect(page.locator("#timetable-content")).to_contain_text("一部のデータを取得できませんでした")
    expect(page.locator("#timetable-content")).to_contain_text("取得失敗")
    page.goto(base + "course.html?id=drone-introduction&demo=0")
    months.clear()
    expect(page.locator("#course h1")).to_have_text("ドローン概論")
    expect(page.locator(".cv-offering").first).to_contain_text("4/28")
    expect(page.get_by_role("button", name="開講情報を再試行")).to_be_visible()
    assert set(months).issubset({"2025-04", "2025-05"}), months
    blocked = False
    page.get_by_role("button", name="開講情報を再試行").click()
    expect(page.locator(".cv-offering-content")).to_have_attribute("aria-busy", "false")
    expect(page.locator(".cv-offering").first).to_contain_text("4/28")
    expect(page.get_by_role("button", name="開講情報を再試行")).to_have_count(0)
    assert set(months) == {"2025-04", "2025-05"}

    def unavailable(route):
        if blocked:
            route.fulfill(status=503)
        else:
            route.continue_()

    page.route("**/data/demo/timetable/manifest.json*", unavailable)
    blocked = True
    page.goto(base + "timetable.html?demo=1&date=2026-11-02")
    expect(page.locator("#timetable-content")).to_contain_text("時間割データを読み込めませんでした")
    blocked = False
    page.get_by_role("button", name="再試行", exact=True).click()
    expect(page.locator(".timetable-entry__link:visible").first).to_be_visible()
    ctx.close()
    print("Passed timetable recovery and bounded, partial detail data", flush=True)


def check_draft_navigation(browser, base):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()

    def two_terms(route):
        response = route.fetch()
        data = response.json()
        data["months"].insert(0, "2026-09")
        route.fulfill(response=response, json=data)

    def september(route):
        response = route.fetch(url=base + "data/demo/timetable/2026-11.json")
        data = response.json()
        data["yearMonth"] = "2026-09"
        data["days"] = {"2026-09-28": data["days"]["2026-11-02"]}
        route.fulfill(response=response, json=data)

    page.route("**/data/demo/timetable/manifest.json*", two_terms)
    page.route("**/data/demo/timetable/2026-09.json*", september)
    page.goto(base + "index.html?demo=1&date=2026-11-02")
    open_wizard(page, 1)
    first = page.locator('.personal-candidate-table [data-slot-key="1:3"] .personal-wizard-card').first
    button = selection_button(first)
    click_card_body(button)
    expect(button).to_have_attribute("aria-pressed", "true")
    first.locator(".personal-wizard-card__title").click()
    expect(page.locator(".course-header h1")).to_be_visible()
    page.get_by_role("link", name="授業を探す").click()
    expect(page.locator("#result-count")).to_have_text("116件の授業")
    page.get_by_role("link", name="学校全体の時間割").click()
    expect(page.locator("#timetable-content")).to_have_attribute("aria-busy", "false")
    expect(page.locator("#personal-wizard-dialog")).to_be_hidden()
    page.locator("#personal-mode-button").click()
    expect(button).to_have_attribute("aria-pressed", "true")
    assert page.evaluate("localStorage.getItem('classview.demo.personalTimetable.profile')") is None
    page.locator("#personal-wizard-back").click()
    page.locator("#personal-homeroom-choices label").nth(1).click()
    page.locator("#personal-wizard-next").click()
    assert page.evaluate("""JSON.parse(sessionStorage.getItem(
        'classview.demo.personalTimetable.wizardDraft.v1')).manualSelectedCourseIds.length""") == 0
    click_card_body(button)
    expect(button).to_have_attribute("aria-pressed", "true")
    page.goto(base + "index.html?demo=1&date=2026-09-28")
    open_wizard(page, 1)
    assert page.evaluate("""JSON.parse(sessionStorage.getItem(
        'classview.demo.personalTimetable.wizardDraft.v1')).manualSelectedCourseIds.length""") == 0
    page.locator("[data-personal-close]").click()
    expect(page.locator("#personal-wizard-dialog")).to_be_hidden()
    assert page.evaluate("sessionStorage.getItem('classview.demo.personalTimetable.wizardDraft.v1')") is None
    ctx.close()
    print("Passed detached navigation, cohort and term changes, and explicit draft discard", flush=True)


def check_fallback(browser, base):
    for script in [
        "Object.defineProperty(window, 'localStorage', {get() { throw new Error('disabled'); }})",
        "localStorage.setItem('classview.displayPreferences', '{bad')",
        """localStorage.setItem('classview.displayPreferences', '{"theme":"purple","density":{},"textSize":42}')""",
    ]:
        ctx = browser.new_context(color_scheme="light")
        ctx.add_init_script(script)
        page = ctx.new_page()
        page.goto(base)
        expect(page.locator(".timetable-entry").first).to_be_visible()
        root = page.locator("html")
        for name, value in [("theme", "dark"), ("density", "standard"), ("text-size", "standard")]:
            expect(root).to_have_attribute("data-" + name, value)
        page.locator("#display-preferences-button").click()
        preference(page, "theme", "light")
        expect(root).to_have_attribute("data-theme", "light")
        ctx.close()


def check_existing_profile(browser, base):
    context = browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
    page = context.new_page()
    profile = {
        "schemaVersion": 2,
        "academicYear": "2026",
        "term": "second",
        "grade": 1,
        "homeroomId": "demo-grade1-1",
        "manualSelectedCourseIds": ["demo-expanded-g1-03"],
        "dataVersion": {"site": "20261128T1953117715469Z", "timetable": "d3a0b0000002"},
        "updatedAt": "2026-11-29T09:00:00.000Z",
    }
    key = "classview.demo.personalTimetable.profile"
    page.add_init_script(f"""if (!localStorage.getItem({json.dumps(key)})) {{
        localStorage.setItem({json.dumps(key)}, {json.dumps(json.dumps(profile))});
        localStorage.setItem("classview.displayPreferences",
          JSON.stringify({{theme: "light", density: "compact", textSize: "large"}}));
    }}""")
    page.goto(base + "?demo=1&date=2026-11-02")
    expect(page.locator("#personal-mode-button")).to_have_attribute("aria-pressed", "true")
    expect(page.locator(".timetable-entry__link", has_text="HTML・CSS実践")).to_be_visible()
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    expect(page.locator("html")).to_have_attribute("data-density", "compact")
    expect(page.locator("html")).to_have_attribute("data-text-size", "large")
    assert page.evaluate("key => JSON.parse(localStorage.getItem(key))", key) == profile
    context.close()
    print("Passed restoration of a profile and display preferences saved before the redesign", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("url")
    parser.add_argument("--browser-path")
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.browser_path)
        base = args.url.rstrip("/") + "/"
        check_fallback(browser, base)
        check_existing_profile(browser, base)
        check_week_layout(browser, base)
        check_enrollment_cases(browser, base)
        check_normal_enrollment(browser, base)
        check_redesign_navigation(browser, base)
        check_network_recovery(browser, base)
        check_draft_navigation(browser, base)
        for width, theme in product((1440, 390), ("light", "dark")):
            check_view(browser, base, width, theme, args.screenshots)
        browser.close()
