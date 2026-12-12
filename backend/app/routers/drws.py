from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from ..catalog import normalize_permissions, permission_risk
from ..deps import get_session
from ..models import ActivityLog, DRW
from ..serializers import drw_out, iso
from ..services import activity, identity

router = APIRouter(prefix="/api/drws", tags=["drws"])


class HirePayload(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    role: str = Field(min_length=1, max_length=120)
    department: str = "Operations"
    manager: str = ""
    permissions: list[str] = []


class UpdatePayload(BaseModel):
    status: Optional[str] = None
    permissions: Optional[list[str]] = None
    role: Optional[str] = None
    department: Optional[str] = None
    manager: Optional[str] = None


def _get(session: Session, drw_id: str) -> DRW:
    drw = session.get(DRW, drw_id)
    if not drw:
        for candidate in session.exec(select(DRW)).all():
            if candidate.employee_id.lower() == drw_id.lower():
                return candidate
        raise HTTPException(status_code=404, detail="Worker not found")
    return drw


@router.get("")
def list_drws(
    status: Optional[str] = None,
    q: Optional[str] = None,
    session: Session = Depends(get_session),
):
    workers = session.exec(select(DRW).order_by(DRW.created_at)).all()
    if status:
        workers = [w for w in workers if w.status == status]
    if q:
        needle = q.lower()
        workers = [
            w
            for w in workers
            if needle in w.name.lower()
            or needle in w.role.lower()
            or needle in w.employee_id.lower()
            or needle in w.department.lower()
        ]
    return [drw_out(w) for w in workers]


@router.post("", status_code=201)
def hire(payload: HirePayload, session: Session = Depends(get_session)):
    drw = identity.hire(
        session,
        name=payload.name,
        role=payload.role,
        department=payload.department or "Operations",
        manager=payload.manager,
        permissions=payload.permissions,
    )
    return drw_out(drw)


@router.get("/{drw_id}")
def get_drw(drw_id: str, session: Session = Depends(get_session)):
    return drw_out(_get(session, drw_id))


@router.patch("/{drw_id}")
def update_drw(
    drw_id: str, payload: UpdatePayload, session: Session = Depends(get_session)
):
    drw = _get(session, drw_id)
    if payload.role:
        drw.role = payload.role
    if payload.department:
        drw.department = payload.department
    if payload.manager is not None:
        drw.manager = payload.manager
    if payload.status:
        if payload.status not in ("active", "paused", "terminated"):
            raise HTTPException(status_code=400, detail="Unknown status")
        if payload.status != drw.status:
            activity.log(
                session,
                drw,
                "status",
                "Status changed",
                f"{drw.status} → {payload.status}",
            )
            drw.status = payload.status
    if payload.permissions is not None:
        granted = normalize_permissions(payload.permissions)
        added = [p for p in granted if p not in drw.permissions]
        removed = [p for p in drw.permissions if p not in granted]
        drw.permissions = granted
        for permission in added:
            activity.log(
                session, drw, "access", "Permission granted", f"{permission} added by Dilli B"
            )
        for permission in removed:
            activity.log(
                session, drw, "access", "Permission revoked", f"{permission} removed by Dilli B"
            )
    session.add(drw)
    session.commit()
    return drw_out(drw)


@router.get("/{drw_id}/activity")
def drw_activity(
    drw_id: str, limit: int = 40, session: Session = Depends(get_session)
):
    drw = _get(session, drw_id)
    logs = session.exec(
        select(ActivityLog)
        .where(ActivityLog.drw_id == drw.id)
        .order_by(ActivityLog.timestamp.desc())
        .limit(limit)
    ).all()
    return [
        {
            "id": log.id,
            "kind": log.kind,
            "action": log.action,
            "details": log.details,
            "task_id": log.task_id,
            "timestamp": iso(log.timestamp),
        }
        for log in logs
    ]


@router.get("/{drw_id}/risk")
def drw_risk(drw_id: str, session: Session = Depends(get_session)):
    drw = _get(session, drw_id)
    return {"risk": permission_risk(drw.permissions)}
