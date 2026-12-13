from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .. import legal, mailer
from ..config import settings
from ..db import get_db
from ..deps import aware, audit, client_ip, current_user, optional_user, rate_limit
from ..models import EmailVerification, PasswordResetToken, PrivacyConsent, User, UserSession, now
from ..security import (DUMMY_HASH, EMAIL_RE, hash_password, new_token, password_problems, sha256,
                        verify_password)

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])
GENERIC_LOGIN_ERROR = "Email or password is incorrect."


def err(status: int, code: str, message: str, **extra):
    raise HTTPException(status, {"code": code, "message": message, **extra})


def norm_email(e: str) -> str:
    e = (e or "").strip().lower()
    if not EMAIL_RE.match(e):
        err(422, "invalid_email", "Enter a valid email address.")
    return e


def set_csrf(response: Response) -> str:
    tok = new_token(24)
    response.set_cookie(settings.csrf_cookie, tok, httponly=False, secure=settings.cookie_secure, samesite="lax", path="/")
    return tok


def start_session(db: Session, user: User, request: Request, response: Response, remember: bool):
    raw = new_token()
    exp = now() + (timedelta(days=settings.remember_days) if remember else timedelta(hours=settings.session_hours))
    db.add(UserSession(user_id=user.id, token_hash=sha256(raw), expires_at=exp, remember=remember,
                       user_agent=(request.headers.get("user-agent") or "")[:300], ip=client_ip(request)))
    response.set_cookie(settings.session_cookie, raw, httponly=True, secure=settings.cookie_secure, samesite="lax", path="/",
                        max_age=int((exp - now()).total_seconds()) if remember else None)
    set_csrf(response)


def issue_verification(db: Session, user: User):
    raw = new_token()
    db.add(EmailVerification(user_id=user.id, token_hash=sha256(raw), expires_at=now() + timedelta(hours=settings.verify_hours)))
    link = f"{settings.public_base_url}/?verify_token={raw}#verify"
    mailer.send(user.email, "Verify your REELFORGE AI email",
                f"Hello {user.full_name or ''},\n\nConfirm your email address by opening this link within {settings.verify_hours} hours:\n{link}\n\nIf you did not create an account, ignore this message.")


def user_json(db: Session, u: User) -> dict:
    return {"id": u.id, "email": u.email, "full_name": u.full_name, "email_verified": bool(u.email_verified_at),
            "created_at": u.created_at, "needs_acceptance": legal.missing_acceptances(db, u.id)}


@router.get("/csrf")
def csrf(response: Response):
    return {"csrf": set_csrf(response)}


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    email: str
    password: str
    confirm_password: str
    accept_terms: bool
    terms_version: str
    ack_privacy: bool
    privacy_version: str
    marketing: bool = False


@router.post("/register", status_code=201, dependencies=[Depends(rate_limit("register"))])
def register(body: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)):
    email = norm_email(body.email)
    if not body.accept_terms or not body.ack_privacy:
        err(422, "consent_required", "Accept the Terms and Conditions and acknowledge the Privacy Policy to create an account.")
    if body.password != body.confirm_password:
        err(422, "password_mismatch", "The passwords do not match.")
    problems = password_problems(body.password, email)
    if problems:
        err(422, "weak_password", problems[0], problems=problems)
    for kind, ver in (("terms", body.terms_version), ("privacy", body.privacy_version)):
        cur = legal.current(db, kind)
        if not cur or cur.version != ver:
            err(409, "legal_version_changed", f"The {kind} were updated while you were reading. Reload and review them.")
    existing = db.scalar(select(User).where(User.email == email))
    msg = {"message": "Check your email for a verification link."}
    if existing:
        # Same response as a new sign up, so the form cannot be used to discover accounts.
        mailer.send(email, "REELFORGE AI sign up attempt",
                    "Someone tried to create a REELFORGE AI account with this email. If it was you, sign in or reset your password instead.")
        audit(db, existing.id, "auth.register_existing_email", request)
        db.commit()
        return msg
    u = User(email=email, full_name=body.full_name.strip(), password_hash=hash_password(body.password))
    db.add(u)
    db.flush()
    ip, ua = client_ip(request), request.headers.get("user-agent")
    t = legal.accept(db, u.id, "terms", body.terms_version, ip, ua)
    p = legal.accept(db, u.id, "privacy", body.privacy_version, ip, ua)
    db.add(PrivacyConsent(user_id=u.id, purpose="privacy_ack", granted=True, document_version=p.version))
    db.add(PrivacyConsent(user_id=u.id, purpose="marketing", granted=bool(body.marketing), document_version=p.version))
    audit(db, u.id, "auth.register", request, terms=t.version, privacy=p.version, marketing=bool(body.marketing))
    issue_verification(db, u)
    start_session(db, u, request, response, remember=False)
    db.commit()
    return msg


class LoginIn(BaseModel):
    email: str
    password: str
    remember: bool = False


