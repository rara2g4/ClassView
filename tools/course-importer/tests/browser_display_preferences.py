from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from itertools import product
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

PROFILE = "classview.presentation2026.personalTimetable.profile"
DRAFT = "classview.presentation2026.personalTimetable.wizardDraft.v1"
OFFICIAL = "classview.personalTimetable.profile"
LEGACY = "classview.demo.personalTimetable.profile"
WEEK = "?date=2026-11-30&view=week&scope=school"
GROUP_TONES = {"blue", "purple", "pink", "teal", "orange", "slate"}


def snapshot(page, folder, label):
    if folder:
        page.screenshot(path=folder / f"{label}.png", animations="disabled")


def timetable_ready(page):
    expect(page.locator("#timetable-content")).to_have_attribute("aria-busy", "false")


def course_ready(page):
    expect(page.locator("#course")).to_have_attribute("aria-busy", "false")


def check_first_paint(browser, base):
    pages = (
        ("index.html" + WEEK, "#timetable-content"),
        ("timetable.html" + WEEK, "#timetable-content"),
        ("courses.html", "#course-list"),
        ("course.html?id=kihon", "#course"),
    )
    for width, theme in ((1440, "dark"), (390, "light")):
        for path, content in pages:
            with browser.new_context(viewport={"width": width, "height": 844}) as context:
                context.add_init_script(
                    "localStorage.setItem('classview.displayPreferences', "
                    + json.dumps(json.dumps({"theme": theme})) + ");"
                )
                page = context.new_page()
                pending = []
                styles = []
                page.route("**/data/site-version.json", lambda route: pending.append(route))
                page.on("request", lambda request: styles.append(request.url) if request.resource_type == "stylesheet" else None)
                page.goto(base + path, wait_until="domcontentloaded")
                expect(page.locator("html")).to_have_attribute("data-theme", theme)
                expect(page.locator(".cv-shell > .site-header")).to_be_visible()
                expect(page.locator(".site-navigation")).to_contain_text("自分の時間割")
                expect(page.locator(content)).to_have_attribute("aria-busy", "true")
                page.evaluate("""async () => {
                    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                    window.firstPaintShell = document.querySelector(".cv-shell");
                }""")
                assert page.evaluate("typeof window.ClassViewLayout === 'undefined'")
                assert page.evaluate("getComputedStyle(window.firstPaintShell).display") == ("grid" if width > 760 else "block")
                assert len(pending) == 1
                # A slow version check can return a cached older revision or fail entirely.
                if path.startswith("course.html"):
                    pending[0].fulfill(status=503)
                else:
                    pending[0].fulfill(json={"version": "20261202T0700364660654Z"})
                expect(page.locator(content)).to_have_attribute("aria-busy", "false")
                assert page.evaluate("window.firstPaintShell === document.querySelector('.cv-shell')")
                assert len(styles) == 2, styles
    print("Passed first paint with delayed version metadata on all four pages and both widths", flush=True)


def own_slot(page, mobile, weekday, period):
    if mobile:
        page.locator(f"#personal-day-{weekday}").click()
        page.locator(f"#personal-period-{period}").click()
        return page.locator("#personal-wizard-candidates")
    return page.locator(f'.personal-candidate-table [data-slot-key="{weekday}:{period}"]')


def card(slot, title):
    return slot.locator(".personal-wizard-card").filter(
        has=slot.page.get_by_role("link", name=f"{title}の授業詳細を見る", exact=True)
    )


def pick(course_card, mobile):
    title = course_card.locator(".personal-wizard-card__title")
    if mobile:
        title.tap()
    else:
        title.click()


def selected(course_card, value="true"):
    expect(course_card.locator(".personal-wizard-card__select")).to_have_attribute("aria-pressed", value)


def setup_enrollment(page, grade=1):
    page.locator("#personal-mode-button").click()
    page.locator("#personal-settings-button").click()
    expect(page.locator("#presentation-grade-note")).to_be_visible()
    page.locator("#personal-grade-choices label").nth(grade - 1).click()
    page.locator("#personal-wizard-next").click()
    expect(page.locator('[data-personal-step="3"]')).to_be_visible()
    expect(page.locator('[data-personal-step="2"]')).to_be_hidden()


