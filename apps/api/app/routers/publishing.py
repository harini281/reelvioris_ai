import os
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import audit, verified_user
from ..models import ConnectedAccount, PublishingApproval, RenderJob, SocialPermission, User, now
from ..providers.base import REGISTRY, ProviderError
from ..providers.tokens import valid_access_token

router = APIRouter(prefix="/api/v1/publishing", tags=["publishing"])
NEEDS = {"private": "upload_private", "unlisted": "upload_unlisted", "public": "publish_public"}


def has_perm(db, account_id, perm) -> bool:
    return bool(db.scalar(select(SocialPermission.id).where(SocialPermission.connected_account_id == account_id,
                                                           SocialPermission.permission == perm, SocialPermission.revoked_at.is_(None))))


class ApprovalIn(BaseModel):
    connected_account_id: str
    project_ref: str = Field(max_length=64)
    title: str = Field(min_length=1, max_length=100)
    privacy: str
    publish_at: datetime | None = None
    idempotency_key: str = Field(min_length=8, max_length=80)
    confirm: bool


def approval_json(a: PublishingApproval) -> dict:
    return {k: getattr(a, k) for k in ("id", "project_ref", "title", "privacy", "publish_at", "status", "provider_video_id", "render_job_id", "approved_at", "error")}


@router.post("/approvals", status_code=201)
def approve(body: ApprovalIn, request: Request, user: User = Depends(verified_user), db: Session = Depends(get_db)):
    existing = db.scalar(select(PublishingApproval).where(PublishingApproval.idempotency_key == body.idempotency_key))
    if existing:
        if existing.user_id != user.id:
            raise HTTPException(409, {"code": "idempotency_conflict", "message": "Use a new idempotency key."})
        return approval_json(existing)  # duplicate submission returns the original approval
    if not body.confirm:
        raise HTTPException(422, {"code": "approval_required", "message": "Confirm that you approve this publication."})
    if body.privacy not in NEEDS:
        raise HTTPException(422, {"code": "invalid_privacy", "message": "Choose private, unlisted or public."})
    a = db.get(ConnectedAccount, body.connected_account_id)
    if not a or a.user_id != user.id or a.status != "active":
        raise HTTPException(404, {"code": "not_connected", "message": "Connect a YouTube account first."})
    need = ["schedule", "upload_private"] if body.publish_at else [NEEDS[body.privacy]]
    missing = [p for p in need if not has_perm(db, a.id, p)]
    if missing:
        raise HTTPException(403, {"code": "permission_missing", "message": "This connection does not allow that kind of publishing. Reconnect and grant it.", "missing": missing})
    if body.publish_at and body.publish_at <= now().replace(tzinfo=body.publish_at.tzinfo):
        raise HTTPException(422, {"code": "past_time", "message": "Choose a publish time in the future."})
    ap = PublishingApproval(user_id=user.id, connected_account_id=a.id, project_ref=body.project_ref, title=body.title,
                            privacy="private" if body.publish_at else body.privacy, publish_at=body.publish_at,
                            idempotency_key=body.idempotency_key)
    db.add(ap)
    db.flush()
    audit(db, user.id, "publish.approved", request, approval=ap.id, privacy=body.privacy, scheduled=bool(body.publish_at))
    db.commit()
    return approval_json(ap)


@router.get("/approvals")
def list_approvals(user: User = Depends(verified_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(PublishingApproval).where(PublishingApproval.user_id == user.id).order_by(PublishingApproval.created_at.desc())).all()
    return [approval_json(r) for r in rows]


class UploadIn(BaseModel):
    render_job_id: str | None = None  # a finished render of this project (preferred)
    video_file: str | None = None  # older option: path relative to STORAGE_DIR/videos
    description: str = ""
    tags: list[str] = []


@router.post("/approvals/{approval_id}/upload")
def upload(approval_id: str, body: UploadIn, request: Request, user: User = Depends(verified_user), db: Session = Depends(get_db)):
    ap = db.get(PublishingApproval, approval_id)
    if not ap or ap.user_id != user.id:
        raise HTTPException(404, {"code": "not_found", "message": "Approval not found."})
    if ap.status in ("uploaded", "uploading"):
        return approval_json(ap)  # duplicate upload protection
    if ap.status == "cancelled":
        raise HTTPException(409, {"code": "cancelled", "message": "This approval was cancelled."})
    if body.render_job_id:
        rj = db.get(RenderJob, body.render_job_id)
        if not rj or rj.user_id != user.id or rj.project_id != ap.project_ref:
            raise HTTPException(404, {"code": "render_not_found", "message": "That render does not belong to this project."})
        if rj.status != "done" or not rj.output_path:
            raise HTTPException(409, {"code": "no_rendered_video", "message": "Render this project to MP4 first."})
        path = rj.output_path
        ap.render_job_id = rj.id
    else:
        if not body.video_file:
            raise HTTPException(422, {"code": "no_video", "message": "Choose a finished render to upload."})
        root = os.path.realpath(os.path.join(settings.storage_dir, "videos"))
        path = os.path.realpath(os.path.join(root, body.video_file))
        if not path.startswith(root + os.sep) or not path.endswith(".mp4"):
            raise HTTPException(422, {"code": "invalid_path", "message": "Video path must be an .mp4 inside the videos storage folder."})
    if not os.path.isfile(path):
        raise HTTPException(409, {"code": "no_rendered_video", "message": "No rendered MP4 exists for this project yet. Rendering arrives with the FFmpeg phase."})
    acct = db.get(ConnectedAccount, ap.connected_account_id)
    ap.status = "uploading"
    db.commit()
    try:
        vid = REGISTRY[acct.provider].upload(valid_access_token(db, acct), path, ap.title, body.description, body.tags, ap.privacy,
                                             ap.publish_at.isoformat() if ap.publish_at else None)
        ap.status, ap.provider_video_id, ap.error = "uploaded", vid, None
        audit(db, user.id, "publish.uploaded", request, approval=ap.id, video=vid)
    except ProviderError as e:
        ap.status, ap.error = "failed", e.message
        audit(db, user.id, "publish.failed", request, approval=ap.id, code=e.code)
    db.commit()
    return approval_json(ap)


@router.post("/approvals/{approval_id}/cancel")
def cancel(approval_id: str, request: Request, user: User = Depends(verified_user), db: Session = Depends(get_db)):
    ap = db.get(PublishingApproval, approval_id)
    if not ap or ap.user_id != user.id:
        raise HTTPException(404, {"code": "not_found", "message": "Approval not found."})
    if ap.status != "approved":
        raise HTTPException(409, {"code": "not_cancellable", "message": "Only approvals that have not uploaded can be cancelled."})
    ap.status = "cancelled"
    audit(db, user.id, "publish.cancelled", request, approval=ap.id)
    db.commit()
    return approval_json(ap)
