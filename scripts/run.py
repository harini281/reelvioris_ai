"""Load .env, start the REELFORGE AI server and open the browser."""
import os
import pathlib
import re
import sys
import threading
import webbrowser

ROOT = pathlib.Path(__file__).resolve().parents[1]
for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines():
    m = re.match(r"^\s*([A-Z_][A-Z0-9_]*)=(.*)$", line)
    if m:
        value = re.sub(r"\s+#.*$", "", m.group(2)).strip()
        os.environ.setdefault(m.group(1), value)

port = int(os.environ.get("PORT", "8000"))
os.environ.setdefault("PUBLIC_BASE_URL", f"http://localhost:{port}")
os.chdir(ROOT / "apps" / "api")
sys.path.insert(0, str(ROOT / "apps" / "api"))

import uvicorn  # noqa: E402

url = os.environ["PUBLIC_BASE_URL"]
print(f"\n  REELFORGE AI is starting at {url}\n  Verification and reset links appear in this window.\n  Press Ctrl+C to stop.\n")
if "--no-browser" not in sys.argv:
    threading.Timer(2.5, lambda: webbrowser.open(url)).start()
uvicorn.run("app.main:app", host="127.0.0.1", port=port)
