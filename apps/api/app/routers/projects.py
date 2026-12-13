import json
import re

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import active_user, audit
from ..models import Project, User

router = APIRouter(prefix="/api/v1/projects", tags=["projects"])
ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
MAX_BYTES = 256 * 1024
MAX_PROJECTS = 500


def out(p: Project) -> dict:
    return {"id": p.client_id, "rev": p.rev, "updated_at": p.updated_at, "data": json.loads(p.data)}


def check(pid: str, data: dict) -> str:
    if not ID_RE.match(pid):
        raise HTTPException(422, {"code": "invalid_id", "message": "Invalid project id."})
    if not isinstance(data, dict) or data.get("id") != pid:
        raise HTTPException(422, {"code": "invalid_project", "message": "Project data must include its own id."})
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    if len(raw.encode()) > MAX_BYTES:
        raise HTTPException(413, {"code": "project_too_large", "message": "This project is too large to save (limit 256 KB)."})
    return raw


def count(db: Session, uid: str) -> int:
    return db.scalar(select(func.count()).select_from(Project).where(Project.user_id == uid)) or 0


@router.get("")
def list_projects(user: User = Depends(active_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Project).where(Project.user_id == user.id).order_by(Project.created_at.desc())).all()
    return [out(p) for p in rows]


class SaveIn(BaseModel):
    data: dict
    rev: int = 0  # the revision this change was based on; 0 for a new project


@router.put("/{pid}")
def save(pid: str, body: SaveIn, user: User = Depends(active_user), db: Session = Depends(get_db)):
    raw = check(pid, body.data)
    p = db.scalar(select(Project).where(Project.user_id == user.id, Project.client_id == pid))
    if p and body.rev != p.rev:
        raise HTTPException(409, {"code": "conflict", "message": "This project changed on another device.", "server": out(p)})
    if not p:
        if count(db, user.id) >= MAX_PROJECTS:
            raise HTTPException(413, {"code": "project_limit", "message": f"You can keep up to {MAX_PROJECTS} projects."})
        p = Project(user_id=user.id, client_id=pid, rev=0, data=raw)
        db.add(p)
    p.data, p.rev = raw, p.rev + 1
    p.title, p.status = str(body.data.get("title", ""))[:200], str(body.data.get("status", ""))[:32]
    db.commit()
    return {"id": pid, "rev": p.rev, "updated_at": p.updated_at}


@router.delete("/{pid}")
def remove(pid: str, request: Request, user: User = Depends(active_user), db: Session = Depends(get_db)):
    n = db.execute(delete(Project).where(Project.user_id == user.id, Project.client_id == pid)).rowcount
    if n:
        audit(db, user.id, "project.deleted", request, project=pid)
    db.commit()
    return {"deleted": bool(n)}


class ImportIn(BaseModel):
    projects: list[dict]


@router.post("/import")
def import_projects(body: ImportIn, request: Request, user: User = Depends(active_user), db: Session = Depends(get_db)):
    if len(body.projects) > 200:
        raise HTTPException(413, {"code": "too_many", "message": "Import at most 200 projects at a time."})
    have = set(db.scalars(select(Project.client_id).where(Project.user_id == user.id)))
    imported = skipped = 0
    for d in body.projects:
        pid = str(d.get("id", ""))
        if pid in have or count(db, user.id) >= MAX_PROJECTS:
            skipped += 1
            continue
        try:
            raw = check(pid, d)
        except HTTPException:
            skipped += 1
            continue
        db.add(Project(user_id=user.id, client_id=pid, data=raw, rev=1, title=str(d.get("title", ""))[:200], status=str(d.get("status", ""))[:32]))
        db.flush()
        have.add(pid)
        imported += 1
    audit(db, user.id, "project.imported", request, imported=imported, skipped=skipped)
    db.commit()
    return {"imported": imported, "skipped": skipped}
