from datetime import timedelta

from sqlalchemy.orm import Session

from ..deps import aware, audit
from ..models import ConnectedAccount, now
from ..security import cipher
from .base import REGISTRY, ProviderError


def store_tokens(account: ConnectedAccount, tok: dict, model_cls):
    c = cipher()
    exp = now() + timedelta(seconds=int(tok.get("expires_in", 3600)))
    if account.token is None:
        account.token = model_cls(access_token_enc=c.encrypt(tok["access_token"]),
                                  refresh_token_enc=c.encrypt(tok["refresh_token"]) if tok.get("refresh_token") else None,
                                  expires_at=exp, scopes=tok.get("scope", ""))
    else:
        account.token.access_token_enc = c.encrypt(tok["access_token"])
        if tok.get("refresh_token"):
            account.token.refresh_token_enc = c.encrypt(tok["refresh_token"])
        account.token.expires_at = exp
        if tok.get("scope"):
            account.token.scopes = tok["scope"]


def valid_access_token(db: Session, account: ConnectedAccount) -> str:
    """Return a usable access token, refreshing it when it is close to expiry."""
    from ..models import OAuthToken
    if account.status != "active" or not account.token:
        raise ProviderError("reconnect_required", "Reconnect this account to continue.")
    c = cipher()
    if account.token.expires_at and aware(account.token.expires_at) > now() + timedelta(minutes=2):
        return c.decrypt(account.token.access_token_enc)
    if not account.token.refresh_token_enc:
        account.status = "expired"
        db.commit()
        raise ProviderError("reconnect_required", "Authorization expired. Reconnect this account.")
    try:
        tok = REGISTRY[account.provider].refresh(c.decrypt(account.token.refresh_token_enc))
    except ProviderError as e:
        if e.code == "revoked":
            account.status = "expired"
            audit(db, account.user_id, "oauth.revoked_by_provider", provider=account.provider)
            db.commit()
            raise ProviderError("reconnect_required", "Access was revoked on the provider side. Reconnect to continue.")
        raise
    store_tokens(account, tok, OAuthToken)
    db.commit()
    return tok["access_token"]
