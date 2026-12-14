"""axe scans and overflow checks for the Phase 3 screens (create, projects, storyboard, editor, dialogs)."""
import os, re, sys
from playwright.sync_api import sync_playwright
U = os.environ.get("BASE_URL", "http://127.0.0.1:8765")
AXE = open(os.environ.get("AXE_JS", "/tmp/node_modules/axe-core/axe.min.js")).read()
bad, over = [], []
def scan(pg, tag):
    pg.add_script_tag(content=AXE)
    v = pg.evaluate("async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','best-practice'],resultTypes:['violations']})).violations.map(v=>({id:v.id,n:v.nodes.length,t:v.nodes[0].target.join(' '),s:v.nodes[0].failureSummary.slice(0,200)}))")
    bad.extend((tag, x) for x in v)
    print(f"{tag:42s} {'ok' if not v else [x['id'] for x in v]}")

with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(viewport={"width": 1280, "height": 860}); pg = c.new_page()
    pg.goto(U + "/app/signup")
    pg.get_by_label("Full name").fill("A11y"); pg.get_by_label("Email", exact=True).fill("a11yp3@example.com")
    pg.get_by_label("Password", exact=True).fill("Str0ng-Passphrase!"); pg.get_by_label("Confirm password").fill("Str0ng-Passphrase!")
    pg.get_by_role("checkbox", name=re.compile("Terms and")).check(); pg.get_by_role("checkbox", name=re.compile("Privacy Policy")).check()
    pg.get_by_role("button", name="Create account").click(); pg.wait_for_url("**/workspace")
    for lang, idea in (("si", "ශ්‍රී ලංකාවේ අභිරහස් ස්ථාන"), ("en", "Three strange facts about octopus hearts")):
        pg.goto(U + "/app/create"); pg.get_by_label("Your idea").fill(idea); pg.get_by_role("button", name="Create template draft").click(); pg.wait_for_url("**/storyboard")
    pid = pg.url.split("/projects/")[1].split("/")[0]
    pg.wait_for_timeout(1500)
    pg.get_by_role("navigation", name="Project sections").get_by_role("link", name="Video editor").click(); pg.wait_for_timeout(500)
    pg.get_by_role("button", name="Render MP4").click()
    pg.wait_for_selector("video", timeout=240000); pg.wait_for_timeout(800)
    st = c.storage_state()
    for theme in ("dark", "light"):
        init = f"localStorage.setItem('rf-ui', JSON.stringify({{state:{{theme:'{theme}',sidebarCollapsed:false,readNotifications:[],lastProject:null,projectsView:'grid'}},version:1}}))"
        x = b.new_context(viewport={"width": 1280, "height": 860}, storage_state=st); x.add_init_script(init); q = x.new_page()
        q.goto(U + "/app/create"); q.wait_for_timeout(900); scan(q, f"{theme} create")
        q.get_by_label("Your idea").fill("கடலின் மர்மங்கள்"); q.get_by_text("Sound and subtitles").click(); q.wait_for_timeout(200); scan(q, f"{theme} create filled")
        q.goto(U + "/app/projects"); q.wait_for_timeout(1200); scan(q, f"{theme} projects grid")
        q.get_by_role("button", name=re.compile("^Actions for")).first.click(); q.wait_for_timeout(200); scan(q, f"{theme} project menu"); q.keyboard.press("Escape")
        q.get_by_role("button", name=re.compile("^Actions for")).first.click(); q.get_by_role("menuitem", name="Rename").click(); q.wait_for_timeout(200); scan(q, f"{theme} rename dialog"); q.keyboard.press("Escape")
        q.get_by_role("button", name=re.compile("^Actions for")).first.click(); q.get_by_role("menuitem", name="Delete").click(); q.wait_for_timeout(200); scan(q, f"{theme} delete dialog"); q.keyboard.press("Escape")
        q.get_by_role("button", name="List layout").click(); q.wait_for_timeout(300); scan(q, f"{theme} projects list"); q.get_by_role("button", name="Grid layout").click()
        q.get_by_role("searchbox").fill("zzz"); q.wait_for_timeout(200); scan(q, f"{theme} projects no match")
        q.goto(U + f"/app/projects/{pid}/storyboard"); q.wait_for_timeout(1500); scan(q, f"{theme} storyboard")
        q.get_by_role("button", name=re.compile("^Remove ")).first.click(); q.wait_for_timeout(300); scan(q, f"{theme} storyboard with undo toast")
        q.goto(U + f"/app/projects/{pid}/editor"); q.wait_for_timeout(2000); scan(q, f"{theme} editor with render")
        x.close()
    # Conflict dialog
    q = b.new_context(viewport={"width": 1280, "height": 860}, storage_state=st).new_page()
    q.goto(U + f"/app/projects/{pid}/storyboard"); q.wait_for_timeout(1500)
    q.evaluate("""async(pid)=>{const t=document.cookie.split('; ').find(c=>c.startsWith('rf_csrf=')).split('=')[1];const l=await (await fetch('/api/v1/projects')).json();const s=l.find(x=>x.id===pid);
      await fetch('/api/v1/projects/'+pid,{method:'PUT',headers:{'Content-Type':'application/json','X-CSRF-Token':t},body:JSON.stringify({data:{...s.data,title:'Other'},rev:s.rev})})}""", pid)
    q.get_by_label("Video title").fill("Mine"); q.wait_for_selector("role=dialog", timeout=8000); scan(q, "conflict dialog")
    # Overflow at every width
    for w in (320, 390, 768, 1024, 1440):
        y = b.new_context(viewport={"width": w, "height": 900}, storage_state=st); r = y.new_page()
        for path in ("/app/create", "/app/projects", f"/app/projects/{pid}/storyboard", f"/app/projects/{pid}/editor"):
            r.goto(U + path); r.wait_for_timeout(1300)
            sw = r.evaluate("document.documentElement.scrollWidth")
            if sw > w: over.append((w, path, sw)); print("OVERFLOW", w, path, sw)
        y.close()
    b.close()
for t, x in bad: print("VIOLATION", t, x)
print(f"{len(bad)} violations, {len(over)} overflows")
sys.exit(1 if bad or over else 0)
