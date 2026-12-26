"""Exercise the standalone and split coursework readers without network access.

Install Playwright for Python and Chromium, then run python3 test_browser.py.
Set CHROMIUM to use another installed binary. Pass --offline FILE to check a built edition.
This suite uses ephemeral browser storage and never loads the linked external resources.
"""
import argparse
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ORIGIN = "https://course.test/"
STORE = "daftar.courses.saved.v1"
SECTIONS = ("concept", "worked", "lab", "pitfall", "defense")


def ids(page):
    return page.locator("article button.save").evaluate_all("xs => xs.map(x => x.dataset.id)")


def fit(page, case):
    problem = page.evaluate("""() => {
      const w = document.documentElement.clientWidth;
      const bad = [...document.querySelectorAll(
        '#filters label, #filters input, #filters select, button, #rec, #total, article, summary, .levels p'
      )].find(el => {
        const r = el.getBoundingClientRect();
        return r.width && (r.left < -1 || r.right > w + 1);
      });
      return (document.documentElement.scrollWidth > w + 1 || bad)
        ? [w, document.documentElement.scrollWidth, bad?.tagName, bad?.id] : null;
    }""")
    assert not problem, (case, problem)


def check_routes(page, data):
    # Run the actual input handler in the page for each route. Compare to the
    # Python-side catalog rather than deriving the expected result from the UI.
    actual = page.evaluate("""() => {
      const role = document.querySelector('#role');
      return [...role.querySelectorAll('optgroup option')].map(o => {
        role.value = o.value;
        role.dispatchEvent(new Event('input', {bubbles:true}));
        const prefix = o.parentElement.label + ' · ';
        const name = o.text.startsWith(prefix) ? o.text.slice(prefix.length) : o.text;
        const cards = [...document.querySelectorAll('article')];
        const a = [...cards[0].querySelectorAll('details li a')].find(a =>
          a.textContent.startsWith(name + ' ') && a.parentElement.textContent.startsWith(o.parentElement.label + ' '));
        const rec = document.querySelector('#rec');
        return {
          i: Number(o.value), label: name, kind: o.parentElement.label,
          ids: cards.map(c => c.querySelector('.save').dataset.id),
          note: rec.hidden ? '' : rec.textContent, source: a && decodeURI(a.href),
          overflow: document.documentElement.scrollWidth > innerWidth + 1
        };
      });
    }""")
    routes = data["routes"]
    groups = {g["id"]: g for g in data["groups"]}
    assert sorted(x["i"] for x in actual) == list(range(len(routes)))
    for row in actual:
        r = routes[row["i"]]
        group = groups[r["groupId"]]
        assert (row["label"], row["kind"]) == (r["name"], r["kind"]), r
        assert row["ids"][0] == r["fieldId"] and len(row["ids"]) == 3, r
        assert set(row["ids"]) == {f["id"] for f in group["fields"]}, r
        assert all(part in row["note"] for part in (r["name"], r["reason"])), r
        assert row.get("source", "").endswith("/" + r["source"]), r
        assert not row["overflow"], r
    return len(actual)


def check_pages(page, entries, worked):
    seen = []
    while True:
        batch = page.evaluate("""() => [...document.querySelectorAll('article')].map(card => {
          const details = [...card.querySelectorAll('details')];
          const lesson = details.find(d => d.querySelector('summary').textContent.startsWith('Worked lesson'));
          for (const d of details) d.open = true;
          return {
            id: card.querySelector('.save').dataset.id, title: card.querySelector('h2').textContent,
            levels: [...card.querySelectorAll('.levels p')].map(p => p.textContent),
            body: card.textContent, lesson: lesson && [...lesson.querySelectorAll('div p')].map(p => p.textContent),
            links: [...card.querySelectorAll('a')].map(a => [a.getAttribute('href'), a.target, a.rel])
          };
        })""")
        assert batch
        for card in batch:
            key = card["id"]
            seen.append(key)
            f, g = entries[key]
            assert card["title"] == f["name"]
            assert card["levels"] == [f[k] for k in ("foundation", "practice", "research")]
            assert all(text in card["body"] for text in [f["sample"], f["check"], *f["topics"], *g["books"]])
            for label in ("course", "repo", "docs", "related"):
                if label in g:
                    assert g[label]["url"] in [link[0] for link in card["links"]], (key, label)
            for url, target, rel in card["links"]:
                assert url.startswith("https://") and target == "_blank"
                assert {"noopener", "noreferrer"}.issubset(rel.split())
            if key in worked:
                assert card["lesson"] == [worked[key][k] for k in SECTIONS], key
                assert worked[key]["title"] in card["body"]
            else:
                assert card.get("lesson") is None, key
        fit(page, seen[-1])
        nxt = page.locator('#pager [data-step="1"]')
        if not nxt.count() or nxt.is_disabled():
            break
        nxt.click()
    assert seen == list(entries), (len(seen), len(entries))
    previous = page.locator('#pager [data-step="-1"]')
    if previous.count():
        previous.click()
        assert not set(ids(page)).intersection([seen[-1]])


