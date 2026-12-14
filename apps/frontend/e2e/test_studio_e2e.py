"""
End-to-end tests for the new studio against a real REELFORGE API (no mocked responses).
Start the server first (see README), with its log written to API_LOG, then:
    python e2e/test_studio_e2e.py
"""
import os, re, sqlite3, sys, time
from playwright.sync_api import sync_playwright, expect

U = os.environ.get("BASE_URL", "http://127.0.0.1:8765")
LOG = os.environ.get("API_LOG", "/tmp/api.log")
DB = os.environ.get("DB_FILE", "/tmp/e2e/db.sqlite")
PW, PW2 = "Str0ng-Passphrase!", "N3w-Passphrase-2026"
results = []

def check(name, cond):
    results.append(("PASS" if cond else "FAIL", name))

def token(kind):
    t = open(LOG).read()
    m = re.findall(kind + r"_token=([A-Za-z0-9_\-]+)", t)
    return m[-1] if m else None

with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    def ctx(w=1280, h=860, **kw):
        c = b.new_context(viewport={"width": w, "height": h}, **kw)
        pg = c.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and not m.text.startswith("Failed to load resource") and errs.append(m.text))  # 400/401 responses are provoked on purpose
        return c, pg

    A, a = ctx()
    # Protected route redirects with next
    a.goto(U + "/app/workspace")
    expect(a.get_by_role("heading", name="Welcome back")).to_be_visible()
    check("protected route redirects to sign in with next", "/app/signin?next=%2Fworkspace" in a.url)

    # Sign up
    a.get_by_role("link", name="Create an account").click()
    a.get_by_label("Full name").fill("Harini Ravichandran")
    a.get_by_label("Email", exact=True).fill("e2e@example.com")
    a.get_by_label("Password", exact=True).fill(PW)
    a.get_by_label("Confirm password").fill(PW)
    check("marketing consent not preselected", not a.get_by_role("checkbox", name=re.compile("product news")).is_checked())
    a.get_by_role("checkbox", name=re.compile("Terms and Conditions")).check()
    a.get_by_role("checkbox", name=re.compile("Privacy Policy")).check()
    a.get_by_role("button", name="Create account").click()
    expect(a.get_by_role("heading", name="Overview")).to_be_visible(timeout=8000)
    check("sign up lands on the overview", a.url.endswith("/app/workspace"))
    check("unverified email warning shown", a.get_by_text("Verify your email").first.is_visible())
    check("empty state for a new account", a.get_by_text("No projects yet").is_visible())

    # Session persistence
    a.reload()
    expect(a.get_by_role("heading", name="Overview")).to_be_visible()
    check("session survives reload", True)

    # Email verification link from the real mailer output
    tok = token("verify")
    check("verification email issued", bool(tok))
    a.goto(U + f"/app/verify-email?token={tok}")
    expect(a.get_by_role("heading", name="Email verified")).to_be_visible()
    check("token removed from the address bar", "token=" not in a.url)
    a.goto(U + f"/app/verify-email?token={tok}")
    expect(a.get_by_role("heading", name="This link did not work")).to_be_visible()
    check("verification link is single use", True)
    a.goto(U + "/app/workspace")
    a.wait_for_timeout(800)
    check("warning gone after verification", a.get_by_text("Verify your email").count() == 0)

    # Real projects appear (created through the real API)
    a.evaluate("""async()=>{const t=document.cookie.split('; ').find(c=>c.startsWith('rf_csrf=')).split('=')[1];
      await fetch('/api/v1/projects/e2e1',{method:'PUT',headers:{'Content-Type':'application/json','X-CSRF-Token':t},
      body:JSON.stringify({rev:0,data:{id:'e2e1',title:'Sinhala history facts',lang:'si',status:'READY_FOR_REVIEW',created:Date.now(),scenes:[{name:'Hook',start:0,end:45}]}})})}""")
    a.reload()
    expect(a.get_by_text("Sinhala history facts")).to_be_visible()
    check("project from the API listed with language and length", a.get_by_text(re.compile(r"Sinhala · 45s")).is_visible())
    check("edit link opens the new video editor for that project", a.get_by_role("link", name=re.compile("in the video editor")).get_attribute("href") == "/app/projects/e2e1/editor")

    # The classic studio shares the same session and opens the right project
    a.goto(U + "/?project=e2e1#editor")
    a.wait_for_timeout(2500)
    check("classic studio sees the same signed in user", "e2e@example.com" in a.content())
    check("classic studio opens the linked project", a.locator("select").first.evaluate("s=>s.options[s.selectedIndex].text").startswith("Sinhala history facts"))

    # Theme persists
    a.goto(U + "/app/workspace")
    a.get_by_role("button", name="Change theme").click()
    a.get_by_role("menuitemradio", name="Light").click()
    a.reload(); a.wait_for_timeout(600)
    check("theme remembered after reload", a.evaluate("document.documentElement.dataset.theme") == "light")

    # Sign out, then wrong password gives the generic message
    a.get_by_role("button", name=re.compile("Account menu")).click()
    a.get_by_role("menuitem", name="Sign out").click()
    expect(a.get_by_role("heading", name="Welcome back")).to_be_visible()
    a.goto(U + "/app/workspace")
    expect(a.get_by_role("heading", name="Welcome back")).to_be_visible()
    check("signed out session no longer opens the studio", True)
    a.get_by_label("Email", exact=True).fill("e2e@example.com")
    a.get_by_label("Password", exact=True).fill("Wrong-Password-1")
    a.get_by_role("button", name=re.compile("Sign in")).click()
    expect(a.get_by_role("alert")).to_be_visible()
    check("wrong password shows a generic error", "incorrect" in a.get_by_role("alert").inner_text().lower())

    # Sign in on device B
    B, bp = ctx()
    bp.goto(U + "/app/signin")
    bp.get_by_label("Email", exact=True).fill("e2e@example.com")
    bp.get_by_label("Password", exact=True).fill(PW)
    bp.get_by_role("button", name=re.compile("Sign in")).click()
    expect(bp.get_by_role("heading", name="Overview")).to_be_visible()
    check("sign in works", True)

    # Password reset revokes device B
    a.goto(U + "/app/forgot-password")
    a.get_by_label("Email", exact=True).fill("e2e@example.com")
    a.get_by_role("button", name="Send reset link").click()
    expect(a.get_by_role("heading", name="Check your email")).to_be_visible()
    rt = token("reset")
    a.goto(U + f"/app/reset-password?token={rt}")
    a.get_by_label("New password", exact=True).fill(PW2)
    a.get_by_label("Confirm new password").fill(PW2)
    a.get_by_role("button", name="Save new password").click()
    expect(a.get_by_text("Password changed")).to_be_visible()
    check("reset password returns to sign in", "/app/signin" in a.url)
    bp.reload()
    expect(bp.get_by_role("heading", name="Welcome back")).to_be_visible()
    check("other devices signed out after reset", True)
    a.get_by_label("Email", exact=True).fill("e2e@example.com")
    a.get_by_label("Password", exact=True).fill(PW2)
    a.get_by_label("Keep me signed in").check()
    a.get_by_role("button", name=re.compile("Sign in")).click()
    expect(a.get_by_role("heading", name="Overview")).to_be_visible()
    check("sign in with the new password", True)
    persistent = [c for c in A.cookies() if c["name"] == "rf_session"]
    check("remember me sets a persistent httpOnly cookie", bool(persistent) and persistent[0]["expires"] > time.time() + 20 * 86400 and persistent[0]["httpOnly"])

    # Policy update requires re-acceptance
    con = sqlite3.connect(DB)
    con.execute("DELETE FROM legal_acceptances WHERE document_id IN (SELECT id FROM legal_documents WHERE kind='terms')")
    con.commit(); con.close()
    a.goto(U + "/app/workspace")
    expect(a.get_by_role("heading", name="We updated our policies")).to_be_visible()
    check("updated terms must be accepted first", "/app/reaccept" in a.url)
    a.get_by_role("button", name="Continue").click()
    expect(a.get_by_role("alert")).to_be_visible()
    a.get_by_role("checkbox", name=re.compile("updated Terms")).check()
    a.get_by_role("button", name="Continue").click()
    expect(a.get_by_role("heading", name="Overview")).to_be_visible()
    check("accepting returns to the studio", a.url.endswith("/app/workspace"))

    # Legal pages and owner placeholders
    a.goto(U + "/app/legal/terms")
    expect(a.get_by_role("heading", name=re.compile("Terms", re.I)).first).to_be_visible()
    check("terms load from the API with contents list", a.get_by_role("navigation", name="On this page").locator("a").count() >= 10)
    check("owner placeholders highlighted, not filled", a.locator("mark").count() > 0 and "Owner to complete" in a.locator("mark").first.inner_text())

    # Keyboard: skip link and mobile drawer focus trap
    M, m = ctx(390, 844, storage_state=A.storage_state())
    m.goto(U + "/app/workspace")
    expect(m.get_by_role("heading", name="Overview")).to_be_visible()
    m.keyboard.press("Tab")
    check("skip link is the first focus stop", m.evaluate("document.activeElement.textContent") == "Skip to content")
    m.get_by_role("button", name="Open navigation").click()
    dlg = m.get_by_role("dialog", name="Navigation")
    expect(dlg).to_be_visible()
    for _ in range(25): m.keyboard.press("Tab")
    check("focus stays inside the open drawer", m.evaluate("!!document.activeElement.closest('[role=dialog]')"))
    m.keyboard.press("Escape")
    check("Escape closes the drawer", dlg.count() == 0)
    check("bottom tabs on mobile", m.get_by_role("navigation", name="Quick navigation").is_visible())

    # Unknown route inside the app
    a.goto(U + "/app/nope")
    expect(a.get_by_role("heading", name="This page does not exist")).to_be_visible()
    check("unknown pages show a 404 inside the shell", True)

    check("no page errors", not errs)
    b.close()

for s, n in results: print(s, " ", n)
if errs: print("ERRORS", errs[:5])
fails = [n for s, n in results if s == "FAIL"]
print(f"{len(results) - len(fails)} passed, {len(fails)} failed")
sys.exit(1 if fails else 0)