@router.post("/login", dependencies=[Depends(rate_limit("login"))])
def login(body: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    email = (body.email or "").strip().lower()
    u = db.scalar(select(User).where(User.email == email, User.status == "active"))
    if not u:
        verify_password(DUMMY_HASH, body.password)  # keep timing similar for unknown emails
        err(401, "invalid_credentials", GENERIC_LOGIN_ERROR)
    if u.locked_until and aware(u.locked_until) > now():
        err(423, "account_locked", f"Too many failed attempts. Try again in {settings.lockout_minutes} minutes or reset your password.")
    if not verify_password(u.password_hash, body.password):
        u.failed_logins += 1
        if u.failed_logins >= settings.max_failed_logins:
            u.locked_until = now() + timedelta(minutes=settings.lockout_minutes)
            u.failed_logins = 0
            audit(db, u.id, "auth.locked", request)
        audit(db, u.id, "auth.login_failed", request)
        db.commit()
        err(401, "invalid_credentials", GENERIC_LOGIN_ERROR)
    u.failed_logins, u.locked_until = 0, None
    start_session(db, u, request, response, body.remember)
    audit(db, u.id, "auth.login", request, remember=body.remember)
    db.commit()
    return {"user": user_json(db, u)}


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    raw = request.cookies.get(settings.session_cookie)
    if raw:
        s = db.scalar(select(UserSession).where(UserSession.token_hash == sha256(raw)))
        if s and not s.revoked_at:
            s.revoked_at = now()
            audit(db, s.user_id, "auth.logout", request)
            db.commit()
    response.delete_cookie(settings.session_cookie, path="/")
    set_csrf(response)  # rotate the CSRF token
    return {"message": "Signed out."}


@router.get("/me")
def me(user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    docs = {k: legal.current(db, k).version for k in ("terms", "privacy")}
    return {"user": user_json(db, user) if user else None, "legal": docs,
            "features": {"youtube": bool(settings.google_client_id and settings.google_client_secret),
                         "ai": bool(settings.anthropic_api_key), "email": bool(settings.smtp_host),
                         "database": settings.database_url.split(":", 1)[0].split("+")[0]}}


class TokenIn(BaseModel):
    token: str


@router.post("/verify-email")
def verify_email(body: TokenIn, request: Request, db: Session = Depends(get_db)):
    ev = db.scalar(select(EmailVerification).where(EmailVerification.token_hash == sha256(body.token)))
    if not ev or ev.used_at or aware(ev.expires_at) <= now():
        err(400, "invalid_token", "This verification link is invalid or has expired. Request a new one.")
    ev.used_at = now()
    u = db.get(User, ev.user_id)
    u.email_verified_at = u.email_verified_at or now()
    audit(db, u.id, "auth.email_verified", request)
    db.commit()
    return {"message": "Email verified."}


@router.post("/resend-verification", dependencies=[Depends(rate_limit("resend"))])
def resend(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.email_verified_at:
        return {"message": "Your email is already verified."}
    issue_verification(db, user)
    db.commit()
    return {"message": "A new verification link is on its way."}


class EmailIn(BaseModel):
    email: str


@router.post("/forgot-password", dependencies=[Depends(rate_limit("forgot"))])
def forgot(body: EmailIn, request: Request, db: Session = Depends(get_db)):
    email = (body.email or "").strip().lower()
    u = db.scalar(select(User).where(User.email == email, User.status == "active"))
    if u:
        raw = new_token()
        db.add(PasswordResetToken(user_id=u.id, token_hash=sha256(raw), expires_at=now() + timedelta(minutes=settings.reset_minutes)))
        mailer.send(u.email, "Reset your REELFORGE AI password",
                    f"Open this link within {settings.reset_minutes} minutes to choose a new password:\n{settings.public_base_url}/?reset_token={raw}#reset\n\nIf you did not ask for this, ignore this message. Your password stays the same.")
        audit(db, u.id, "auth.reset_requested", request)
        db.commit()
    return {"message": "If an account uses that email, a reset link is on its way."}


class ResetIn(BaseModel):
    token: str
    password: str
    confirm_password: str


@router.post("/reset-password", dependencies=[Depends(rate_limit("reset"))])
def reset(body: ResetIn, request: Request, db: Session = Depends(get_db)):
    rt = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == sha256(body.token)))
    if not rt or rt.used_at or aware(rt.expires_at) <= now():
        err(400, "invalid_token", "This reset link is invalid or has expired. Request a new one.")
    if body.password != body.confirm_password:
        err(422, "password_mismatch", "The passwords do not match.")
    u = db.get(User, rt.user_id)
    problems = password_problems(body.password, u.email)
    if problems:
        err(422, "weak_password", problems[0], problems=problems)
    rt.used_at = now()
    u.password_hash = hash_password(body.password)
    u.failed_logins, u.locked_until = 0, None
    u.email_verified_at = u.email_verified_at or now()  # the link proved control of the inbox
    db.execute(update(UserSession).where(UserSession.user_id == u.id, UserSession.revoked_at.is_(None)).values(revoked_at=now()))
    audit(db, u.id, "auth.password_reset", request)
    db.commit()
    return {"message": "Password updated. Sign in with your new password."}


class ChangeIn(BaseModel):
    current_password: str
    new_password: str
    confirm_password: str


@router.post("/change-password")
def change_password(body: ChangeIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not verify_password(user.password_hash, body.current_password):
        err(401, "invalid_credentials", "Your current password is incorrect.")
    if body.new_password != body.confirm_password:
        err(422, "password_mismatch", "The new passwords do not match.")
    problems = password_problems(body.new_password, user.email)
    if problems:
        err(422, "weak_password", problems[0], problems=problems)
    user.password_hash = hash_password(body.new_password)
    sid = getattr(request.state, "session_id", None)
    db.execute(update(UserSession).where(UserSession.user_id == user.id, UserSession.id != sid, UserSession.revoked_at.is_(None)).values(revoked_at=now()))
    audit(db, user.id, "auth.password_changed", request)
    db.commit()
    return {"message": "Password changed. Other devices were signed out."}