def check_search_and_list(page, data, entries, worked):
    q = page.locator("#q")
    page.locator("#reset").click()
    assert page.locator("#export").is_disabled()
    assert page.locator('#pager [data-step="-1"]').is_disabled()
    q.fill("  mÜLLeR-brockmann   ")
    q.press("Enter")
    assert "Grid Systems in Graphic Design" in page.locator("article").first.text_content()
    q.fill("  BLENDER  mesh construction ")
    assert page.locator("article h2").first.text_content() == "Blender mesh construction"
    q.fill("<b>no matching pathway</b>" * 50)
    assert page.locator(".empty").count() == 1 and not ids(page)
    assert not page.locator("#pager button").count()
    q.fill("")
    page.locator("#labs").click()
    assert page.locator("#labs").get_attribute("aria-pressed") == "true"
    assert page.locator("#total").inner_text().startswith(str(len(worked)) + " ")
    summary = page.locator("details summary").first
    summary.focus()
    summary.press("Enter")
    assert summary.locator("..").get_attribute("open") is not None
    selected = ids(page)[0]
    assert worked[selected]["worked"] in page.locator("article").first.inner_text()
    page.locator("button.save").first.click()
    long_idx, route = max(enumerate(data["routes"]), key=lambda p: len(p[1]["name"]))
    page.locator("#role").select_option(str(long_idx))
    assert page.locator("#labs").get_attribute("aria-pressed") == "false"
    assert route["name"] in page.locator("#rec").inner_text()
    assert ids(page)[0] == route["fieldId"]
    fit(page, "longest assignment")
    second = next(i for i in ids(page) if i != selected)
    page.locator(f'button[data-id="{second}"]').click()
    page.reload()
    page.wait_for_selector("article")
    page.locator("#plan").click()
    assert set(ids(page)) == {selected, second}
    with page.expect_download() as event:
        page.locator("#export").click()
    download = event.value
    assert download.suggested_filename.endswith(".txt")
    text = download.path().read_text(encoding="utf-8")
    assert worked[selected]["worked"] in text
    for key in (selected, second):
        f, g = entries[key]
        for part in [f["name"], f["role"], f["check"], *f["topics"], *g["books"], g["docs"]["url"], g["repo"]["url"]]:
            assert part in text, (key, part)
    download.delete()
    page.locator("article button.save").first.click()
    assert len(ids(page)) == 1
    page.locator("article button.save").first.click()
    assert not ids(page) and page.locator("#export").is_disabled()
    page.locator("#reset").click()
    assert page.locator("#rec").is_hidden()
    # An older catalog, duplicate IDs or corrupt local data must not break load.
    for raw, wanted in (("{broken", []), (json.dumps([second, second, "retired-field"]), [second])):
        page.evaluate("([k,v]) => localStorage.setItem(k,v)", [STORE, raw])
        page.reload()
        page.wait_for_selector("article")
        page.locator("#plan").click()
        assert ids(page) == wanted


def exercise(browser, html, catalog, inline, width):
    data = json.loads(catalog)
    entries = {f["id"]: (f, g) for g in data["groups"] for f in g["fields"]}
    worked = {s["fieldId"]: s for s in data["studios"]}
    context = browser.new_context(viewport={"width": width, "height": 850},
                                  is_mobile=width < 600, has_touch=width < 600,
                                  accept_downloads=True, service_workers="block")
    page = context.new_page()
    errors, requests = [], []

    def route(req):
        url = req.request.url
        requests.append(url)
        if url == ORIGIN:
            req.fulfill(status=200, content_type="text/html; charset=utf-8", body=html)
        elif not inline and url == ORIGIN + "catalog.json":
            req.fulfill(status=200, content_type="application/json; charset=utf-8", body=catalog)
        else:
            errors.append("Unexpected request " + url)
            req.abort()

    context.route("**/*", route)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(5000)
    try:
        page.goto(ORIGIN)
        page.wait_for_selector("article")
        assert page.locator("#total").inner_text().startswith(str(len(entries)) + " ")
        for w in (320, 360, 390, 768, 780, 781, 860, 1024, 1280, 1440, width):
            page.set_viewport_size({"width": w, "height": 850})
            fit(page, w)
        schools = {g["school"] for g in data["groups"]}
        for school in sorted(schools):
            page.locator("#school").select_option(school)
            count = sum(len(g["fields"]) for g in data["groups"] if g["school"] == school)
            assert page.locator("#total").inner_text().startswith(str(count) + " ")
            assert all(entries[key][1]["school"] == school for key in ids(page))
        n = check_routes(page, data)
        page.locator("#reset").click()
        check_pages(page, entries, worked)
        check_search_and_list(page, data, entries, worked)
        assert not errors, errors
        assert (ORIGIN + "catalog.json" in requests) != inline
        print(f"{width}px {'bundled' if inline else 'split'} passed · {len(entries)} pathways, "
              f"{n} assignment routes, {len(worked)} lessons, search, save, reload and export")
    finally:
        context.close()


def main():
    from playwright.sync_api import sync_playwright
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", type=Path)
    parser.add_argument("--chromium", default=os.environ.get("CHROMIUM"))
    opts = parser.parse_args()
    catalog = (ROOT / "catalog.json").read_text(encoding="utf-8")
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    assert html.count("/*CATALOG*/null") == 1
    bundled = (opts.offline.read_text(encoding="utf-8") if opts.offline else
               html.replace("/*CATALOG*/null", json.dumps(json.loads(catalog),
                    ensure_ascii=True, separators=(",", ":")).replace("<", r"\u003c")))
    assert "/*CATALOG*/null" not in bundled
    chromium = opts.chromium
    if not chromium and Path("/usr/bin/chromium").is_file() and Path("/usr/lib/chromium/chromium").is_file():
        chromium = "/usr/bin/chromium"
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chromium, headless=True)
        try:
            print("Testing Chromium", browser.version)
            exercise(browser, html, catalog, False, 1366)
            exercise(browser, bundled, catalog, True, 320)
        finally:
            browser.close()


if __name__ == "__main__":
    main()

