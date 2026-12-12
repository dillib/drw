from typing import Optional

from sqlmodel import Session

from ..models import ActivityLog, DRW


def log(
    session: Session,
    drw: Optional[DRW],
    kind: str,
    action: str,
    details: str = "",
    task_id: Optional[str] = None,
) -> ActivityLog:
    entry = ActivityLog(
        drw_id=drw.id if drw else "",
        employee_id=drw.employee_id if drw else "",
        kind=kind,
        action=action,
        details=details,
        task_id=task_id,
    )
    session.add(entry)
    return entry
