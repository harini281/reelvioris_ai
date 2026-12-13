import json
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import aware, audit, current_user, optional_user, verified_user
from ..models import ConnectedAccount, OAuthState, OAuthToken, SocialPermission, User, now
from ..providers import youtube  # noqa: F401  (importing registers the provider)
from ..providers.base import REGISTRY, ProviderError
from ..providers.tokens import store_tokens
from ..security import cipher, new_token, pkce_pair, sha256

router = APIRouter(prefix="/api/v1/connections", tags=["connections"])


def provider_or_404(key: str):
    p = REGISTRY.get(key)
    if not p:
        raise HTTPException(404, {"code": "unknown_provider", "message": "Unknown provider."})
    return p


def active_permissions(db: Session, account_id: str) -> list[str]:
    rows = db.scalars(select(SocialPermission).where(SocialPermission.connected_account_id == account_id,
                                                     SocialPermission.revoked_at.is_(None))).all()
    return sorted({r.permission for r in rows})


@router.get("/providers")
def providers():
    return [{"key": p.key, "name": p.name, "configured": p.configured(), "consent_version": p.consent_version,
             "permissions": [{"key": k, **{x: v[x] for x in ("label", "why", "required")}} for k, v in p.permissions.items()]}
            for p in REGISTRY.values()]


@router.get("")
def list_accounts(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(ConnectedAccount).where(ConnectedAccount.user_id == user.id, ConnectedAccount.status != "revoked")).all()
    return [{"id": a.id, "provider": a.provider, "display_name": a.display_name, "status": a.status,
             "connected_at": a.created_at, "permissions": active_permissions(db, a.id)} for a in rows]


class StartIn(BaseModel):
    permissions: list[str]
    consent_version: str
    agreed: bool


@router.post("/{provider}/start")
def start(provider: str, body: StartIn, request: Request, user: User = Depends(verified_user), db: Session = Depends(get_db)):
    p = provider_or_404(provider)
    if not p.configured():
        raise HTTPException(503, {"code": "provider_not_configured", "message": f"{p.name} connection is not configured on this server yet."})
    if not settings.token_encryption_key:
        raise HTTPException(503, {"code": "encryption_not_configured", "message": "TOKEN_ENCRYPTION_KEY is missing in .env, so tokens cannot be stored safely. Run start.bat again or add the key."})
    if not body.agreed:
        raise HTTPException(422, {"code": "consent_required", "message": "Confirm the permissions to continue."})
    if body.consent_version != p.consent_version:
        raise HTTPException(409, {"code": "consent_version_changed", "message": "The permission notice changed. Review it again."})
    perms = [x for x in dict.fromkeys(body.permissions) if x in p.permissions]
    for k, v in p.permissions.items():
        if v["required"] and k not in perms:
            perms.insert(0, k)
    state, (verifier, challenge) = new_token(), pkce_pair()
    db.add(OAuthState(user_id=user.id, provider=p.key, state_hash=sha256(state), code_verifier_enc=cipher().encrypt(verifier),
                      requested_permissions=json.dumps(perms), consent_version=p.consent_version, expires_at=now() + timedelta(minutes=10)))
    audit(db, user.id, "oauth.consent_given", request, provider=p.key, permissions=perms, consent_version=p.consent_version)
    db.commit()
    return {"authorization_url": p.authorize_url(state, challenge, p.scopes_for(perms))}


def back(result: str, reason: str = "") -> RedirectResponse:
    q = f"?oauth={result}" + (f"&reason={reason}" if reason else "")
    return RedirectResponse(f"{settings.public_base_url}/{q}#account", status_code=303)


