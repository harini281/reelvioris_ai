from datetime import timedelta

from sqlalchemy import select, update

from app import mailer
from app.db import SessionLocal
from app.models import LegalDocument, PrivacyConsent, User, UserSession, now

from .conftest import PW


def test_register_requires_terms_and_privacy(api):
    r = api.register(accept_terms=False)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "consent_required"
    r = api.register(ack_privacy=False)
    assert r.json()["detail"]["code"] == "consent_required"


def test_register_validation(api):
    assert api.register(email="not-an-email").json()["detail"]["code"] == "invalid_email"
    assert api.register(pw="short").json()["detail"]["code"] == "weak_password"
    assert api.register(confirm_password="Different-Passw0rd!").json()["detail"]["code"] == "password_mismatch"


def test_register_records_consents_and_marketing_off_by_default(api):
    r = api.register()
    assert r.status_code == 201
    me = api.get("/api/v1/auth/me").json()["user"]
    assert me["email"] == "harini@example.com" and not me["email_verified"]
    with SessionLocal() as db:
        c = {x.purpose: x.granted for x in db.scalars(select(PrivacyConsent))}
    assert c == {"privacy_ack": True, "marketing": False}
    hist = api.get("/api/v1/legal/history/me").json()
    assert {h["kind"] for h in hist} == {"terms", "privacy"}
    assert any("verify_token=" in m["body"] for m in mailer.OUTBOX)


def test_register_existing_email_does_not_reveal_account(api):
    first = api.register().json()
    second = api.register().json()
    assert first == second


def test_register_rejects_stale_legal_version(api):
    r = api.register(terms_version="1999-01-01")
    assert r.status_code == 409 and r.json()["detail"]["code"] == "legal_version_changed"


def test_login_and_generic_error(api):
    api.register()
    api.post("/api/v1/auth/logout")
    bad = api.login(pw="Wrong-Passw0rd!")
    unknown = api.login(email="nobody@example.com")
    assert bad.status_code == unknown.status_code == 401
    assert bad.json() == unknown.json()
    ok = api.login()
    assert ok.status_code == 200 and ok.json()["user"]["email"] == "harini@example.com"


def test_lockout_after_repeated_failures(api):
    api.register()
    for _ in range(5):
        api.login(pw="Wrong-Passw0rd!")
    r = api.login()
    assert r.status_code == 423 and r.json()["detail"]["code"] == "account_locked"


def test_rate_limit(api):
    for _ in range(10):
        api.login(email="x@example.com")
    assert api.login(email="x@example.com").status_code == 429


def test_remember_me_sets_persistent_cookie(api):
    api.register()
    api.post("/api/v1/auth/logout")
    r = api.login(remember=True)
    assert "Max-Age" in r.headers["set-cookie"]


def test_logout_invalidates_server_session(api):
    api.register()
    old = api.c.cookies.get("rf_session")
    api.post("/api/v1/auth/logout")
    assert api.get("/api/v1/auth/me").json()["user"] is None
    api.c.cookies.set("rf_session", old)
    assert api.get("/api/v1/auth/me").json()["user"] is None
    assert api.get("/api/v1/account/sessions").status_code == 401


def test_session_expiration(api):
    api.register()
    with SessionLocal() as db:
        db.execute(update(UserSession).values(expires_at=now() - timedelta(seconds=1)))
        db.commit()
    assert api.get("/api/v1/account/sessions").status_code == 401


def test_protected_routes_require_auth(api):
    for url in ("/api/v1/account/sessions", "/api/v1/account/export", "/api/v1/connections", "/api/v1/publishing/approvals"):
        assert api.get(url).status_code == 401, url


def test_email_verification(api):
    api.register()
    r = api.get("/api/v1/publishing/approvals")
    assert r.status_code == 403 and r.json()["detail"]["code"] == "email_not_verified"
    assert api.post("/api/v1/auth/verify-email", {"token": "bogus"}).status_code == 400
    assert api.verify_from_outbox().status_code == 200
    assert api.get("/api/v1/auth/me").json()["user"]["email_verified"]
    assert api.get("/api/v1/publishing/approvals").status_code == 200
    assert api.verify_from_outbox().status_code == 400  # single use


def test_password_reset_flow(api):
    api.register()
    api.login()  # a second session
    mailer.OUTBOX.clear()
    assert api.post("/api/v1/auth/forgot-password", {"email": "nobody@example.com"}).status_code == 200
    assert not mailer.OUTBOX
    api.post("/api/v1/auth/forgot-password", {"email": "harini@example.com"})
    tok = mailer.OUTBOX[-1]["body"].split("reset_token=")[1].split("#")[0]
    assert api.post("/api/v1/auth/reset-password", {"token": tok, "password": "weak", "confirm_password": "weak"}).status_code == 422
    new = "N3w-Long-Passphrase!"
    assert api.post("/api/v1/auth/reset-password", {"token": tok, "password": new, "confirm_password": new}).status_code == 200
    assert api.get("/api/v1/auth/me").json()["user"] is None  # every session revoked
    assert api.post("/api/v1/auth/reset-password", {"token": tok, "password": new, "confirm_password": new}).status_code == 400
    assert api.login(pw=PW).status_code == 401
    assert api.login(pw=new).status_code == 200


