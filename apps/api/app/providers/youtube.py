import json
import os
from urllib.parse import urlencode

from ..config import settings
from .base import Provider, ProviderError, http_client, register

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
CHANNELS_URL = "https://www.googleapis.com/youtube/v3/channels"
UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos"
READONLY = "https://www.googleapis.com/auth/youtube.readonly"
UPLOAD = "https://www.googleapis.com/auth/youtube.upload"


class YouTube(Provider):
    key = "youtube"
    name = "YouTube"
    consent_version = "youtube-consent-2026-12-13"
    # Google's youtube.upload scope covers every privacy level. REELFORGE keeps each
    # publishing level as a separate permission and asks again before every upload.
    permissions = {
        "read_channel": {"label": "Read your channel name and ID", "required": True, "scopes": [READONLY],
                         "why": "Shows which channel is connected. Read only: it cannot change anything."},
        "upload_private": {"label": "Upload videos as private", "required": False, "scopes": [UPLOAD],
                           "why": "Lets you send a finished video to YouTube where only you can see it."},
        "upload_unlisted": {"label": "Upload videos as unlisted", "required": False, "scopes": [UPLOAD],
                            "why": "Anyone with the link can watch. Not listed on your channel."},
        "publish_public": {"label": "Publish videos publicly", "required": False, "scopes": [UPLOAD],
                           "why": "Makes a video visible to everyone. You still approve each video."},
        "schedule": {"label": "Schedule publication", "required": False, "scopes": [UPLOAD],
                     "why": "Uploads as private with a publish time that YouTube applies later."},
    }

    def configured(self) -> bool:
        return bool(settings.google_client_id and settings.google_client_secret)

    def authorize_url(self, state, code_challenge, scopes):
        q = {"client_id": settings.google_client_id, "redirect_uri": settings.oauth_redirect_uri, "response_type": "code",
             "scope": " ".join(scopes), "state": state, "code_challenge": code_challenge, "code_challenge_method": "S256",
             "access_type": "offline", "prompt": "consent", "include_granted_scopes": "false"}
        return f"{AUTH_URL}?{urlencode(q)}"

    def _token_call(self, data: dict) -> dict:
        with http_client() as c:
            r = c.post(TOKEN_URL, data={**data, "client_id": settings.google_client_id, "client_secret": settings.google_client_secret})
        body = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
        if r.status_code != 200:
            code = body.get("error", "token_error")
            raise ProviderError("revoked" if code == "invalid_grant" else code, body.get("error_description") or "Google refused the token request.")
        return body

    def exchange_code(self, code, code_verifier):
        return self._token_call({"code": code, "code_verifier": code_verifier, "grant_type": "authorization_code",
                                 "redirect_uri": settings.oauth_redirect_uri})

    def refresh(self, refresh_token):
        return self._token_call({"refresh_token": refresh_token, "grant_type": "refresh_token"})

    def revoke(self, token):
        with http_client() as c:
            r = c.post(REVOKE_URL, data={"token": token})
        return r.status_code == 200

    def fetch_account(self, access_token):
        with http_client() as c:
            r = c.get(CHANNELS_URL, params={"part": "snippet", "mine": "true"}, headers={"Authorization": f"Bearer {access_token}"})
        if r.status_code != 200:
            raise ProviderError("channel_lookup_failed", "Could not read the channel from YouTube.")
        items = r.json().get("items") or []
        if not items:
            raise ProviderError("no_channel", "This Google account has no YouTube channel yet. Create one on YouTube, then connect again.")
        return items[0]["id"], items[0]["snippet"]["title"]

    def upload(self, access_token: str, path: str, title: str, description: str, tags: list[str], privacy: str, publish_at: str | None) -> str:
        meta = {"snippet": {"title": title[:100], "description": description[:5000], "tags": tags[:30], "categoryId": "22"},
                "status": {"privacyStatus": privacy, "selfDeclaredMadeForKids": False}}
        if publish_at:
            meta["status"].update(privacyStatus="private", publishAt=publish_at)
        size = os.path.getsize(path)
        h = {"Authorization": f"Bearer {access_token}", "Content-Type": "application/json; charset=UTF-8",
             "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": str(size)}
        with http_client() as c:
            init = c.post(UPLOAD_URL, params={"uploadType": "resumable", "part": "snippet,status"}, headers=h, content=json.dumps(meta))
            if init.status_code != 200 or "location" not in init.headers:
                raise ProviderError("upload_init_failed", f"YouTube did not accept the upload ({init.status_code}).")
            with open(path, "rb") as f:
                put = c.put(init.headers["location"], content=f.read(), headers={"Content-Type": "video/mp4"})
        if put.status_code not in (200, 201):
            raise ProviderError("upload_failed", f"YouTube upload failed ({put.status_code}).")
        return put.json()["id"]


youtube = register(YouTube())
