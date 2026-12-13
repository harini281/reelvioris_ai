import json
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import AuditLog, User, UserSession, now
from .security import sha256


def aware(dt: datetime | None) -> datetime | None:
    if dt is not None and dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def client_ip(request: Request) -> str | None:
    return request.client.host if (settings.record_ip and request.client) else None


def audit(db: Session, user_id: str | None, action: str, request: Request | None = None, **detail):
    db.add(AuditLog(user_id=user_id, action=action, detail=json.dumps(detail, default=str),
                    ip=client_ip(request) if request else None))


class RateLimiter:
    """Sliding window per key. In memory: run one API process, or move this to Redis when scaling out."""

    def __init__(self):
        self.hits: dict[str, deque] = defaultdict(deque)

    def check(self, key: str, limit: int, window: int = 60):
        t = time.monotonic()
        q = self.hits[key]
        while q and t - q[0] > window:
            q.popleft()
        if len(q) >= limit:
            raise HTTPException(429, {"code": "rate_limited", "message": "Too many attempts. Wait a minute and try again."})
        q.append(t)

    def reset(self):
        self.hits.clear()


limiter = RateLimiter()


def rate_limit(scope: str):
    def dep(request: Request):
        ip = request.client.host if request.client else "unknown"
        limiter.check(f"{scope}:{ip}", settings.rate_limit_per_minute)
    return dep


def session_from_request(request: Request, db: Session) -> UserSession | None:
    raw = request.cookies.get(settings.session_cookie)
    if not raw:
        return None
    s = db.scalar(select(UserSession).where(UserSession.token_hash == sha256(raw)))
    if not s or s.revoked_at is not None or aware(s.expires_at) <= now():
        return None
    return s


def optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    s = session_from_request(request, db)
    if not s:
        return None
    u = db.get(User, s.user_id)
    if not u or u.status != "active":
        return None
    if now() - aware(s.last_seen_at) > timedelta(minutes=5):
        s.last_seen_at = now()
        db.commit()
    request.state.session_id = s.id
    return u


def current_user(user: User | None = Depends(optional_user)) -> User:
    if not user:
        raise HTTPException(401, {"code": "not_authenticated", "message": "Sign in to continue."})
    return user


def verified_user(user: User = Depends(current_user), db: Session = Depends(get_db)) -> User:
    from .legal import missing_acceptances
    if not user.email_verified_at:
        raise HTTPException(403, {"code": "email_not_verified", "message": "Verify your email address first."})
    if missing_acceptances(db, user.id):
        raise HTTPException(403, {"code": "terms_update_required", "message": "Review and accept the updated terms to continue."})
    return user


def active_user(user: User = Depends(current_user), db: Session = Depends(get_db)) -> User:
    """Signed in and has accepted the current documents. Email verification is not needed for core studio features."""
    from .legal import missing_acceptances
    if missing_acceptances(db, user.id):
        raise HTTPException(403, {"code": "terms_update_required", "message": "Review and accept the updated terms to continue."})
    return user