def test_change_password_signs_out_other_sessions(api):
    api.register()
    other = api.c.cookies.get("rf_session")
    api.login()
    r = api.post("/api/v1/auth/change-password", {"current_password": PW, "new_password": "An0ther-Passphrase!", "confirm_password": "An0ther-Passphrase!"})
    assert r.status_code == 200
    assert api.get("/api/v1/auth/me").json()["user"] is not None
    api.c.cookies.set("rf_session", other)
    assert api.get("/api/v1/auth/me").json()["user"] is None


def test_material_terms_update_requires_reacceptance(verified):
    api = verified
    with SessionLocal() as db:
        db.add(LegalDocument(kind="terms", version="2027-01-01", content_sha256="x", material=True, effective_at=now() + timedelta(seconds=1)))
        db.commit()
    me = api.get("/api/v1/auth/me").json()
    assert me["user"]["needs_acceptance"] == [{"kind": "terms", "version": "2027-01-01"}]
    r = api.get("/api/v1/publishing/approvals")
    assert r.status_code == 403 and r.json()["detail"]["code"] == "terms_update_required"
    assert api.post("/api/v1/legal/accept", {"kind": "terms", "version": "2026-12-13"}).status_code == 409
    assert api.post("/api/v1/legal/accept", {"kind": "terms", "version": "2027-01-01"}).json()["needs_acceptance"] == []
    assert api.get("/api/v1/publishing/approvals").status_code == 200
    assert len([h for h in api.get("/api/v1/legal/history/me").json() if h["kind"] == "terms"]) == 2


def test_marketing_consent_history(api):
    api.register(marketing=True)
    assert api.get("/api/v1/account/privacy").json()["marketing"]["granted"] is True
    api.put("/api/v1/account/privacy", {"marketing": False})
    assert api.get("/api/v1/account/privacy").json()["marketing"]["granted"] is False
    with SessionLocal() as db:
        assert len(db.scalars(select(PrivacyConsent).where(PrivacyConsent.purpose == "marketing")).all()) == 2


def test_csrf_required(api):
    r = api.c.post("/api/v1/auth/login", json={"email": "a@b.co", "password": "x"})
    assert r.status_code == 403 and r.json()["detail"]["code"] == "csrf_failed"


def test_password_is_hashed(api):
    api.register()
    with SessionLocal() as db:
        u = db.scalar(select(User))
    assert PW not in u.password_hash and u.password_hash.startswith("$argon2id$")


def test_legal_edit_without_version_bump_is_refused(tmp_path, monkeypatch):
    import shutil
    import pytest
    from app import legal
    from app.config import settings
    for k in ("terms", "privacy"):
        shutil.copy(f"{settings.legal_dir}/{k}.md", tmp_path / f"{k}.md")
    monkeypatch.setattr(settings, "legal_dir", str(tmp_path))
    with SessionLocal() as db:
        legal.sync_documents(db)
        (tmp_path / "terms.md").write_text((tmp_path / "terms.md").read_text() + "\nSneaky change.\n")
        with pytest.raises(RuntimeError):
            legal.sync_documents(db)


def test_frontend_and_assets_are_served(api):
    r = api.get("/")
    assert r.status_code == 200 and "REELFORGE" in r.text and "content-security-policy" in r.headers
    img = api.get("/assets/hero-skulls.png")
    assert img.status_code == 200 and img.headers["content-type"] == "image/png" and "max-age" in img.headers["cache-control"]


def test_new_studio_is_served_with_spa_fallback(api):
    client = api
    import os
    from app.config import settings
    app_dir = os.path.join(settings.web_dir, "app")
    if not os.path.isfile(os.path.join(app_dir, "index.html")):
        import pytest
        pytest.skip("frontend not built")
    r = client.get("/app/workspace")
    assert r.status_code == 200 and '<div id="root">' in r.text and r.headers["cache-control"] == "no-cache"
    assert "font-src 'self'" in r.headers["content-security-policy"]
    asset = next(f for f in os.listdir(os.path.join(app_dir, "assets")) if f.endswith(".js"))
    a = client.get(f"/app/assets/{asset}")
    assert a.status_code == 200 and "immutable" in a.headers["cache-control"]
    assert client.get("/app/assets/missing.js").status_code == 404
    assert client.get("/app/..%2F..%2Fapi%2Fapp%2Fconfig.py").status_code in (200, 404)
    assert "SECRET" not in client.get("/app/..%2F..%2Fapi%2Fapp%2Fconfig.py").text
