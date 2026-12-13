import os
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

from sqlalchemy import select

from app.config import settings
from app.db import SessionLocal
from app.models import ConnectedAccount, OAuthToken, SocialPermission, User, now
from app.providers.tokens import valid_access_token
from app.security import cipher

from .conftest import PW

ALL = ["read_channel", "upload_private", "upload_unlisted", "publish_public", "schedule"]


def start(api, perms=ALL, agreed=True, version="youtube-consent-2026-12-13"):
    return api.post("/api/v1/connections/youtube/start", {"permissions": perms, "consent_version": version, "agreed": agreed})


def connect(api, perms=ALL):
    url = start(api, perms).json()["authorization_url"]
    q = parse_qs(urlparse(url).query)
    r = api.get(f"/api/v1/connections/youtube/callback?state={q['state'][0]}&code=AUTHCODE", follow_redirects=False)
    return q, r


def test_connection_needs_explicit_consent(verified, google):
    assert start(verified, agreed=False).json()["detail"]["code"] == "consent_required"
    assert start(verified, version="old").json()["detail"]["code"] == "consent_version_changed"


def test_start_uses_pkce_state_and_minimum_scopes(verified, google):
    q = parse_qs(urlparse(start(verified, ["read_channel"]).json()["authorization_url"]).query)
    assert q["code_challenge_method"] == ["S256"] and q["code_challenge"][0] and q["state"][0]
    assert q["redirect_uri"] == [settings.oauth_redirect_uri]
    assert q["scope"] == ["https://www.googleapis.com/auth/youtube.readonly"]  # read only unless upload was chosen


def test_unverified_user_cannot_connect(api, google):
    api.register()
    assert start(api).status_code == 403


def test_callback_rejects_bad_or_reused_state(verified, google):
    r = verified.get("/api/v1/connections/youtube/callback?state=forged&code=x", follow_redirects=False)
    assert "reason=invalid_state" in r.headers["location"]
    q, r = connect(verified)
    assert "oauth=connected" in r.headers["location"]
    again = verified.get(f"/api/v1/connections/youtube/callback?state={q['state'][0]}&code=AUTHCODE", follow_redirects=False)
    assert "reason=invalid_state" in again.headers["location"]


def test_callback_rejects_other_users_session(verified, google):
    url = start(verified).json()["authorization_url"]
    state = parse_qs(urlparse(url).query)["state"][0]
    verified.post("/api/v1/auth/logout")
    verified.register(email="other@example.com")
    r = verified.get(f"/api/v1/connections/youtube/callback?state={state}&code=x", follow_redirects=False)
    assert "reason=session_mismatch" in r.headers["location"]


def test_callback_denied_by_user(verified, google):
    url = start(verified).json()["authorization_url"]
    state = parse_qs(urlparse(url).query)["state"][0]
    r = verified.get(f"/api/v1/connections/youtube/callback?state={state}&error=access_denied", follow_redirects=False)
    assert "reason=access_denied" in r.headers["location"]
    assert verified.get("/api/v1/connections").json() == []


def test_successful_connection_stores_encrypted_tokens_and_permissions(verified, google):
    connect(verified)
    accts = verified.get("/api/v1/connections").json()
    assert accts[0]["display_name"] == "Harini Shorts" and set(accts[0]["permissions"]) == set(ALL)
    with SessionLocal() as db:
        t = db.scalar(select(OAuthToken))
        assert "ACCESS-1" not in t.access_token_enc and "REFRESH-1" not in t.refresh_token_enc
        assert cipher().decrypt(t.refresh_token_enc) == "REFRESH-1"
        assert len(db.scalars(select(SocialPermission)).all()) == 5


def test_partial_grant_only_records_granted_scopes(verified, google):
    google.scope = "https://www.googleapis.com/auth/youtube.readonly"
    _, r = connect(verified)
    assert "oauth=partial" in r.headers["location"]
    assert verified.get("/api/v1/connections").json()[0]["permissions"] == ["read_channel"]


def test_token_refresh_and_revoked_access(verified, google):
    connect(verified)
    with SessionLocal() as db:
        a = db.scalar(select(ConnectedAccount))
        a.token.expires_at = now() - timedelta(seconds=5)
        db.commit()
        assert valid_access_token(db, a) == "ACCESS-2"
        google.refresh_ok = False
        a.token.expires_at = now() - timedelta(seconds=5)
        db.commit()
        try:
            valid_access_token(db, a)
            assert False, "should require reconnect"
        except Exception as e:
            assert getattr(e, "code", "") == "reconnect_required"
    assert verified.get("/api/v1/connections").json()[0]["status"] == "expired"


def approval(api, privacy="public", key="key-00000001", **kw):
    aid = api.get("/api/v1/connections").json()[0]["id"]
    body = {"connected_account_id": aid, "project_ref": "p1", "title": "Ocean facts", "privacy": privacy, "idempotency_key": key, "confirm": True, **kw}
    return api.post("/api/v1/publishing/approvals", body)


