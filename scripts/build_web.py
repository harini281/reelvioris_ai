"""Copy the current Terms and Privacy Policy into apps/web/index.html, so the pages and
the server always show the same versions. Run after editing anything in /legal:

    python scripts/build_web.py
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
TAG = '<script type="application/json" id="legal-data">'


def legal_json() -> str:
    out = {}
    for kind in ("terms", "privacy"):
        text = (ROOT / "legal" / f"{kind}.md").read_text(encoding="utf-8")
        m = re.match(r"^---\n(.*?)\n---\n", text, re.S)
        meta = dict((k.strip(), v.strip()) for k, v in (l.split(":", 1) for l in m.group(1).splitlines() if ":" in l))
        out[kind] = {"version": meta["version"], "md": text[m.end():]}
    return json.dumps(out, ensure_ascii=False).replace("</", "<\\/")


def build(path: pathlib.Path):
    html = path.read_text(encoding="utf-8")
    i = html.index(TAG) + len(TAG)
    j = html.index("</script>", i)
    path.write_text(html[:i] + legal_json() + html[j:], encoding="utf-8")
    print("updated", path)


if __name__ == "__main__":
    targets = [pathlib.Path(p) for p in sys.argv[1:]] or [ROOT / "apps" / "web" / "index.html"]
    for t in targets:
        build(t)
