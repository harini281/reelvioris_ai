from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import legal
from ..db import get_db
from ..deps import audit, client_ip, current_user
from ..models import LegalAcceptance, PrivacyConsent, User

router = APIRouter(prefix="/api/v1/legal", tags=["legal"])


@router.get("/{kind}")
def get_doc(kind: str):
    if kind not in ("terms", "privacy"):
        raise HTTPException(404, {"code": "not_found", "message": "Unknown document."})
    f = legal.read_file(kind)
    return {"kind": kind, "version": f["version"], "markdown": f["body"]}


class AcceptIn(BaseModel):
    kind: str
    version: str


@router.post("/accept")
def accept(body: AcceptIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if body.kind not in ("terms", "privacy"):
        raise HTTPException(422, {"code": "invalid_kind", "message": "Unknown document."})
    try:
        doc = legal.accept(db, user.id, body.kind, body.version, client_ip(request), request.headers.get("user-agent"))
    except ValueError as e:
        raise HTTPException(409, {"code": "legal_version_changed", "message": str(e)})
    if body.kind == "privacy":
        db.add(PrivacyConsent(user_id=user.id, purpose="privacy_ack", granted=True, document_version=doc.version))
    audit(db, user.id, f"legal.accept_{body.kind}", request, version=doc.version)
    db.commit()
    return {"needs_acceptance": legal.missing_acceptances(db, user.id)}


@router.get("/history/me")
def history(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(LegalAcceptance).where(LegalAcceptance.user_id == user.id).order_by(LegalAcceptance.accepted_at.desc())).all()
    return [{"kind": r.document.kind, "version": r.document.version, "accepted_at": r.accepted_at} for r in rows]