def test_connection_alone_does_not_allow_public_publishing(verified, google):
    connect(verified, ["read_channel", "upload_private"])
    r = approval(verified, "public")
    assert r.status_code == 403 and r.json()["detail"]["missing"] == ["publish_public"]
    assert approval(verified, "private").status_code == 201
    assert approval(verified, "private", key="key-00000002", confirm=False).status_code == 422


def test_revoke_single_permission(verified, google):
    connect(verified)
    aid = verified.get("/api/v1/connections").json()[0]["id"]
    verified.post(f"/api/v1/connections/{aid}/revoke-permission", {"permission": "publish_public"})
    assert approval(verified, "public").status_code == 403


def test_duplicate_upload_protection(verified, google):
    connect(verified)
    a1 = approval(verified).json()
    a2 = approval(verified).json()
    assert a1["id"] == a2["id"]
    r = verified.post(f"/api/v1/publishing/approvals/{a1['id']}/upload", {"video_file": "p1.mp4"})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "no_rendered_video"
    os.makedirs(f"{settings.storage_dir}/videos", exist_ok=True)
    open(f"{settings.storage_dir}/videos/p1.mp4", "wb").write(b"\x00" * 64)
    assert verified.post(f"/api/v1/publishing/approvals/{a1['id']}/upload", {"video_file": "../secret.mp4"}).status_code == 422
    up = verified.post(f"/api/v1/publishing/approvals/{a1['id']}/upload", {"video_file": "p1.mp4"}).json()
    assert up["status"] == "uploaded" and up["provider_video_id"] == "VIDEO42"
    verified.post(f"/api/v1/publishing/approvals/{a1['id']}/upload", {"video_file": "p1.mp4"})
    assert google.uploads == 1


def test_disconnect_revokes_at_provider(verified, google):
    connect(verified)
    aid = verified.get("/api/v1/connections").json()[0]["id"]
    r = verified.post(f"/api/v1/connections/{aid}/disconnect").json()
    assert r["provider_revoked"] is True
    assert any("oauth2.googleapis.com/revoke" in c for c in google.calls)
    assert verified.get("/api/v1/connections").json() == []
    with SessionLocal() as db:
        assert db.scalar(select(OAuthToken)) is None


def test_account_deletion(verified, google):
    connect(verified)
    assert verified.post("/api/v1/account/delete", {"password": PW, "confirm": "nope"}).status_code == 422
    r = verified.post("/api/v1/account/delete", {"password": PW, "confirm": "DELETE"}).json()
    assert r["status"] == "completed" and r["providers"][0]["revoked_at_provider"] is True
    assert verified.get("/api/v1/auth/me").json()["user"] is None
    with SessionLocal() as db:
        u = db.scalar(select(User))
        assert u.email.startswith("deleted-") and u.password_hash is None and u.full_name is None
        assert db.scalar(select(OAuthToken)) is None
    assert verified.login().status_code == 401


def test_export_has_no_secrets(verified, google):
    connect(verified)
    data = verified.get("/api/v1/account/export").json()
    text = str(data)
    assert "argon2" not in text and "ACCESS-1" not in text and "REFRESH-1" not in text
    assert data["connected_accounts"][0]["display_name"] == "Harini Shorts"


def test_ai_not_configured_reports_honestly(verified, google):
    r = verified.post("/api/v1/ai/script", {"prompt": "ocean mysteries", "language": "en", "duration": 30})
    assert r.status_code == 503 and r.json()["detail"]["code"] == "ai_not_configured"


def test_ai_generation_tracks_usage_and_budget(verified, google, monkeypatch):
    monkeypatch.setattr(settings, "anthropic_api_key", "sk-test")
    r = verified.post("/api/v1/ai/script", {"prompt": "ocean mysteries", "language": "ta", "duration": 30})
    assert r.status_code == 200 and r.json()["script"]["scenes"][0]["name"] == "Hook"
    assert verified.get("/api/v1/ai/status").json()["used_tokens_this_month"] == 420
    monkeypatch.setattr(settings, "ai_monthly_token_limit_per_user", 400)
    assert verified.post("/api/v1/ai/script", {"prompt": "again", "language": "en", "duration": 30}).json()["detail"]["code"] == "user_budget_reached"


def test_providers_registered_without_test_fixtures(api):
    keys = [p["key"] for p in api.get("/api/v1/connections/providers").json()]
    assert "youtube" in keys


def test_start_without_encryption_key_is_a_clear_error(verified, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "token_encryption_key", "")
    r = verified.post("/api/v1/connections/youtube/start", {"permissions": ["read_channel"], "agreed": True, "consent_version": "youtube-consent-2026-12-13"})
    assert r.status_code == 503 and r.json()["detail"]["code"] == "encryption_not_configured"