def check_presentation(browser, base, width, theme, folder):
    mobile = width == 390
    ctx = browser.new_context(viewport={"width": width, "height": 844 if mobile else 900},
                              is_mobile=mobile, has_touch=mobile, timezone_id="Asia/Tokyo")
    page = ctx.new_page()
    errors = []
    requests = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: requests.append(request.url))
    page.goto(base + WEEK + "&demo=1")
    timetable_ready(page)
    assert "demo=" not in page.url
    assert not any("/data/demo/" in request for request in requests)
    assert page.locator(".cv-mode").count() == 0
    legacy = json.dumps({"grade": 3, "manualSelectedCourseIds": ["retired-fixture"]})
    page.evaluate("([key, value]) => localStorage.setItem(key, value)", [LEGACY, legacy])
    page.evaluate("key => localStorage.setItem(key, 'untouched')", OFFICIAL)
    expect(page.locator("#school-mode-button")).to_have_attribute("aria-pressed", "true")
    expect(page.locator(".timetable-view-switch")).to_be_hidden()
    expect(page.locator("#presentation-enrollment-note")).to_contain_text("発表用")

    preferences = page.locator("#display-preferences")
    preferences_trigger = page.locator("#display-preferences-button")
    toolbar = page.locator(".timetable-toolbar")
    closed_top = toolbar.evaluate("el => el.getBoundingClientRect().top + scrollY")
    preferences_trigger.click()
    expect(preferences_trigger).to_have_attribute("aria-expanded", "true")
    expect(preferences).to_be_visible()
    assert preferences.evaluate("el => el.matches(':popover-open')")
    assert toolbar.evaluate("el => el.getBoundingClientRect().top + scrollY") == closed_top
    assert page.locator(":modal").count() == 0
    panel_box, trigger_box = preferences.bounding_box(), preferences_trigger.bounding_box()
    gap_above = trigger_box["y"] - (panel_box["y"] + panel_box["height"])
    gap_below = panel_box["y"] - (trigger_box["y"] + trigger_box["height"])
    assert 0 < max(gap_above, gap_below) <= 8
    radio = f'input[name="theme"][value="{theme}"]'
    preferences.locator(f'label:has({radio})').click()
    expect(preferences.locator(radio)).to_be_checked()
    expect(page.locator("html")).to_have_attribute("data-theme", theme)
    page.keyboard.press("Escape")
    expect(preferences).to_be_hidden()
    expect(preferences_trigger).to_be_focused()

    expect(page.locator("#timetable-date-heading")).to_contain_text("12月4日")
    if mobile:
        expect(page.locator(".timetable-week-desktop")).to_be_hidden()
        expect(page.locator(".timetable-mobile-day__toggle")).to_have_count(5)
        expect(page.locator("#school-week-details")).to_be_hidden()
        page.locator('[aria-controls="timetable-mobile-day-2026-12-02"]').click()
        mobile_entry = page.locator(".timetable-mobile-entry__compact:visible").first
        assert mobile_entry.bounding_box()["height"] >= 56
        expect(mobile_entry.locator(".timetable-mobile-entry__title")).to_have_css("font-weight", "400")
    else:
        expect(page.locator(".timetable-week-desktop")).to_be_visible()
        expect(page.locator(".timetable-week-desktop thead th")).to_have_count(6)
    events = page.locator(".timetable-week-mobile:visible .timetable-mobile-entry:visible") if mobile else page.locator(
        ".timetable-week-desktop:visible .timetable-entry")
    expect(events.filter(has_text="合同企業説明会")).to_have_count(2)
    expect(events.filter(has_text="合同企業説明会").first).to_contain_text("カンファレンスセンター")
    expect(page.locator(".cv-day-notes:visible").filter(has_text="ロボット分野")).to_be_visible()
    if not mobile:
        palette = page.locator(".timetable-week-desktop .timetable-entry:not([data-tone=neutral])").evaluate_all(
            """cards => Object.fromEntries(cards.map(card =>
                [card.dataset.tone, getComputedStyle(card).backgroundColor]))"""
        )
        assert set(palette) == GROUP_TONES
        assert len(set(palette.values())) == 6
    snapshot(page, folder, f"{width}-{theme}-real-week")

    page.get_by_role("button", name="次の週", exact=True).click()
    timetable_ready(page)
    expect(page.locator("#timetable-date-heading")).to_contain_text("12月7日")
    expect(page.locator("#timetable-date-heading")).to_contain_text("12月13日")
    if mobile:
        page.locator('[aria-controls="timetable-mobile-day-2026-12-13"]').click()
        expect(page.locator("#timetable-mobile-day-2026-12-13 .timetable-mobile-entry")).to_have_count(4)
    else:
        expect(page.locator(".timetable-week-desktop .timetable-entry")).to_have_count(114)
        expect(page.locator(".timetable-week-desktop .cv-day-notes").filter(has_text="ロボットカーコンテスト")).to_have_count(2)
    page.get_by_role("button", name="次の週", exact=True).click()
    timetable_ready(page)
    expect(page.locator("#timetable-date-heading")).to_contain_text("12月14日")
    expect(page.locator("#timetable-content")).to_contain_text("この週の時間割は登録されていません")
    page.go_back()
    timetable_ready(page)
    page.go_back()
    timetable_ready(page)
    expect(page.locator("#timetable-date-heading")).to_contain_text("12月4日")

    if mobile:
        page.locator("#calendar-button").click()
    expect(page.locator('[data-date="2026-11-30"]')).to_have_attribute("aria-pressed", "true")
    page.locator("[data-month-next]").click()
    expect(page.locator('[data-date="2026-12-02"]')).to_have_class("has-entries is-displayed-week")
    page.locator('[data-date="2026-12-02"]').click()
    timetable_ready(page)
    expect(page.locator("#timetable-date-heading")).to_contain_text("12月4日")
    assert "view=week" in page.url
    if mobile:
        expect(page.locator('[aria-controls="timetable-mobile-day-2026-12-02"]')).to_have_attribute("aria-expanded", "true")
    kihon = page.locator('#timetable-content a[href*="id=kihon"]:visible').first
    expect(events.filter(has_text="基本情報1").first).to_contain_text("本多")
    kihon.click()
    course_ready(page)
    expect(page.locator(".cv-offering").first).to_contain_text("2026/12/2")
    page.locator('[data-course-return="timetable"]').click()
    timetable_ready(page)
    expect(page.locator("#timetable-date-heading")).to_contain_text("12月4日")
    expect(kihon).to_be_focused()

    setup_enrollment(page)
    tuesday = own_slot(page, mobile, 2, 1)
    python = card(tuesday, "Python1")
    game = card(tuesday, "ゲームデザイン1")
    expect(python).to_be_visible()
    expect(python).to_have_attribute("data-tone", "blue")
    expect(game).to_have_attribute("data-tone", "purple")
    python_mark = python.evaluate("card => getComputedStyle(card).boxShadow")
    assert python_mark != game.evaluate("card => getComputedStyle(card).boxShadow")
    if not mobile:
        cell_before = tuesday.evaluate("cell => getComputedStyle(cell).backgroundColor")
        python.locator(".personal-wizard-card__title").hover()
        expect(python).to_have_class("personal-wizard-card is-available is-linked")
        expect(tuesday).to_have_css("background-color", cell_before)
    pick(python, mobile)
    selected(python)
    expect(python).to_have_css("box-shadow", python_mark)
    pick(game, mobile)
    expect(page.locator("#personal-conflict-dialog")).to_be_visible()
    expect(page.locator("#personal-conflict-dialog")).to_contain_text("Python1")
    page.locator("#personal-conflict-replace").click()
    selected(game)
    selected(python, "false")
    page.locator("#personal-undo").click()
    selected(python)

    wednesday = own_slot(page, mobile, 3, 1)
    page.locator("#personal-grade-filter").select_option("2")
    expect(card(wednesday, "進級制作3")).to_be_visible()
    expect(card(wednesday, "進級制作3").locator(".personal-wizard-card__select")).to_have_attribute("aria-disabled", "true")
    expect(card(wednesday, "ロボット工学1")).to_have_count(0)
    page.locator("#personal-filter-reset").click()
    page.locator("#personal-category-filter").select_option("デザイン")
    expect(card(wednesday, "CAD/CAM演習1")).to_be_visible()
    expect(card(wednesday, "ロボット工学1")).to_have_count(0)
    page.locator("#personal-filter-reset").click()
    cad = card(wednesday, "CAD/CAM演習1")
    robot = card(wednesday, "ロボット工学1")
    expect(robot).to_contain_text("隔週")
    robot_tone = robot.get_attribute("data-tone")
    pick(cad, mobile)
    pick(robot, mobile)
    selected(cad)
    selected(robot)
    same_course = own_slot(page, mobile, 3, 2)
    selected(card(same_course, "ロボット工学1"))
    preview = "#personal-preview-open" if mobile else "#personal-preview-expand"
    page.locator(preview).click()
    expect(page.locator("#personal-preview-dialog")).to_contain_text("ロボット工学1")
    expect(page.locator("#personal-preview-dialog .personal-preview-course[data-tone=blue]").first).to_be_visible()
    page.keyboard.press("Escape")
    snapshot(page, folder, f"{width}-{theme}-enrollment")

    robot_card = card(same_course, "ロボット工学1")
    title = robot_card.locator(".personal-wizard-card__title")
    detail = robot_card.get_by_role("link", name="ロボット工学1の授業詳細を見る", exact=True)
    expect(title).to_have_css("text-decoration-line", "none")
    expect(page.locator(".personal-wizard-detail-hint:visible")).to_have_count(1)
    assert title.bounding_box()["x"] + title.bounding_box()["width"] <= detail.bounding_box()["x"]
    if mobile:
        target = detail.bounding_box()
        assert target["width"] >= 44 and target["height"] >= 44
        detail.tap()
    else:
        robot_card.locator(".personal-wizard-card__select").focus()
        page.keyboard.press("Tab")
        expect(detail).to_be_focused()
        detail.press("Enter")
    course_ready(page)
    expect(page.locator(".cv-offering").first).to_contain_text("ロボット実習室")
    expect(page.locator(".cv-offering").first).to_contain_text("隔週")
    overview = page.locator(".cv-presentation-summary")
    expect(overview).to_contain_text("水曜1〜2限")
    expect(overview).to_contain_text("隔週")
    overview.locator("summary").click()
    expect(overview.locator("time")).to_have_count(2)
    expect(overview.locator('time[datetime="2026-11-25"]')).to_be_visible()
    expect(overview.locator('time[datetime="2026-12-09"]')).to_be_visible()
    return_to_selection = page.locator('[data-course-return="personal"]')
    expect(return_to_selection).to_have_css("color", "rgb(49, 79, 120)" if theme == "light" else "rgb(145, 174, 212)")
    if mobile:
        assert return_to_selection.bounding_box()["height"] >= 44
    return_to_selection.click()
    expect(page.locator('[data-personal-step="3"]')).to_be_visible()
    expect(detail).to_be_focused()
    selected(robot_card)
    page.reload()
    expect(page.locator('[data-personal-step="3"]')).to_be_visible()
    selected(card(own_slot(page, mobile, 3, 2), "ロボット工学1"))
    assert page.evaluate("key => localStorage.getItem(key)", PROFILE) is None
    page.locator("#personal-wizard-next").click()
    review = page.locator("#personal-wizard-review")
    week_review = review.locator(".personal-review-week")
    days_review = review.locator(".personal-review-days")
    if mobile:
        expect(week_review).to_be_hidden()
        expect(days_review.get_by_role("heading")).to_have_text(["火曜日", "水曜日"])
        wednesday = days_review.locator(".personal-review-day").filter(has_text="水曜日")
        expect(wednesday.locator(".personal-review-slot__period").first).to_contain_text("1限")
    else:
        expect(days_review).to_be_hidden()
        expect(week_review.get_by_role("columnheader", name="水", exact=True)).to_be_visible()
        wednesday = week_review
    robot_review = wednesday.locator(".personal-review-course").filter(has_text="ロボット工学1")
    expect(robot_review).to_have_count(2)
    expect(robot_review.first).to_have_attribute("data-tone", robot_tone)
    expect(review.get_by_text("ゲームデザイン1", exact=True)).to_have_count(0)
    snapshot(page, folder, f"{width}-{theme}-enrollment-review")
    page.locator("#personal-wizard-save").click()
    expect(page.locator("#personal-wizard-dialog")).to_be_hidden()
    expect(page.locator("#personal-mode-button")).to_have_attribute("aria-pressed", "true")
    timetable_ready(page)
    expect(page.locator("#school-week-details")).to_be_hidden()
    notice = page.locator("#personal-save-status")
    expect(notice.get_by_text("個人時間割の設定を保存しました。", exact=True)).to_be_visible()
    expect(notice).to_have_css("position", "fixed")
    box = notice.bounding_box()
    assert box["x"] >= 0 and box["x"] + box["width"] <= width
    snapshot(page, folder, f"{width}-{theme}-save-notice")
    expect(notice).to_be_hidden(timeout=5500)
    default_view = "day" if mobile else "week"
    expect(page.locator(f"#{default_view}-view-button")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#today-button")).to_have_text("今日" if mobile else "今週")
    if not mobile:
        expect(page.locator(".timetable-week-desktop")).to_be_visible()
        page.locator("#day-view-button").click()
        timetable_ready(page)
    expect(page.locator("#day-view-button")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#today-button")).to_have_text("今日")
    expect(page.locator("#next-date-button")).to_have_attribute("aria-label", "次の日")
    expect(page.locator(".timetable-entry").filter(has_text="CAD/CAM演習1")).to_have_count(2)
    expect(page.locator(".timetable-entry").filter(has_text="ロボット工学1")).to_have_count(0)
    expect(page.locator(".timetable-period__time").first).to_have_text("09:20 - 10:50")
    assert page.locator(".timetable-period__time").first.evaluate("time => time.scrollWidth <= time.clientWidth")
    assert page.evaluate("key => sessionStorage.getItem(key)", DRAFT) is None
    saved = page.evaluate("key => JSON.parse(localStorage.getItem(key))", PROFILE)
    assert saved["grade"] == 1 and len(saved["manualSelectedCourseIds"]) == 3
    assert page.evaluate("key => localStorage.getItem(key)", LEGACY) == legacy
    assert page.evaluate("key => localStorage.getItem(key)", OFFICIAL) == "untouched"
    page.locator("#school-mode-button").click()
    timetable_ready(page)
    expect(page.locator(".timetable-view-switch")).to_be_hidden()
    expect(notice).to_be_empty()
    page.reload()
    timetable_ready(page)
    expect(page.locator("#school-mode-button")).to_have_attribute("aria-pressed", "true")
    page.locator("#personal-mode-button").click()
    timetable_ready(page)
    expect(page.locator("#personal-mode-button")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#day-view-button")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("html")).to_have_attribute("data-theme", theme)
    page.locator("#week-view-button").click()
    timetable_ready(page)
    if mobile:
        expect(page.locator(".timetable-week-desktop")).to_be_hidden()
        expect(page.locator(".timetable-mobile-day__toggle")).to_have_count(5)
    else:
        expect(page.locator(".timetable-week-desktop")).to_be_visible()
    snapshot(page, folder, f"{width}-{theme}-personal-week")

    page.locator("#school-mode-button").click()
    timetable_ready(page)
    page.get_by_role("link", name="授業を探す", exact=True).click()
    expect(page.locator("#category-filter input")).to_have_count(6)
    colors = page.locator("#category-filter label").evaluate_all(
        """labels => Object.fromEntries(labels.map(label =>
            [label.dataset.tone, getComputedStyle(label, '::after').backgroundColor]))"""
    )
    assert set(colors) == GROUP_TONES
    assert len(set(colors.values())) == 6
    assert "rgba(0, 0, 0, 0)" not in colors.values()
    if mobile:
        page.locator("#course-filter-toggle").click()
        page.locator(".cv-filter-group summary").first.click()
    page.locator("#category-filter").get_by_label("ドローン", exact=True).check()
    expect(page.get_by_role("link", name="ドローン基礎の授業詳細を見る", exact=True)).to_be_visible()
    expect(page.get_by_role("link", name="Python1の授業詳細を見る", exact=True)).to_have_count(0)
    page.locator("#course-filter-clear").click()
    page.locator("#keyword").fill("基本情報")
    expect(page.locator('.course-card__title-link[href*="id=kihon&"]')).to_be_visible()
    page.locator('.course-card__title-link[href*="id=kihon&"]').click()
    course_ready(page)
    expect(page.locator(".cv-detail-article")).to_contain_text("到達目標")
    expect(page.locator(".cv-detail-meta")).to_have_attribute("data-tone", "slate")
    expect(page.locator(".cv-presentation-summary")).to_contain_text("水曜1〜2限")
    expect(page.locator(".cv-presentation-summary")).to_contain_text("09:20〜10:50")
    offering = page.locator(".cv-offering-section")
    expect(offering).to_be_visible()
    expect(offering.locator(".cv-offering").first).to_be_hidden()
    offering.locator("summary").first.click()
    expect(offering.locator(".cv-offering").first).to_be_visible()
    page.locator('[data-course-return="catalog"]').click()
    expect(page.locator("#keyword")).to_have_value("基本情報")
    page.locator("#keyword").fill("Webプログラミング")
    page.locator('.course-card__title-link[href*="id=web-programming"]').click()
    course_ready(page)
    expect(page.get_by_text("まち歩きガイド", exact=True)).to_be_visible()
    expect(page.locator(".cv-offering-content")).to_have_attribute("aria-busy", "false")
    expect(page.locator(".cv-presentation-summary")).to_have_count(0)
    expect(page.locator(".course-feedback__link")).to_be_visible()

    python_detail = base + "course.html?id=timetable-2026-092d90651130"
    page.goto(python_detail)
    course_ready(page)
    expect(page.locator(".cv-detail-sample-note, .course-summary").filter(
        has_text="架空の参考例"
    )).to_have_count(1)
    expect(page.locator(".course-summary")).to_contain_text("Pythonの基本文法")
    expect(page.get_by_role("heading", name="到達目標", exact=True)).to_be_visible()
    expect(page.locator(".schedule-list li")).to_have_count(5)
    expect(page.locator(".cv-detail-info")).to_contain_text("成田")
    expect(page.locator(".cv-presentation-summary")).to_contain_text("火曜1〜2限")
    snapshot(page, folder, f"{width}-{theme}-course-sample")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator('[data-course-return="catalog"]').click()
    assert "preview=" not in page.url
    expect(page.locator("#result-count")).to_contain_text("119件")
    expect(page.locator(".course-card .cv-course-excerpt")).to_have_count(119)
    reference_label = page.locator(".course-card__summary, .cv-course-excerpt").filter(has_text="参考例")
    expect(page.locator(".course-card").filter(has=reference_label)).to_have_count(107)
    java_link = page.get_by_role("link", name="Java2の授業詳細を見る", exact=True)
    java_card = page.locator(".course-card").filter(has=java_link)
    expect(java_card.locator(".cv-course-excerpt")).to_contain_text("予約管理")
    page.locator("#keyword").fill("二重予約")
    expect(java_card.locator(".cv-course-excerpt")).to_contain_text("二重予約")
    java_link.click()
    course_ready(page)
    assert "preview=" not in page.url
    expect(page.locator(".cv-detail-sample-note, .course-summary").filter(
        has_text="架空の参考例"
    )).to_have_count(1)
    expect(page.locator(".course-summary")).to_contain_text("予約管理")
    expect(page.locator(".schedule-list li")).to_have_count(3)
    page.locator('[data-course-return="catalog"]').click()
    expect(page.locator("#keyword")).to_have_value("二重予約")
    page.locator("#keyword").fill("基本情報")
    page.locator('.course-card__title-link[href*="id=kihon&"]').click()
    course_ready(page)
    expect(page.locator(".cv-detail-sample-note")).to_have_count(0)
    expect(page.locator(".course-summary")).to_be_visible()
    page.goto(python_detail + "&preview=sample")
    course_ready(page)
    assert "preview=" not in page.url
    expect(page.locator(".course-summary")).to_contain_text("Pythonの基本文法")
    page.get_by_role("link", name="自分の時間割", exact=True).click()
    timetable_ready(page)
    expect(page.locator("#personal-mode-button")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#week-view-button")).to_have_attribute("aria-pressed", "true")
    assert not errors, errors
    ctx.close()
    print(f"Passed real school week, enrollment, save, catalog and works at {width}px / {theme}", flush=True)


def check_failures(browser, base):
    ctx = browser.new_context()
    page = ctx.new_page()
    blocked = True

    def manifest(route):
        if blocked:
            route.fulfill(status=503)
        else:
            route.continue_()

    page.route("**/data/timetable/manifest.json*", manifest)
    page.goto(base + WEEK)
    timetable_ready(page)
    expect(page.locator("#timetable-content")).to_contain_text("読み込めませんでした")
    blocked = False
    page.get_by_role("button", name="再試行", exact=True).click()
    timetable_ready(page)
    expect(page.locator(".timetable-entry__link:visible").first).to_be_visible()

    def stale_presentation(route):
        response = route.fetch()
        data = response.json()
        data["timetableVersion"] = "000000000000"
        route.fulfill(response=response, json=data)

    page.route("**/data/presentation-enrollment.json*", stale_presentation)
    page.reload()
    timetable_ready(page)
    page.locator("#personal-mode-button").click()
    expect(page.locator("#personal-wizard-dialog")).to_be_hidden()
    expect(page.locator("#personal-timetable-status")).to_contain_text("学期期間が未設定")
    page.goto(base + "course.html?id=kihon")
    course_ready(page)
    expect(page.locator(".cv-offering-content")).to_have_attribute("aria-busy", "false")
    expect(page.locator(".cv-detail-article")).to_contain_text("到達目標")
    expect(page.locator(".cv-presentation-summary")).to_have_count(0)
    ctx.close()
    print("Passed retry and official eligibility fallback", flush=True)


def check_layout_and_grades(browser, base):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    page.goto(base + "timetable.html?date=2026-11-30&view=day&scope=school")
    timetable_ready(page)
    assert "view=week" in page.url
    expect(page.locator(".timetable-view-switch")).to_be_hidden()
    for width in (320, 390, 760, 1024, 1440, 1920):
        page.set_viewport_size({"width": width, "height": 900})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if width < 760:
            expect(page.locator(".timetable-mobile-day__toggle")).to_have_count(5)
            expect(page.locator(".timetable-mobile-day__toggle").first).to_be_visible()
        if width >= 1024:
            expect(page.locator(".timetable-week-desktop")).to_be_visible()
    page.set_viewport_size({"width": 390, "height": 900})
    expect(page.locator("#school-week-details")).to_be_hidden()
    wednesday = page.locator('[aria-controls="timetable-mobile-day-2026-12-02"]')
    if wednesday.get_attribute("aria-expanded") == "false":
        wednesday.click()
    entry = page.locator("#timetable-mobile-day-2026-12-02 .timetable-mobile-entry").filter(has_text="基本情報1").first
    expect(entry.locator(".timetable-mobile-entry__meta")).to_contain_text("1年 · 721、722")
    page.set_viewport_size({"width": 1440, "height": 900})
    for grade, title, weekday, period in ((2, "PHP2", 3, 3), (3, "ドローン特講[B]", 4, 1)):
        setup_enrollment(page, grade)
        candidate = card(own_slot(page, False, weekday, period), title)
        expect(candidate).to_be_visible()
        expect(candidate.locator(".personal-wizard-card__select")).to_be_enabled()
        page.locator("[data-personal-close]").click()
        expect(page.locator("#personal-wizard-dialog")).to_be_hidden()
    ctx.close()
    print("Passed the five-day layout at 320–1920px and grade 2/3 enrollment", flush=True)


def check_initial_display(browser, base, mobile):
    width = 390 if mobile else 1440
    ctx = browser.new_context(viewport={"width": width, "height": 900}, is_mobile=mobile,
                              has_touch=mobile, timezone_id="Asia/Tokyo")
    page = ctx.new_page()
    page.clock.set_fixed_time(datetime(2026, 12, 2, tzinfo=timezone.utc))
    page.goto(base)
    timetable_ready(page)
    expect(page.locator("#personal-mode-button")).to_have_attribute("aria-pressed", "true")
    primary_nav = page.get_by_role("navigation", name="メインナビゲーション")
    secondary_nav = page.get_by_role("navigation", name="補助ナビゲーション")
    expect(primary_nav.locator("a, button")).to_have_text(["自分の時間割", "授業を探す"])
    school = secondary_nav.get_by_role("button", name="学校全体の時間割", exact=True)
    expect(school).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    expect(page.locator("#personal-wizard-dialog")).to_be_hidden()
    expect(page.get_by_role("button", name="自分の時間割を設定", exact=True)).to_be_enabled()
    expect(page.locator("#timetable-content")).to_contain_text("履修を設定すると、自分の時間割が表示されます。")
    expect(page.locator("#timetable-date-heading")).to_have_text("12月2日（水）" if mobile else "11月30日 – 12月4日")
    expect(page.locator("#today-button")).to_have_text("今日" if mobile else "今週")
    if mobile:
        page.locator("#calendar-button").click()
        expect(page.locator("[data-calendar-today]")).to_have_text("今日へ")
        page.keyboard.press("Escape")

    school.click()
    timetable_ready(page)
    expect(school).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#today-button")).to_have_text("今週")
    page.get_by_role("button", name="前の週", exact=True).click()
    timetable_ready(page)
    expect(page.locator("#timetable-date-heading")).to_contain_text("11月23日")
    page.get_by_role("button", name="今週", exact=True).click()
    timetable_ready(page)
    expect(page.locator("#timetable-date-heading")).to_contain_text("11月30日")
    if mobile:
        expect(page.locator('[aria-controls="timetable-mobile-day-2026-12-02"]')).to_have_attribute("aria-expanded", "true")
        page.locator("#calendar-button").click()
        expect(page.locator("[data-calendar-today]")).to_have_text("今週へ")
        page.keyboard.press("Escape")
    page.locator(".site-name").click()
    timetable_ready(page)
    expect(page.locator("#personal-mode-button")).to_have_attribute("aria-pressed", "true")
    page.goto(base + "courses.html")
    expect(primary_nav.locator("a, button")).to_have_text(["自分の時間割", "授業を探す"])
    secondary_nav.get_by_role("link", name="学校全体の時間割", exact=True).click()
    timetable_ready(page)
    expect(school).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#timetable-date-heading")).to_contain_text("11月30日")
    ctx.close()
    print(f"Passed unconfigured personal landing, device default and school week navigation at {width}px", flush=True)


def check_school_week_density(browser, base):
    ctx = browser.new_context(viewport={"width": 1280, "height": 720})
    page = ctx.new_page()
    page.goto(base + WEEK)
    timetable_ready(page)
    table = page.locator(".timetable-week-desktop .timetable-week-table")
    toggle = page.get_by_role("button", name="学年・教室を表示", exact=True)
    expect(table).to_be_visible()
    expect(table.locator(".timetable-entry")).to_have_count(103)
    expect(table.locator("tbody tr").last).to_contain_text("備考")
    expect(toggle).to_have_attribute("aria-pressed", "false")
    entry = table.locator(".timetable-entry").filter(has_text="基本情報1").first
    expect(entry.locator(".timetable-entry__title")).to_have_css("font-weight", "400")
    standard_height = entry.bounding_box()["height"]
    page.locator("#display-preferences-button").click()
    page.locator('#display-preferences label:has(input[name="density"][value="compact"])').click()
    page.keyboard.press("Escape")
    assert entry.bounding_box()["height"] < standard_height
    assert page.evaluate("document.documentElement.scrollHeight <= innerHeight")
    assert "講師 本多" in entry.get_attribute("title")
    expect(entry.locator(".timetable-entry__facts")).to_have_css("clip-path", "inset(50%)")
    toggle.click()
    expect(toggle).to_have_attribute("aria-pressed", "true")
    facts = entry.locator(".timetable-entry__facts")
    expect(facts).to_have_css("clip-path", "none")
    expect(facts.locator("dd")).to_have_text(["1年", "721、722", "本多"])
    expect(entry).to_have_css("min-height", "0px")
    assert facts.evaluate("element => element.scrollWidth <= element.clientWidth")
    entry.get_by_role("link").click()
    course_ready(page)
    page.locator('[data-course-return="timetable"]').click()
    timetable_ready(page)
    expect(toggle).to_have_attribute("aria-pressed", "true")
    toggle.click()
    expect(table.locator(".timetable-entry")).to_have_count(103)
    assert page.evaluate("document.documentElement.scrollHeight <= innerHeight")
    ctx.close()
    print("Passed school week density, compact fit, course facts and detail return at 1280x720", flush=True)


def check_third_year_enrollment(browser, base, mobile):
    width = 390 if mobile else 1440
    ctx = browser.new_context(viewport={"width": width, "height": 900}, is_mobile=mobile, has_touch=mobile)
    page = ctx.new_page()
    page.goto(base + "?date=2026-12-01&view=day")
    timetable_ready(page)
    setup_enrollment(page, 3)
    expect(page.locator("#personal-grade-filter")).to_have_value("all")
    tuesday = own_slot(page, mobile, 2, 1)
    python = card(tuesday, "Python1")
    pick(python, mobile)
    selected(python)
    pick(card(tuesday, "ゲームデザイン1"), mobile)
    expect(page.locator("#personal-conflict-dialog")).to_contain_text("Python1")
    page.keyboard.press("Escape")
    selected(python)
    for title, day, period in (("PHP2", 3, 3), ("ドローン特講[B]", 4, 1)):
        candidate = card(own_slot(page, mobile, day, period), title)
        pick(candidate, mobile)
        selected(candidate)
    page.locator("#personal-preview-open" if mobile else "#personal-preview-expand").click()
    for title in ("Python1", "PHP2", "ドローン特講[B]"):
        expect(page.locator("#personal-preview-dialog")).to_contain_text(title)
    page.keyboard.press("Escape")
    page.locator("#personal-wizard-next").click()
    page.locator("#personal-wizard-save").click()
    expect(page.locator("#personal-wizard-dialog")).to_be_hidden()
    expect(page.locator("#personal-mode-button")).to_have_attribute("aria-pressed", "true")
    saved = page.evaluate("key => JSON.parse(localStorage.getItem(key))", PROFILE)
    assert saved["grade"] == 3 and len(saved["manualSelectedCourseIds"]) == 3
    page.reload()
    timetable_ready(page)
    expect(page.locator(".timetable-day-schedule .timetable-entry").filter(has_text="Python1")).to_have_count(2)
    page.locator("#next-date-button").click()
    timetable_ready(page)
    expect(page.locator(".timetable-day-schedule .timetable-entry").filter(has_text="PHP2").first).to_be_visible()
    page.locator("#next-date-button").click()
    timetable_ready(page)
    expect(page.locator(".timetable-day-schedule .timetable-entry").filter(has_text="ドローン特講[B]").first).to_be_visible()
    ctx.close()
    print(f"Passed third-year enrollment, conflict and restored timetable at {width}px", flush=True)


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
        check_first_paint(browser, base)
        check_failures(browser, base)
        check_layout_and_grades(browser, base)
        check_school_week_density(browser, base)
        for mobile in (False, True):
            check_initial_display(browser, base, mobile)
            check_third_year_enrollment(browser, base, mobile)
        for width, theme in product((1440, 390), ("light", "dark")):
            check_presentation(browser, base, width, theme, args.screenshots)
        browser.close()
