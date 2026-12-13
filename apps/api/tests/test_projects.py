from .conftest import Api


def proj(pid="p1", title="Ocean facts", **kw):
    return {"id": pid, "title": title, "status": "READY_FOR_REVIEW", "scenes": [{"name": "Hook", "narration": "hello"}], **kw}


def test_requires_sign_in(api):
    assert api.get("/api/v1/projects").status_code == 401


def test_save_list_update_delete(api):
    api.register()  # email not verified: core studio still works
    r = api.put("/api/v1/projects/p1", {"data": proj(), "rev": 0})
    assert r.status_code == 200 and r.json()["rev"] == 1
    r = api.put("/api/v1/projects/p1", {"data": proj(title="New title"), "rev": 1})
    assert r.json()["rev"] == 2
    lst = api.get("/api/v1/projects").json()
    assert len(lst) == 1 and lst[0]["data"]["title"] == "New title" and lst[0]["rev"] == 2
    assert api.delete("/api/v1/projects/p1").json()["deleted"] is True
    assert api.get("/api/v1/projects").json() == []


def test_conflict_returns_server_copy(api):
    api.register()
    api.put("/api/v1/projects/p1", {"data": proj(), "rev": 0})
    api.put("/api/v1/projects/p1", {"data": proj(title="Device A"), "rev": 1})
    r = api.put("/api/v1/projects/p1", {"data": proj(title="Device B"), "rev": 1})
    assert r.status_code == 409
    assert r.json()["detail"]["server"]["data"]["title"] == "Device A"


def test_projects_are_private_per_user(api):
    api.register()
    api.put("/api/v1/projects/p1", {"data": proj(title="Mine"), "rev": 0})
    api.post("/api/v1/auth/logout")
    api.register(email="other@example.com")
    assert api.get("/api/v1/projects").json() == []
    api.put("/api/v1/projects/p1", {"data": proj(title="Theirs"), "rev": 0})
    api.delete("/api/v1/projects/p1")
    api.post("/api/v1/auth/logout")
    api.login()
    assert api.get("/api/v1/projects").json()[0]["data"]["title"] == "Mine"


def test_validation_and_limits(api):
    api.register()
    assert api.put("/api/v1/projects/p1", {"data": proj(pid="p2"), "rev": 0}).status_code == 422
    assert api.put("/api/v1/projects/bad%20id", {"data": proj(pid="bad id"), "rev": 0}).status_code == 422
    big = proj(blob="x" * 300_000)
    assert api.put("/api/v1/projects/p1", {"data": big, "rev": 0}).json()["detail"]["code"] == "project_too_large"


def test_import_skips_existing_and_invalid(api):
    api.register()
    api.put("/api/v1/projects/p1", {"data": proj(), "rev": 0})
    r = api.post("/api/v1/projects/import", {"projects": [proj("p1"), proj("p2"), {"id": "no spaces allowed"}, proj("p3")]}).json()
    assert r == {"imported": 2, "skipped": 2}
    assert {p["id"] for p in api.get("/api/v1/projects").json()} == {"p1", "p2", "p3"}


def test_export_and_deletion_cover_projects(api):
    from .conftest import PW
    api.register()
    api.put("/api/v1/projects/p1", {"data": proj(), "rev": 0})
    assert api.get("/api/v1/account/export").json()["projects"][0]["id"] == "p1"
    api.post("/api/v1/account/delete", {"password": PW, "confirm": "DELETE"})
    from sqlalchemy import select
    from app.db import SessionLocal
    from app.models import Project
    with SessionLocal() as db:
        assert db.scalars(select(Project)).all() == []


def test_terms_update_blocks_projects_until_accepted(api):
    from datetime import timedelta
    from app.db import SessionLocal
    from app.models import LegalDocument, now
    api.register()
    with SessionLocal() as db:
        db.add(LegalDocument(kind="privacy", version="2099-01-01", content_sha256="x", material=True, effective_at=now() + timedelta(seconds=1)))
        db.commit()
    r = api.get("/api/v1/projects")
    assert r.status_code == 403 and r.json()["detail"]["code"] == "terms_update_required"


def test_me_reports_setup_status(api):
    f = api.get("/api/v1/auth/me").json()["features"]
    assert set(f) >= {"youtube", "ai", "email", "database"} and f["database"] == "sqlite"
