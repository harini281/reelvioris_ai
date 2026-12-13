"""Run render jobs in a background worker thread and keep their state in the database.

One worker thread renders one video at a time. Move this to a dedicated worker
process (Celery or RQ with Redis) before running several API servers.
"""
import json
import logging
import os
import shutil
import threading
import time
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import select, update

from ..config import settings
from ..db import SessionLocal
from ..models import Project, RenderJob, now
from .engine import Cancelled, RenderError, render, spec_from_project

log = logging.getLogger("reelforge.render")
_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="render")
_lock = threading.Lock()
KEEP_PER_PROJECT = 3


def render_root() -> str:
    return os.path.realpath(os.path.join(settings.storage_dir, "renders"))


def recover_after_restart():
    """Jobs that were running when the server stopped did not finish; say so instead of showing stale progress."""
    with SessionLocal() as db:
        db.execute(update(RenderJob).where(RenderJob.status.in_(["queued", "rendering"]))
                   .values(status="failed", error="The server restarted before this render finished. Start it again.", finished_at=now()))
        db.commit()


def submit(job_id: str):
    _pool.submit(_run, job_id)


def _set(job_id: str, **vals):
    with SessionLocal() as db:
        db.execute(update(RenderJob).where(RenderJob.id == job_id).values(**vals))
        db.commit()


def _cancel_requested(job_id: str) -> bool:
    with SessionLocal() as db:
        return db.scalar(select(RenderJob.status).where(RenderJob.id == job_id)) == "cancelled"


def _prune(user_id: str, project_id: str):
    with SessionLocal() as db:
        jobs = db.scalars(select(RenderJob).where(RenderJob.user_id == user_id, RenderJob.project_id == project_id, RenderJob.status == "done")
                          .order_by(RenderJob.created_at.desc())).all()
        for j in jobs[KEEP_PER_PROJECT:]:
            if j.output_path:
                shutil.rmtree(os.path.dirname(j.output_path), ignore_errors=True)
            j.status, j.output_path, j.error = "expired", None, "Older render removed to save space. Render again if you need it."
        db.commit()


def _run(job_id: str):
    with SessionLocal() as db:
        job = db.get(RenderJob, job_id)
        if not job or job.status != "queued":
            return
        proj = db.scalar(select(Project).where(Project.user_id == job.user_id, Project.client_id == job.project_id))
        data = json.loads(proj.data) if proj else None
        user_id, project_id = job.user_id, job.project_id
    if data is None:
        _set(job_id, status="failed", error="The project was deleted before rendering started.", finished_at=now())
        return
    work = os.path.join(render_root(), user_id, job_id)
    out = os.path.join(work, "video.mp4")
    _set(job_id, status="rendering", started_at=now(), stage="Starting", progress=0.0)
    last = [0.0]

    def report(frac: float, stage: str):
        t = time.monotonic()
        if t - last[0] >= 0.5 or frac >= 0.99:
            last[0] = t
            if _cancel_requested(job_id):
                return False
            _set(job_id, progress=round(frac, 4), stage=stage[:120])
        return True

    try:
        spec = spec_from_project(data)
        res = render(spec, os.path.join(work, "tmp"), out, report)
        shutil.rmtree(os.path.join(work, "tmp"), ignore_errors=True)
        _set(job_id, status="done", progress=1.0, stage="Finished", output_path=out, duration_s=res["duration"], size_bytes=res["size"],
             narration=res["narration"], notes="\n".join(res["notes"]), finished_at=now())
        _prune(user_id, project_id)
    except Cancelled:
        shutil.rmtree(work, ignore_errors=True)
        _set(job_id, status="cancelled", stage="Cancelled", finished_at=now())
    except RenderError as e:
        shutil.rmtree(work, ignore_errors=True)
        _set(job_id, status="failed", error=str(e), finished_at=now())
    except Exception as e:  # unexpected: keep the message short and log the details
        log.exception("render %s failed", job_id)
        shutil.rmtree(work, ignore_errors=True)
        _set(job_id, status="failed", error=f"Rendering failed unexpectedly ({type(e).__name__}). Try again.", finished_at=now())
