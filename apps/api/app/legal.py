"""Legal documents are Markdown files in /legal with a front matter block:

---
kind: terms
version: 2026-12-13
material: true
---

Publishing a new version with material: true makes every user accept it again
before they can use protected features.
"""
import hashlib
import os
import re
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .models import LegalAcceptance, LegalDocument

FM = re.compile(r"^---\n(.*?)\n---\n", re.S)


def read_file(kind: str) -> dict:
    path = os.path.join(settings.legal_dir, f"{kind}.md")
    with open(path, encoding="utf-8") as f:
        text = f.read()
    m = FM.match(text)
    meta = dict(line.split(":", 1) for line in m.group(1).splitlines() if ":" in line)
    meta = {k.strip(): v.strip() for k, v in meta.items()}
    body = text[m.end():]
    return {"kind": kind, "version": meta["version"], "material": meta.get("material", "true") == "true",
            "body": body, "sha256": hashlib.sha256(body.encode()).hexdigest()}


def sync_documents(db: Session):
    """Register the current file versions. Editing text without changing the version is refused."""
    for kind in ("terms", "privacy"):
        f = read_file(kind)
        doc = db.scalar(select(LegalDocument).where(LegalDocument.kind == kind, LegalDocument.version == f["version"]))
        if doc and doc.content_sha256 != f["sha256"]:
            raise RuntimeError(f"{kind}.md changed but its version did not. Give the new text a new version.")
        if not doc:
            db.add(LegalDocument(kind=kind, version=f["version"], content_sha256=f["sha256"], material=f["material"],
                                 effective_at=datetime.now(timezone.utc)))
    db.commit()


def current(db: Session, kind: str) -> LegalDocument:
    return db.scalar(select(LegalDocument).where(LegalDocument.kind == kind).order_by(LegalDocument.effective_at.desc()))


def required_document(db: Session, kind: str) -> LegalDocument:
    """The newest version that was marked material: the one users must have accepted."""
    return db.scalar(select(LegalDocument).where(LegalDocument.kind == kind, LegalDocument.material.is_(True))
                     .order_by(LegalDocument.effective_at.desc()))


def missing_acceptances(db: Session, user_id: str) -> list[dict]:
    out = []
    for kind in ("terms", "privacy"):
        req = required_document(db, kind)
        if not req:
            continue
        ok = db.scalar(select(LegalAcceptance.id).where(LegalAcceptance.user_id == user_id, LegalAcceptance.document_id == req.id))
        if not ok:
            cur = current(db, kind)
            out.append({"kind": kind, "version": cur.version})
    return out


def accept(db: Session, user_id: str, kind: str, version: str, ip: str | None, ua: str | None) -> LegalDocument:
    doc = current(db, kind)
    if not doc or doc.version != version:
        raise ValueError(f"The {kind} you saw is out of date. Reload and review the current version.")
    exists = db.scalar(select(LegalAcceptance).where(LegalAcceptance.user_id == user_id, LegalAcceptance.document_id == doc.id))
    if not exists:
        db.add(LegalAcceptance(user_id=user_id, document_id=doc.id, ip=ip, user_agent=(ua or "")[:300]))
    return doc