@router.get("/{provider}/callback")
def callback(provider: str, request: Request, state: str = "", code: str = "", error: str = "",
             user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    p = provider_or_404(provider)
    st = db.scalar(select(OAuthState).where(OAuthState.state_hash == sha256(state))) if state else None
    if not st or st.used_at or aware(st.expires_at) <= now() or st.provider != p.key:
        audit(db, user.id if user else None, "oauth.state_invalid", request, provider=p.key)
        db.commit()
        return back("error", "invalid_state")
    if not user or user.id != st.user_id:
        audit(db, st.user_id, "oauth.session_mismatch", request, provider=p.key)
        db.commit()
        return back("error", "session_mismatch")
    st.used_at = now()
    if error or not code:
        audit(db, user.id, "oauth.denied", request, provider=p.key, error=error or "no_code")
        db.commit()
        return back("error", "access_denied" if error == "access_denied" else "authorization_failed")
    try:
        tok = p.exchange_code(code, cipher().decrypt(st.code_verifier_enc))
        acct_id, name = p.fetch_account(tok["access_token"])
    except ProviderError as e:
        audit(db, user.id, "oauth.callback_failed", request, provider=p.key, code=e.code)
        db.commit()
        return back("error", e.code)
    granted_scopes = set((tok.get("scope") or "").split())
    requested = json.loads(st.requested_permissions)
    granted = p.permissions_granted(requested, granted_scopes)
    a = db.scalar(select(ConnectedAccount).where(ConnectedAccount.user_id == user.id, ConnectedAccount.provider == p.key,
                                                 ConnectedAccount.provider_account_id == acct_id))
    if not a:
        a = ConnectedAccount(user_id=user.id, provider=p.key, provider_account_id=acct_id)
        db.add(a)
    a.display_name, a.status = name, "active"
    store_tokens(a, tok, OAuthToken)
    db.flush()
    for old in db.scalars(select(SocialPermission).where(SocialPermission.connected_account_id == a.id, SocialPermission.revoked_at.is_(None))):
        old.revoked_at = now()
    for perm in granted:
        db.add(SocialPermission(user_id=user.id, connected_account_id=a.id, provider=p.key, permission=perm,
                                scopes=" ".join(p.permissions[perm]["scopes"]), consent_version=st.consent_version))
    audit(db, user.id, "oauth.connected", request, provider=p.key, account=acct_id, granted=granted,
          not_granted=[x for x in requested if x not in granted])
    db.commit()
    return back("connected" if set(granted) == set(requested) else "partial")


class PermIn(BaseModel):
    permission: str


@router.post("/{account_id}/revoke-permission")
def revoke_permission(account_id: str, body: PermIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    a = db.get(ConnectedAccount, account_id)
    if not a or a.user_id != user.id:
        raise HTTPException(404, {"code": "not_found", "message": "Connection not found."})
    if REGISTRY[a.provider].permissions.get(body.permission, {}).get("required"):
        raise HTTPException(422, {"code": "required_permission", "message": "Disconnect the account to remove this permission."})
    for r in db.scalars(select(SocialPermission).where(SocialPermission.connected_account_id == a.id, SocialPermission.permission == body.permission, SocialPermission.revoked_at.is_(None))):
        r.revoked_at = now()
    audit(db, user.id, "oauth.permission_revoked", request, provider=a.provider, permission=body.permission)
    db.commit()
    return {"permissions": active_permissions(db, a.id)}


def disconnect_account(db: Session, a: ConnectedAccount, request: Request | None) -> bool:
    revoked = False
    if a.token:
        c = cipher()
        tok = c.decrypt(a.token.refresh_token_enc) if a.token.refresh_token_enc else c.decrypt(a.token.access_token_enc)
        try:
            revoked = REGISTRY[a.provider].revoke(tok)
        except Exception:
            revoked = False
        db.delete(a.token)
    a.status = "revoked"
    for r in db.scalars(select(SocialPermission).where(SocialPermission.connected_account_id == a.id, SocialPermission.revoked_at.is_(None))):
        r.revoked_at = now()
    audit(db, a.user_id, "oauth.disconnected", request, provider=a.provider, provider_revoked=revoked)
    return revoked


@router.post("/{account_id}/disconnect")
def disconnect(account_id: str, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    a = db.get(ConnectedAccount, account_id)
    if not a or a.user_id != user.id:
        raise HTTPException(404, {"code": "not_found", "message": "Connection not found."})
    revoked = disconnect_account(db, a, request)
    db.commit()
    msg = "Disconnected and access revoked at the provider." if revoked else \
          "Disconnected here and tokens deleted. The provider did not confirm revocation, so also remove REELFORGE AI in your Google account permissions."
    return {"message": msg, "provider_revoked": revoked}
