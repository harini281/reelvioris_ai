import json
import os
import re

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import active_user, audit
from ..models import Project, RenderJob, User
from ..render import jobs
from ..render.engine import RenderError, spec_from_project

router = APIRouter(prefix="/api/v1", tags=["renders"])


def job_json(j: RenderJob) -> dict:
    return {"id": j.id, "project_id": j.project_id, "project_rev": j.project_rev, "status": j.status, "progress": j.progress,
            "stage": j.stage, "error": j.error, "notes": [n for n in (j.notes or "").split("\n") if n], "narration": j.narration,
            "duration_s": j.duration_s, "size_bytes": j.size_bytes, "created_at": j.created_at, "finished_at": j.finished_at,
            "video_url": f"/api/v1/render-jobs/{j.id}/video" if j.status == "done" else None}


def owned_job(db: Session, user: User, job_id: str) -> RenderJob:
    j = db.get(RenderJob, job_id)
    if not j or j.user_id != user.id:
        raise HTTPException(404, {"code": "not_found", "message": "Render not found."})
    return j


@router.post("/projects/{pid}/render", status_code=202)
def start_render(pid: str, request: Request, user: User = Depends(active_user), db: Session = Depends(get_db)):
    p = db.scalar(select(Project).where(Project.user_id == user.id, Project.client_id == pid))
    if not p:
        raise HTTPException(404, {"code": "project_not_saved", "message": "Save this project to your account before rendering. Wait for 'Saved to your account' and try again."})
    try:
        spec = spec_from_project(json.loads(p.data))
    except RenderError as e:
        raise HTTPException(422, {"code": "not_renderable", "message": str(e)})
    h = spec.hash()
    active = db.scalar(select(RenderJob).where(RenderJob.user_id == user.id, RenderJob.status.in_(["queued", "rendering"])))
    if active:
        if active.project_id == pid:
            return job_json(active)
        raise HTTPException(409, {"code": "render_busy", "message": "Another video is rendering. Wait for it to finish or cancel it."})
    cached = db.scalar(select(RenderJob).where(RenderJob.user_id == user.id, RenderJob.project_id == pid, RenderJob.spec_hash == h,
                                               RenderJob.status == "done").order_by(RenderJob.created_at.desc()))
    if cached and cached.output_path and os.path.exists(cached.output_path):
        return job_json(cached)  # nothing changed since the last render
    j = RenderJob(user_id=user.id, project_id=pid, project_rev=p.rev, spec_hash=h)
    db.add(j)
    audit(db, user.id, "render.started", request, project=pid)
    db.commit()
    jobs.submit(j.id)
    return job_json(j)


@router.get("/render-jobs/{job_id}")
def get_job(job_id: str, user: User = Depends(active_user), db: Session = Depends(get_db)):
    return job_json(owned_job(db, user, job_id))


@router.get("/projects/{pid}/renders")
def list_jobs(pid: str, user: User = Depends(active_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(RenderJob).where(RenderJob.user_id == user.id, RenderJob.project_id == pid).order_by(RenderJob.created_at.desc()).limit(10)).all()
    return [job_json(j) for j in rows]


@router.post("/render-jobs/{job_id}/cancel")
def cancel(job_id: str, user: User = Depends(active_user), db: Session = Depends(get_db)):
    j = owned_job(db, user, job_id)
    if j.status not in ("queued", "rendering"):
        raise HTTPException(409, {"code": "not_running", "message": "This render is not running."})
    j.status, j.stage = "cancelled", "Cancelling"
    db.commit()
    return job_json(j)


@router.get("/render-jobs/{job_id}/video")
def video(job_id: str, download: bool = False, user: User = Depends(active_user), db: Session = Depends(get_db)):
    j = owned_job(db, user, job_id)
    root = jobs.render_root()
    if j.status != "done" or not j.output_path or not os.path.realpath(j.output_path).startswith(root + os.sep) or not os.path.exists(j.output_path):
        raise HTTPException(404, {"code": "no_video", "message": "This render has no video file."})
    name = re.sub(r"[^A-Za-z0-9 _-]", "", j.project_id)[:40] or "video"
    return FileResponse(j.output_path, media_type="video/mp4", filename=f"reelforge-{name}.mp4",
                        content_disposition_type="attachment" if download else "inline")
