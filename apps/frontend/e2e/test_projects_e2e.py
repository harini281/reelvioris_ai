"""
Phase 3 end to end: AI Studio, My projects, Storyboard and Video editor against a real API,
including a real FFmpeg render, an edit conflict from another device, and the classic studio
reading the same project. Start the server first (see README).
"""
import json, os, re, subprocess, sys, time
from playwright.sync_api import sync_playwright, expect

U = os.environ.get("BASE_URL", "http://127.0.0.1:8765")
LOG = os.environ.get("API_LOG", "/tmp/api.log")
PW = "Str0ng-Passphrase!"
results = []
def check(name, cond): results.append(("PASS" if cond else "FAIL", name))

def api(pg, method, path, body=None):
    return pg.evaluate("""async([m,p,b])=>{const t=(document.cookie.split('; ').find(c=>c.startsWith('rf_csrf='))||'=').split('=')[1];
      const r=await fetch(p,{method:m,headers:{'Content-Type':'application/json','X-CSRF-Token':t},body:b?JSON.stringify(b):undefined});return {s:r.status,j:await r.json()}}""", [method, path, body])

def saved(pg, timeout=8000):
    expect(pg.get_by_role("status").filter(has_text="Saved to your account")).to_be_visible(timeout=timeout)

with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    c = b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    pg = c.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and not m.text.startswith("Failed to load resource") and errs.append(m.text))

    pg.goto(U + "/app/signup")
    pg.get_by_label("Full name").fill("Harini"); pg.get_by_label("Email", exact=True).fill("p3e2e@example.com")
    pg.get_by_label("Password", exact=True).fill(PW); pg.get_by_label("Confirm password").fill(PW)
    pg.get_by_role("checkbox", name=re.compile("Terms and")).check(); pg.get_by_role("checkbox", name=re.compile("Privacy Policy")).check()
    pg.get_by_role("button", name="Create account").click(); pg.wait_for_url("**/app/workspace")

    # AI Studio
    pg.get_by_role("navigation", name="Main").get_by_role("link", name="AI Studio").click()
    expect(pg.get_by_role("heading", name="AI Studio")).to_be_visible()
    check("Claude option disabled with the reason when not configured", pg.get_by_role("radio", name=re.compile("Write with Claude")).is_disabled() and pg.get_by_text(re.compile("ANTHROPIC_API_KEY")).first.is_visible())
    pg.get_by_label("Your idea").fill("கடலின் மர்மங்கள் மூன்று")
    check("language follows Tamil input", pg.get_by_role("radio", name=re.compile("Tamil")).is_checked())
    pg.get_by_text("30 sec", exact=True).click()
    check("scene plan reflects the idea", pg.get_by_role("complementary", name="Plan").get_by_role("listitem").count() == 5)
    pg.get_by_role("button", name="Create template draft").click()
    pg.wait_for_url(re.compile(r"/app/projects/p[a-z0-9]+/storyboard$"))
    pid = pg.url.split("/projects/")[1].split("/")[0]
    expect(pg.get_by_text(re.compile(r"scenes have placeholder facts"))).to_be_visible()
    check("template draft is labelled with its placeholders", pg.get_by_text("Placeholder", exact=True).count() == 3)
    server = api(pg, "GET", "/api/v1/projects")["j"]
    check("project saved to the account in the classic format", server[0]["id"] == pid and server[0]["data"]["lang"] == "ta" and server[0]["data"]["status"] == "CREATED" and server[0]["data"]["dur"] == 30)

    # Storyboard edits autosave
    fact = "ஆக்டோபஸுக்கு மூன்று இதயங்கள் உள்ளன."
    pg.get_by_label("Narration").nth(1).fill(fact)
    expect(pg.get_by_role("status").filter(has_text=re.compile("Unsaved|Saving"))).to_be_visible()
    saved(pg)
    check("edit saved to the server", api(pg, "GET", "/api/v1/projects")["j"][0]["data"]["scenes"][1]["narration"] == fact)
    pg.reload(); expect(pg.get_by_label("Narration").nth(1)).to_have_value(fact)
    check("edit survives reload", True)
    check("placeholder badge cleared for the edited scene", pg.get_by_text("Placeholder", exact=True).count() == 2)

    # Reorder, lengths, add and remove with undo
    first = pg.locator("ol[aria-label=Scenes] > li").nth(1).locator("h3").inner_text()
    pg.get_by_role("button", name=re.compile(r"^Move .* down$")).nth(1).click()
    check("move down reorders scenes", pg.locator("ol[aria-label=Scenes] > li").nth(2).locator("h3").inner_text().startswith(first.split("\n")[0]))
    pg.get_by_label("Seconds").first.fill("6")
    check("lengths retime following scenes", pg.locator("ol[aria-label=Scenes] > li").nth(1).get_by_text(re.compile(r"^0:06 to")).is_visible())
    n = pg.locator("ol[aria-label=Scenes] > li").count()
    pg.get_by_role("button", name="Add scene").first.click()
    check("add scene", pg.locator("ol[aria-label=Scenes] > li").count() == n + 1)
    pg.get_by_role("button", name=re.compile(r"^Remove ")).nth(n - 1).click()
    check("remove scene", pg.locator("ol[aria-label=Scenes] > li").count() == n)
    pg.get_by_role("button", name="Undo").click()
    check("undo restores the removed scene", pg.locator("ol[aria-label=Scenes] > li").count() == n + 1)
    pg.get_by_role("button", name=re.compile(r"^Remove ")).nth(n - 1).click()

    # Versions and SRT
    pg.get_by_role("button", name="Save as version 1").click()
    pg.get_by_label("Narration").first.fill("ஒரு மாற்றம்.")
    pg.get_by_role("button", name="Restore version 1").click()
    check("restore brings back the saved script", pg.get_by_label("Narration").first.input_value() != "ஒரு மாற்றம்.")
    check("current draft kept as a version on restore", pg.get_by_role("button", name="Restore version 2").is_visible())
    with pg.expect_download() as dl:
        pg.get_by_role("button", name="Export SRT").first.click()
    srt = open(dl.value.path(), encoding="utf-8").read()
    check("SRT export has timed Tamil cues", srt.startswith("1\n00:00:00,000 --> ") and fact.split()[0] in srt)
    pg.get_by_label("Video title").fill("கடலின் மர்மங்கள்: மூன்று உண்மைகள்")
    saved(pg)
    check("breadcrumb shows the project title", pg.get_by_role("navigation", name="Breadcrumb").get_by_text("கடலின் மர்மங்கள்: மூன்று உண்மைகள்").is_visible())

    # Video editor
    pg.get_by_role("navigation", name="Project sections").get_by_role("link", name="Video editor").click()
    pg.get_by_role("button", name=re.compile(r"Hook|தொடக்கம்|உண்மை 1")).nth(1).click()
    pg.get_by_label("Transition in").select_option("Fade")
    pg.get_by_text("Centre", exact=True).click()
    pg.get_by_label("Background music").select_option("suspense")
    saved(pg)
    data = api(pg, "GET", "/api/v1/projects")["j"][0]["data"]
    check("editor settings saved in the shared format", data["subPos"] == "mid" and data["music"] == "suspense" and any(s.get("trans") == "Fade" for s in data["scenes"]))
    pg.get_by_role("button", name="Render MP4").click()
    expect(pg.get_by_role("progressbar", name="Render progress")).to_be_visible(timeout=10000)
    seen = set(); t = time.time()
    while time.time() - t < 240 and not pg.locator("video").count():
        try: seen.add(pg.get_by_role("progressbar", name="Render progress").get_attribute("aria-valuenow", timeout=500))
        except Exception: pass
        pg.wait_for_timeout(700)
    check(f"real progress reported ({len(seen)} values)", len(seen) >= 3)
    expect(pg.get_by_role("status").filter(has_text="Your MP4 is ready")).to_be_visible(timeout=5000)
    pg.wait_for_timeout(1200)
    meta = pg.evaluate("(()=>{const v=document.querySelector('video');return {w:v.videoWidth,h:v.videoHeight,d:v.duration}})()")
    scene_total = api(pg, "GET", "/api/v1/projects")["j"][0]["data"]["scenes"][-1]["end"]
    check(f"rendered MP4 plays in the browser, length matches the scenes {meta}", meta["w"] == 1080 and meta["h"] == 1920 and abs(meta["d"] - scene_total) < 0.5)
    with pg.expect_download() as dl:
        pg.get_by_role("link", name="Download MP4").click()
    path = dl.value.path()
    probe = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name", "-of", "json", path], capture_output=True, text=True).stdout)
    check("downloaded file is H.264 with AAC", sorted(s["codec_name"] for s in probe["streams"]) == ["aac", "h264"])
    pg.get_by_role("button", name="Render again").click()
    expect(pg.get_by_text(re.compile("Nothing changed since the last render"))).to_be_visible()
    check("unchanged project reuses the render", True)

    # Conflict with another device
    cur = api(pg, "GET", "/api/v1/projects")["j"][0]
    other = dict(cur["data"]); other["title"] = "Changed on my phone"
    r = api(pg, "PUT", f"/api/v1/projects/{pid}", {"data": other, "rev": cur["rev"]})
    check("other device saved", r["s"] == 200)
    pg.get_by_role("navigation", name="Project sections").get_by_role("link", name="Storyboard").click()
    pg.get_by_label("Video title").fill("Mine from the laptop")
    dlg = pg.get_by_role("dialog", name="This project changed somewhere else")
    expect(dlg).to_be_visible(timeout=8000)
    check("conflict detected instead of overwriting", api(pg, "GET", "/api/v1/projects")["j"][0]["data"]["title"] == "Changed on my phone")
    dlg.get_by_role("button", name="Keep my changes").click()
    saved(pg)
    check("keeping my changes saves them on top", api(pg, "GET", "/api/v1/projects")["j"][0]["data"]["title"] == "Mine from the laptop")

    # Classic studio sees the same project and edits
    pg.goto(U + f"/?project={pid}#editor"); pg.wait_for_timeout(2500)
    check("classic studio opens the project edited in the new studio", "Mine from the laptop" in pg.locator("#pick").evaluate("s=>s.options[s.selectedIndex].text"))
    check("classic studio sees the new transition", pg.locator("#etr").count() == 1)

    # My projects
    pg.goto(U + "/app/projects")
    card = pg.get_by_role("article").filter(has_text="Mine from the laptop")
    expect(card).to_be_visible()
    card.get_by_role("button", name=re.compile("^Actions for")).click()
    pg.get_by_role("menuitem", name="Duplicate").click()
    expect(pg.get_by_role("link", name="Mine from the laptop (copy)")).to_be_visible()
    check("duplicate", True)
    pg.get_by_role("searchbox", name="Search projects").fill("copy")
    check("search filters", pg.get_by_role("article").count() == 1)
    pg.get_by_role("searchbox", name="Search projects").fill("")
    pg.get_by_role("article").filter(has_text="(copy)").get_by_role("button", name=re.compile("^Actions for")).click()
    pg.get_by_role("menuitem", name="Rename").click()
    pg.get_by_label("Title").fill("Ocean copy renamed"); pg.get_by_role("button", name="Save").click()
    expect(pg.get_by_role("link", name="Ocean copy renamed")).to_be_visible()
    check("rename", True)
    pg.get_by_role("article").filter(has_text="Ocean copy renamed").get_by_role("button", name=re.compile("^Actions for")).click()
    pg.get_by_role("menuitem", name="Delete").click()
    pg.get_by_role("dialog").get_by_role("button", name="Delete").click()
    expect(pg.get_by_role("link", name="Ocean copy renamed")).to_have_count(0)
    check("delete removes it from the server", len(api(pg, "GET", "/api/v1/projects")["j"]) == 1)
    pg.get_by_role("button", name="Undo").click()
    expect(pg.get_by_role("link", name="Ocean copy renamed")).to_be_visible()
    check("undo restores it", len(api(pg, "GET", "/api/v1/projects")["j"]) == 2)
    pg.get_by_role("button", name="List layout").click()
    check("list layout", pg.get_by_role("table").is_visible())

    # Storyboard and Video editor nav go to the last project
    pg.get_by_role("navigation", name="Main").get_by_role("link", name="Video editor").click()
    pg.wait_for_url(re.compile(r"/projects/p[a-z0-9]+/editor$"))
    check("nav opens the last project", True)
    pg.goto(U + "/app/projects/pdoesnotexist/storyboard")
    expect(pg.get_by_text("This project is not in your account")).to_be_visible()
    check("missing project handled", True)

    check("no page errors", not errs)
    b.close()

for s, n in results: print(s, " ", n)
if errs: print("ERRORS", errs[:5])
fails = [n for s, n in results if s == "FAIL"]
print(f"{len(results) - len(fails)} passed, {len(fails)} failed")
sys.exit(1 if fails else 0)
