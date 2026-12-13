import json
import os

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import audit, current_user
from ..models import (AccountDeletionRequest, AIUsage, AuditLog, ConnectedAccount, EmailVerification, LegalAcceptance,
                      OAuthState, PasswordResetToken, PrivacyConsent, Project, PublishingApproval, RenderJob, SocialPermission, User,
                      UserSession, now)
from ..security import verify_password
from .connections import disconnect_account

router = APIRouter(prefix="/api/v1/account", tags=["account"])


class ProfileIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)


@router.patch("/profile")
def profile(body: ProfileIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.full_name = body.full_name.strip()
    audit(db, user.id, "account.profile_updated", request)
    db.commit()
    return {"full_name": user.full_name}


@router.get("/sessions")
def sessions(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(UserSession).where(UserSession.user_id == user.id, UserSession.revoked_at.is_(None), UserSession.expires_at > now())
                      .order_by(UserSession.last_seen_at.desc())).all()
    cur = getattr(request.state, "session_id", None)
    return [{"id": s.id, "current": s.id == cur, "user_agent": s.user_agent, "created_at": s.created_at, "last_seen_at": s.last_seen_at,
             "expires_at": s.expires_at, "remember": s.remember} for s in rows]


@router.delete("/sessions/{sid}")
def end_session(sid: str, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    s = db.get(UserSession, sid)
    if not s or s.user_id != user.id:
        raise HTTPException(404, {"code": "not_found", "message": "Session not found."})
    s.revoked_at = now()
    audit(db, user.id, "account.session_revoked", request)
    db.commit()
    return {"message": "Signed out on that device."}


def latest_consents(db: Session, uid: str) -> dict:
    out = {}
    for c in db.scalars(select(PrivacyConsent).where(PrivacyConsent.user_id == uid).order_by(PrivacyConsent.created_at)):
        out[c.purpose] = {"granted": c.granted, "at": c.created_at, "version": c.document_version}
    return out


@router.get("/privacy")
def privacy(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return latest_consents(db, user.id)


class PrivacyIn(BaseModel):
    marketing: bool


@router.put("/privacy")
def set_privacy(body: PrivacyIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.add(PrivacyConsent(user_id=user.id, purpose="marketing", granted=body.marketing))
    audit(db, user.id, "account.marketing_consent", request, granted=body.marketing)
    db.commit()
    return latest_consents(db, user.id)


@router.get("/export")
def export(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Everything stored about the user, without secrets (no password hash, no OAuth tokens)."""
    def rows(model, *cols):
        return [{c: getattr(r, c) for c in cols} for r in db.scalars(select(model).where(model.user_id == user.id))]
    data = {
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name, "created_at": user.created_at, "email_verified_at": user.email_verified_at},
        "legal_acceptances": [{"kind": a.document.kind, "version": a.document.version, "accepted_at": a.accepted_at}
                              for a in db.scalars(select(LegalAcceptance).where(LegalAcceptance.user_id == user.id))],
        "privacy_consents": rows(PrivacyConsent, "purpose", "granted", "document_version", "created_at"),
        "sessions": rows(UserSession, "created_at", "last_seen_at", "expires_at", "user_agent", "revoked_at"),
        "connected_accounts": rows(ConnectedAccount, "provider", "display_name", "status", "created_at"),
        "social_permissions": rows(SocialPermission, "provider", "permission", "scopes", "consent_version", "granted_at", "revoked_at"),
        "publishing_approvals": rows(PublishingApproval, "project_ref", "title", "privacy", "publish_at", "status", "provider_video_id", "approved_at"),
        "ai_usage": rows(AIUsage, "model", "input_tokens", "output_tokens", "created_at"),
        "projects": [json.loads(p.data) for p in db.scalars(select(Project).where(Project.user_id == user.id))],
        "renders": rows(RenderJob, "project_id", "status", "duration_s", "size_bytes", "created_at", "finished_at"),
        "audit_log": rows(AuditLog, "action", "detail", "created_at"),
    }
    return json.loads(json.dumps(data, default=str))


class DeleteIn(BaseModel):
    password: str
    confirm: str


@router.post("/delete")
def delete_account(body: DeleteIn, request: Request, response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if body.confirm != "DELETE":
        raise HTTPException(422, {"code": "confirm_required", "message": "Type DELETE to confirm."})
    if not verify_password(user.password_hash, body.password):
        raise HTTPException(401, {"code": "invalid_credentials", "message": "Your password is incorrect."})
    req = AccountDeletionRequest(user_id=user.id)
    db.add(req)
    db.flush()
    details = {"providers": []}
    for a in db.scalars(select(ConnectedAccount).where(ConnectedAccount.user_id == user.id, ConnectedAccount.status != "revoked")):
        details["providers"].append({"provider": a.provider, "revoked_at_provider": disconnect_account(db, a, request)})
    db.flush()
    # Delete personal and operational data.
    import shutil
    from ..render.jobs import render_root
    shutil.rmtree(os.path.join(render_root(), user.id), ignore_errors=True)
    for model in (UserSession, EmailVerification, PasswordResetToken, OAuthState, AIUsage, Project, RenderJob):
        db.execute(delete(model).where(model.user_id == user.id))
    for a in db.scalars(select(ConnectedAccount).where(ConnectedAccount.user_id == user.id)):
        a.display_name, a.provider_account_id = None, f"deleted-{a.id}"
    db.execute(update(PublishingApproval).where(PublishingApproval.user_id == user.id, PublishingApproval.status == "approved").values(status="cancelled"))
    # Keep legal acceptances, consents and the audit log as proof of consent, linked only to the pseudonymous user id.
    user.email, user.full_name, user.password_hash = f"deleted-{user.id}@deleted.invalid", None, None
    user.status, user.email_verified_at = "deleted", None
    req.status, req.completed_at, req.details = "completed", now(), json.dumps(details)
    audit(db, user.id, "account.deleted", None, request_id=req.id)
    db.commit()
    response.delete_cookie(settings.session_cookie, path="/")
    from .auth import set_csrf
    set_csrf(response)
    return {"message": "Your account was deleted.", "request_id": req.id, "status": req.status, **details}
