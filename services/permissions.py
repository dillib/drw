"""Permission checking and Access Request system."""

from models.schemas import (
    DRW,
    Permission,
    AccessRequest,
    AccessRequestStatus,
    ActivityLog,
)
from services.identity import get_drw, update_drw
from datetime import datetime
import json
from pathlib import Path

DATA_DIR = Path(__file__).parent.parent / "data"
REQUESTS_FILE = DATA_DIR / "access_requests.json"
LOGS_FILE = DATA_DIR / "activity_logs.json"


def _load_requests() -> list[dict]:
    if not REQUESTS_FILE.exists():
        return []
    with open(REQUESTS_FILE, "r") as f:
        return json.load(f)


def _save_requests(reqs: list[dict]):
    with open(REQUESTS_FILE, "w") as f:
        json.dump(reqs, f, indent=2, default=str)


def _load_logs() -> list[dict]:
    if not LOGS_FILE.exists():
        return []
    with open(LOGS_FILE, "r") as f:
        return json.load(f)


def _save_logs(logs: list[dict]):
    with open(LOGS_FILE, "w") as f:
        json.dump(logs, f, indent=2, default=str)


def has_permission(drw: DRW, permission: Permission) -> bool:
    return permission in drw.base_permissions


def request_access(
    drw: DRW,
    permission: Permission,
    reason: str,
    context: str = "",
) -> AccessRequest:
    """DRW raises a formal access request (just like a human employee)."""
    req = AccessRequest(
        drw_id=drw.id,
        employee_id=drw.employee_id,
        requested_permission=permission,
        reason=reason,
        context=context,
        status=AccessRequestStatus.PENDING,
    )

    reqs = _load_requests()
    reqs.append(req.model_dump())
    _save_requests(reqs)

    log_activity(
        drw,
        action="access_request_created",
        details=f"Requested {permission.value}: {reason}",
    )

    return req


def list_pending_requests() -> list[AccessRequest]:
    raw = _load_requests()
    return [
        AccessRequest(**r)
        for r in raw
        if r["status"] == AccessRequestStatus.PENDING.value
    ]


def approve_request(request_id: str, reviewed_by: str = "manager") -> AccessRequest | None:
    reqs = _load_requests()
    for i, r in enumerate(reqs):
        if r["id"] == request_id:
            r["status"] = AccessRequestStatus.APPROVED.value
            r["reviewed_at"] = datetime.utcnow().isoformat()
            r["reviewed_by"] = reviewed_by
            reqs[i] = r

            # Grant the permission to the DRW
            drw = get_drw(r["drw_id"])
            if drw:
                perm = Permission(r["requested_permission"])
                if perm not in drw.base_permissions:
                    drw.base_permissions.append(perm)
                    update_drw(drw)

                log_activity(
                    drw,
                    action="access_request_approved",
                    details=f"Granted {perm.value} by {reviewed_by}",
                )

            _save_requests(reqs)
            return AccessRequest(**r)
    return None


def reject_request(request_id: str, reviewed_by: str = "manager") -> AccessRequest | None:
    reqs = _load_requests()
    for i, r in enumerate(reqs):
        if r["id"] == request_id:
            r["status"] = AccessRequestStatus.REJECTED.value
            r["reviewed_at"] = datetime.utcnow().isoformat()
            r["reviewed_by"] = reviewed_by
            reqs[i] = r
            _save_requests(reqs)

            drw = get_drw(r["drw_id"])
            if drw:
                log_activity(
                    drw,
                    action="access_request_rejected",
                    details=f"Rejected {r['requested_permission']} by {reviewed_by}",
                )
            return AccessRequest(**r)
    return None


def log_activity(drw: DRW, action: str, details: str):
    log = ActivityLog(
        drw_id=drw.id,
        employee_id=drw.employee_id,
        action=action,
        details=details,
    )
    logs = _load_logs()
    logs.append(log.model_dump())
    _save_logs(logs)


def get_activity_logs(drw_id: str | None = None, limit: int = 50) -> list[ActivityLog]:
    logs = _load_logs()
    if drw_id:
        logs = [l for l in logs if l["drw_id"] == drw_id or l["employee_id"] == drw_id]
    logs = sorted(logs, key=lambda x: x["timestamp"], reverse=True)[:limit]
    return [ActivityLog(**l) for l in logs]
