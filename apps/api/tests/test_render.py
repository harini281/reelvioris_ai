import json
import os
import subprocess
import time

from sqlalchemy import create_engine

from .conftest import PW


def project(pid="r1", lang="si", secs=(1, 1), **kw):
    scenes, t = [], 0
    names = ["Hook"] + [f"Fact {i}" for i in range(1, len(secs) - 1)] + ["Ending"]
    texts = {"si": "බොහෝ දෙනා මෙය අහලාවත් නැහැ.", "ta": "இது இன்றும் நிபுணர்களைக் குழப்புகிறது.", "en": "Most people have never heard this one."}
    for name, s in zip(names, secs):
        scenes.append({"name": name, "start": t, "end": t + s, "narration": texts[lang], "visual": "x", "trans": "Fade" if t else "Cut"})
        t += s
    return {"id": pid, "title": "Render test", "lang": lang, "style": "mystery", "scenes": scenes, **kw}


def wait(api, job_id, timeout=90):
    end = time.time() + timeout
    while time.time() < end:
        j = api.get(f"/api/v1/render-jobs/{job_id}").json()
        if j["status"] in ("done", "failed", "cancelled"):
            return j
        time.sleep(0.3)
    raise AssertionError("render did not finish")


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height", "-show_entries", "format=duration",
                          "-of", "json", path], capture_output=True, text=True).stdout
    return json.loads(out)


def test_migrations_build_the_full_schema(tmp_path):
    from alembic.autogenerate import compare_metadata
    from alembic.migration import MigrationContext
    from app import migrate
    from app.db import Base
    url = f"sqlite:///{tmp_path}/m.db"
    eng = create_engine(url)
    migrate.upgrade(url, eng)
    with eng.connect() as c:
        diff = compare_metadata(MigrationContext.configure(c, opts={"render_as_batch": True}), Base.metadata)
    assert diff == [], diff


def test_existing_create_all_database_is_adopted(tmp_path):
    from sqlalchemy import inspect
    from app import migrate
    from app.db import Base
    url = f"sqlite:///{tmp_path}/old.db"
    eng = create_engine(url)
    Base.metadata.create_all(eng)
    migrate.upgrade(url, eng)  # must not try to create existing tables
    assert "alembic_version" in inspect(eng).get_table_names()


def test_render_requires_saved_project(api):
    api.register()
    r = api.post("/api/v1/projects/nope/render")
    assert r.status_code == 404 and r.json()["detail"]["code"] == "project_not_saved"


def test_render_produces_real_vertical_mp4(api):
    api.register()
    api.put("/api/v1/projects/r1", {"data": project(), "rev": 0})
    r = api.post("/api/v1/projects/r1/render")
    assert r.status_code == 202 and r.json()["status"] in ("queued", "rendering")
    j = wait(api, r.json()["id"])
    assert j["status"] == "done", j
    assert j["progress"] == 1.0 and j["duration_s"] == 2 and j["video_url"]
    v = api.get(j["video_url"])
    assert v.status_code == 200 and v.headers["content-type"] == "video/mp4"
    from app.db import SessionLocal
    from app.models import RenderJob
    with SessionLocal() as db:
        path = db.get(RenderJob, j["id"]).output_path
    info = probe(path)
    kinds = {s["codec_type"]: s for s in info["streams"]}
    assert kinds["video"]["width"] == 1080 and kinds["video"]["height"] == 1920 and "audio" in kinds
    assert abs(float(info["format"]["duration"]) - 2.0) < 0.15
    assert any("not a licensed track" in n for n in j["notes"])  # honest about generated music
    again = api.post("/api/v1/projects/r1/render").json()
    assert again["id"] == j["id"]  # unchanged project reuses the finished render
    d = api.get(j["video_url"] + "?download=true")
    assert "attachment" in d.headers["content-disposition"]


def test_renders_are_private(api):
    api.register()
    api.put("/api/v1/projects/r1", {"data": project(lang="ta"), "rev": 0})
    j = wait(api, api.post("/api/v1/projects/r1/render").json()["id"])
    assert j["status"] == "done", j
    api.post("/api/v1/auth/logout")
    api.register(email="other@example.com")
    assert api.get(f"/api/v1/render-jobs/{j['id']}").status_code == 404
    assert api.get(f"/api/v1/render-jobs/{j['id']}/video").status_code == 404


def test_cancel_and_busy(api):
    api.register()
    api.put("/api/v1/projects/long", {"data": project(pid="long", lang="en", secs=(6, 6, 6)), "rev": 0})
    api.put("/api/v1/projects/r2", {"data": project(pid="r2", lang="en"), "rev": 0})
    j = api.post("/api/v1/projects/long/render").json()
    busy = api.post("/api/v1/projects/r2/render")
    assert busy.status_code == 409 and busy.json()["detail"]["code"] == "render_busy"
    time.sleep(1.5)
    assert api.post(f"/api/v1/render-jobs/{j['id']}/cancel").status_code == 200
    assert wait(api, j["id"])["status"] == "cancelled"


def test_invalid_project_is_rejected(api):
    api.register()
    api.put("/api/v1/projects/e1", {"data": {"id": "e1", "scenes": []}, "rev": 0})
    r = api.post("/api/v1/projects/e1/render")
    assert r.status_code == 422 and r.json()["detail"]["code"] == "not_renderable"


def test_upload_uses_the_rendered_file(verified, google):
    from .test_oauth_publishing import connect
    connect(verified)
    verified.put("/api/v1/projects/r1", {"data": project(lang="en"), "rev": 0})
    j = wait(verified, verified.post("/api/v1/projects/r1/render").json()["id"])
    aid = verified.get("/api/v1/connections").json()[0]["id"]
    ap = verified.post("/api/v1/publishing/approvals", {"connected_account_id": aid, "project_ref": "r1", "title": "Test", "privacy": "private",
                                                        "idempotency_key": "upload-test-1", "confirm": True}).json()
    up = verified.post(f"/api/v1/publishing/approvals/{ap['id']}/upload", {"render_job_id": j["id"]}).json()
    assert up["status"] == "uploaded" and up["render_job_id"] == j["id"] and google.uploads == 1


def test_deleting_account_removes_renders(api):
    api.register()
    api.put("/api/v1/projects/r1", {"data": project(lang="en"), "rev": 0})
    j = wait(api, api.post("/api/v1/projects/r1/render").json()["id"])
    from app.db import SessionLocal
    from app.models import RenderJob
    with SessionLocal() as db:
        path = db.get(RenderJob, j["id"]).output_path
    assert os.path.exists(path)
    api.post("/api/v1/account/delete", {"password": PW, "confirm": "DELETE"})
    assert not os.path.exists(path)


def test_cut_then_fade_then_slide_renders(api):
    """Regression: a concat output feeding xfade failed with 'Error reinitializing filters'."""
    api.register()
    d = project(pid="mix", lang="ta", secs=(1, 1, 1, 1))
    for s, t in zip(d["scenes"], ["Cut", "Cut", "Fade", "Slide"]):
        s["trans"] = t
    api.put("/api/v1/projects/mix", {"data": d, "rev": 0})
    j = wait(api, api.post("/api/v1/projects/mix/render").json()["id"], timeout=120)
    assert j["status"] == "done", j
    assert j["duration_s"] == 4


def test_single_scene_renders(api):
    api.register()
    d = project(pid="one", lang="en", secs=(2, 1))
    d["scenes"] = d["scenes"][:1]
    api.put("/api/v1/projects/one", {"data": d, "rev": 0})
    j = wait(api, api.post("/api/v1/projects/one/render").json()["id"])
    assert j["status"] == "done", j
