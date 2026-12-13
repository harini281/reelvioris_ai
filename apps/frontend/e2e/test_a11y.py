"""axe-core scan of every new studio screen in dark and light themes. Needs a running server and axe-core (npm i axe-core)."""
import os, sys
from playwright.sync_api import sync_playwright
U = os.environ.get("BASE_URL", "http://127.0.0.1:8765")
AXE = open(os.environ.get("AXE_JS", "/tmp/node_modules/axe-core/axe.min.js")).read()
bad = []
def scan(pg, tag):
    pg.add_script_tag(content=AXE)
    v = pg.evaluate("async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','best-practice'],resultTypes:['violations']})).violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,t:v.nodes[0].target.join(' '),s:v.nodes[0].failureSummary}))")
    for x in v: bad.append((tag, x))
    print(f"{tag:45s} {'ok' if not v else [x['id'] for x in v]}")

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ("dark", "light"):
        init = f"localStorage.setItem('rf-ui', JSON.stringify({{state:{{theme:'{theme}',sidebarCollapsed:false,readNotifications:[]}},version:1}}))"
        c = b.new_context(viewport={"width": 1280, "height": 860}); c.add_init_script(init); pg = c.new_page()
        for path in ("/app/signin", "/app/signup", "/app/forgot-password", "/app/reset-password?token=x", "/app/verify-email", "/app/legal/terms", "/app/legal/privacy"):
            pg.goto(U + path); pg.wait_for_timeout(900); scan(pg, f"{theme} {path}")
        pg.goto(U + "/app/signup"); pg.wait_for_timeout(700)
        pg.get_by_role("button", name="Create account").click(); pg.wait_for_timeout(300); scan(pg, f"{theme} signup with errors")
        pg.get_by_label("Full name").fill("A11y"); pg.get_by_label("Email", exact=True).fill(f"a11y-{theme}@example.com")
        pg.get_by_label("Password", exact=True).fill("Str0ng-Passphrase!"); pg.get_by_label("Confirm password").fill("Str0ng-Passphrase!")
        pg.get_by_role("checkbox", name=__import__('re').compile("Terms and")).check(); pg.get_by_role("checkbox", name=__import__('re').compile("Privacy Policy")).check()
        pg.get_by_role("button", name="Create account").click(); pg.wait_for_url("**/app/workspace"); pg.wait_for_timeout(1500)
        scan(pg, f"{theme} workspace (empty)")
        pg.evaluate("""async()=>{const t=document.cookie.split('; ').find(c=>c.startsWith('rf_csrf=')).split('=')[1];
          await fetch('/api/v1/projects/a1',{method:'PUT',headers:{'Content-Type':'application/json','X-CSRF-Token':t},body:JSON.stringify({rev:0,data:{id:'a1',title:'Tamil temples',lang:'ta',status:'PUBLISHED',created:Date.now(),scenes:[{name:'Hook',start:0,end:30}]}})})}""")
        pg.reload(); pg.wait_for_timeout(1800); scan(pg, f"{theme} workspace (projects, chart)")
        pg.get_by_role("button", name=__import__('re').compile("^Notifications")).click(); pg.wait_for_timeout(300); scan(pg, f"{theme} notifications open"); pg.keyboard.press("Escape")
        pg.get_by_role("button", name=__import__('re').compile("Account menu")).click(); pg.wait_for_timeout(300); scan(pg, f"{theme} profile menu open"); pg.keyboard.press("Escape")
        pg.get_by_role("button", name="Collapse sidebar").click(); pg.wait_for_timeout(300); scan(pg, f"{theme} sidebar collapsed"); pg.get_by_role("button", name="Expand sidebar").click()
        pg.goto(U + "/app/nowhere"); pg.wait_for_timeout(800); scan(pg, f"{theme} 404")
        m = b.new_context(viewport={"width": 390, "height": 844}, storage_state=c.storage_state()); m.add_init_script(init); mp = m.new_page()
        mp.goto(U + "/app/workspace"); mp.wait_for_timeout(1500); scan(mp, f"{theme} mobile workspace")
        mp.get_by_role("button", name="Open navigation").click(); mp.wait_for_timeout(300); scan(mp, f"{theme} mobile drawer")
    b.close()
for tag, x in bad: print("VIOLATION", tag, x)
sys.exit(1 if bad else 0)
