from datetime import datetime
from typing import Optional

from sqlmodel import Session

from ..catalog import PERMISSION_MAP
from ..models import AccessRequest, DRW, Task
from . import activity
from ..timeutil import iso_z, utcnow


def raise_request(
    session: Session,
    drw: DRW,
    *,
    permission: str,
    reason: str,
    context: str = "",
    task_id: Optional[str] = None,
) -> AccessRequest:
    meta = PERMISSION_MAP.get(permission, {})
    req = AccessRequest(
        drw_id=drw.id,
        employee_id=drw.employee_id,
        permission=permission,
        reason=reason,
        context=context,
        task_id=task_id,
        status="pending",
    )
    session.add(req)
    session.flush()
    activity.log(
        session,
        drw,
        "access",
        "Access requested",
        f"{meta.get('label', permission)} · {reason}",
        task_id=task_id,
    )
    return req


def approve_request(
    session: Session, request_id: str, reviewer: str = "Dilli B"
) -> tuple[Optional[AccessRequest], Optional[str]]:
    req = session.get(AccessRequest, request_id)
    if not req or req.status != "pending":
        return None, None

    req.status = "approved"
    req.reviewed_at = utcnow()
    req.reviewed_by = reviewer
    session.add(req)

    drw = session.get(DRW, req.drw_id)
    if drw and req.permission not in drw.permissions:
        drw.permissions = [*drw.permissions, req.permission]
        session.add(drw)

    label = PERMISSION_MAP.get(req.permission, {}).get("label", req.permission)
    if drw:
        activity.log(
            session,
            drw,
            "access",
            "Access granted",
            f"{label} approved by {reviewer}",
            task_id=req.task_id,
        )

    resume_task_id = None
    if req.task_id:
        task = session.get(Task, req.task_id)
        if task and task.status == "awaiting_access":
            resume_task_id = task.id

    session.flush()
    return req, resume_task_id


def reject_request(
    session: Session, request_id: str, reviewer: str = "Dilli B"
) -> tuple[Optional[AccessRequest], Optional[str]]:
    req = session.get(AccessRequest, request_id)
    if not req or req.status != "pending":
        return None, None

    req.status = "rejected"
    req.reviewed_at = utcnow()
    req.reviewed_by = reviewer
    session.add(req)

    drw = session.get(DRW, req.drw_id)
    label = PERMISSION_MAP.get(req.permission, {}).get("label", req.permission)
    failed_task_id = None
    if req.task_id:
        task = session.get(Task, req.task_id)
        if task and task.status == "awaiting_access":
            task.status = "failed"
            task.completed_at = utcnow()
            task.result = (
                f"Access to **{label}** was declined by {reviewer}. "
                "The worker stopped and left its draft in the task timeline."
            )
            session.add(task)
            failed_task_id = task.id

    if drw:
        activity.log(
            session,
            drw,
            "access",
            "Access declined",
            f"{label} declined by {reviewer}",
            task_id=req.task_id,
        )

    session.flush()
    return req, failed_task_id
