from datetime import datetime, timezone
from typing import Optional

from .catalog import PERMISSION_MAP, permission_risk
from .models import AccessRequest, ActivityLog, DRW, Task


def iso(value: Optional[datetime]) -> Optional[str]:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


def drw_summary(drw: DRW) -> dict:
    return {
        "id": drw.id,
        "employee_id": drw.employee_id,
        "name": drw.name,
        "role": drw.role,
        "department": drw.department,
        "status": drw.status,
    }


def drw_out(drw: DRW) -> dict:
    return {
        **drw_summary(drw),
        "manager": drw.manager,
        "permissions": drw.permissions,
        "risk": permission_risk(drw.permissions),
        "computer": {
            **(drw.computer_meta or {}),
            "id": drw.computer_id,
            "status": drw.computer_status,
        },
        "memory": drw.memory,
        "total_tasks_completed": drw.total_tasks_completed,
        "created_at": iso(drw.created_at),
    }


def task_out(task: Task, drw: Optional[DRW] = None, include_steps: bool = False) -> dict:
    payload = {
        "id": task.id,
        "drw_id": task.drw_id,
        "title": task.title,
        "description": task.description,
        "status": task.status,
        "result": task.result,
        "created_at": iso(task.created_at),
        "started_at": iso(task.started_at),
        "completed_at": iso(task.completed_at),
        "step_count": len(task.steps or []),
        "worker": drw_summary(drw) if drw else None,
    }
    if include_steps:
        payload["steps"] = task.steps or []
    return payload


def request_out(req: AccessRequest, drw: Optional[DRW] = None) -> dict:
    meta = PERMISSION_MAP.get(req.permission, {})
    return {
        "id": req.id,
        "drw_id": req.drw_id,
        "employee_id": req.employee_id,
        "permission": req.permission,
        "permission_label": meta.get("label", req.permission),
        "permission_group": meta.get("group", "Other"),
        "risk": meta.get("risk", "medium"),
        "reason": req.reason,
        "context": req.context,
        "status": req.status,
        "task_id": req.task_id,
        "created_at": iso(req.created_at),
        "reviewed_at": iso(req.reviewed_at),
        "reviewed_by": req.reviewed_by,
        "worker": drw_summary(drw) if drw else None,
    }


def activity_out(entry: ActivityLog, drw: Optional[DRW] = None) -> dict:
    return {
        "id": entry.id,
        "drw_id": entry.drw_id,
        "employee_id": entry.employee_id,
        "kind": entry.kind,
        "action": entry.action,
        "details": entry.details,
        "task_id": entry.task_id,
        "timestamp": iso(entry.timestamp),
        "worker": drw_summary(drw) if drw else None,
    }
