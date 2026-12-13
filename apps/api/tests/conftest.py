import os
import tempfile

from cryptography.fernet import Fernet

_tmp = tempfile.mkdtemp()
os.environ.update({
    "DATABASE_URL": f"sqlite:///{_tmp}/test.db", "TOKEN_ENCRYPTION_KEY": Fernet.generate_key().decode(),
    "COOKIE_SECURE": "false", "PUBLIC_BASE_URL": "http://testserver", "GOOGLE_CLIENT_ID": "test-client",
    "GOOGLE_CLIENT_SECRET": "test-secret", "STORAGE_DIR": f"{_tmp}/storage", "ANTHROPIC_API_KEY": "",
})

import httpx  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import mailer  # noqa: E402
from app.db import Base, engine  # noqa: E402
from app.deps import limiter  # noqa: E402
from app.main import app  # noqa: E402

PW = "Str0ng-Passphrase!"


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    limiter.reset()
    mailer.OUTBOX.clear()
    yield


class Api:
    def __init__(self):
        self.c = TestClient(app)
        self.c.__enter__()
        self.c.get("/api/v1/auth/csrf")

    def _h(self):
        return {"x-csrf-token": self.c.cookies.get("rf_csrf", "")}

    def get(self, url, **kw):
        return self.c.get(url, **kw)

    def post(self, url, json=None, **kw):
        return self.c.post(url, json=json, headers=self._h(), **kw)

    def put(self, url, json=None):
        return self.c.put(url, json=json, headers=self._h())

    def delete(self, url):
        return self.c.delete(url, headers=self._h())

    def legal(self):
        return self.get("/api/v1/auth/me").json()["legal"]

    def register(self, email="harini@example.com", pw=PW, **over):
        lg = self.legal()
        body = {"full_name": "Test User", "email": email, "password": pw, "confirm_password": pw, "accept_terms": True,
                "terms_version": lg["terms"], "ack_privacy": True, "privacy_version": lg["privacy"], **over}
        return self.post("/api/v1/auth/register", body)

    def login(self, email="harini@example.com", pw=PW, remember=False):
        return self.post("/api/v1/auth/login", {"email": email, "password": pw, "remember": remember})

    def verify_from_outbox(self):
        link = [m for m in mailer.OUTBOX if "verify_token=" in m["body"]][-1]["body"]
        tok = link.split("verify_token=")[1].split("#")[0]
        return self.post("/api/v1/auth/verify-email", {"token": tok})


@pytest.fixture
def api():
    return Api()


@pytest.fixture
def verified(api):
    api.register()
    api.verify_from_outbox()
    return api


class FakeGoogle:
    """Stands in for Google's OAuth and YouTube endpoints."""

    def __init__(self):
        self.scope = "https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.upload"
        self.calls, self.refresh_ok, self.uploads = [], True, 0

    def handler(self, req: httpx.Request):
        self.calls.append(str(req.url))
        u = str(req.url)
        if u.startswith("https://oauth2.googleapis.com/token"):
            form = dict(x.split("=", 1) for x in req.content.decode().split("&"))
            if form.get("grant_type") == "refresh_token":
                if not self.refresh_ok:
                    return httpx.Response(400, json={"error": "invalid_grant"})
                return httpx.Response(200, json={"access_token": "ACCESS-2", "expires_in": 3600, "scope": self.scope})
            assert form.get("code_verifier"), "PKCE verifier must be sent"
            return httpx.Response(200, json={"access_token": "ACCESS-1", "refresh_token": "REFRESH-1", "expires_in": 3600, "scope": self.scope})
        if u.startswith("https://oauth2.googleapis.com/revoke"):
            return httpx.Response(200)
        if u.startswith("https://www.googleapis.com/youtube/v3/channels"):
            return httpx.Response(200, json={"items": [{"id": "UC123", "snippet": {"title": "Harini Shorts"}}]})
        if u.startswith("https://www.googleapis.com/upload/youtube/v3/videos"):
            return httpx.Response(200, headers={"location": "https://upload.example/session1"})
        if u.startswith("https://upload.example/session1"):
            self.uploads += 1
            return httpx.Response(200, json={"id": "VIDEO42"})
        if u.startswith("https://api.anthropic.com/v1/messages"):
            assert req.headers["x-api-key"] == "sk-test"
            return httpx.Response(200, json={"model": "claude-sonnet-5-5", "usage": {"input_tokens": 120, "output_tokens": 300},
                                             "content": [{"type": "text", "text": '{"title":"T","scenes":[{"name":"Hook","seconds":5,"narration":"n","visual":"v"}]}'}]})
        return httpx.Response(404)


@pytest.fixture
def google(monkeypatch):
    g = FakeGoogle()
    make = lambda: httpx.Client(transport=httpx.MockTransport(g.handler))  # noqa: E731
    import app.providers.youtube as yt
    import app.routers.ai as ai
    monkeypatch.setattr(yt, "http_client", make)
    monkeypatch.setattr(ai, "http_client", make)
    return g
