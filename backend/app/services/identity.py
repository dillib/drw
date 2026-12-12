import threading
import time
from datetime import datetime

from sqlmodel import Session, select

from ..catalog import normalize_permissions
from ..db import session_scope
from ..models import DRW
from . import activity
from ..timeutil import iso_z, utcnow


def next_employee_id(session: Session) -> str:
    ids = session.exec(select(DRW.employee_id)).all()
    numbers = []
    for employee_id in ids:
        parts = employee_id.split("-", 1)
        if len(parts) == 2 and parts[1].isdigit():
            numbers.append(int(parts[1]))
    return f"DRW-{max(numbers, default=1000) + 1}"


def build_computer(employee_id: str, index: int) -> tuple[str, dict]:
    slug = employee_id.lower()
    computer_id = f"vm-{slug}"
    meta = {
        "hostname": f"{slug}.drw.internal",
        "os": "Ubuntu 24.04 LTS · Browser desktop",
        "region": "us-east-1",
        "cpu": 4,
        "memory_gb": 16,
        "disk_gb": 128,
        "ip": f"10.24.{index // 200}.{10 + index % 200}",
        "image": "drw-workstation-24.04",
        "provisioned_at": iso_z(utcnow()),
    }
    return computer_id, meta


def hire(
    session: Session,
    *,
    name: str,
    role: str,
    department: str,
    manager: str,
    permissions: list[str],
) -> DRW:
    employee_id = next_employee_id(session)
    count = len(session.exec(select(DRW)).all())
    computer_id, meta = build_computer(employee_id, count)

    drw = DRW(
        employee_id=employee_id,
        name=name.strip(),
        role=role.strip(),
        department=department,
        manager=manager.strip(),
        permissions=normalize_permissions(permissions),
        computer_id=computer_id,
        computer_status="provisioning",
        computer_meta=meta,
    )
    session.add(drw)
    session.flush()
    activity.log(
        session,
        drw,
        "hire",
        "Worker hired",
        f"{drw.name} joined {department} as {role} · {len(drw.permissions)} base permissions",
    )
    session.commit()
    _provision_async(drw.id)
    return drw


def _provision_async(drw_id: str, delay: float = 2.6) -> None:
    threading.Thread(
        target=_provision, args=(drw_id, delay), daemon=True
    ).start()


def _provision(drw_id: str, delay: float) -> None:
    time.sleep(delay)
    with session_scope() as session:
        drw = session.get(DRW, drw_id)
        if not drw or drw.computer_status != "provisioning":
            return
        drw.computer_status = "ready"
        session.add(drw)
        activity.log(
            session,
            drw,
            "computer",
            "Computer online",
            f"{drw.computer_id} finished provisioning and is accepting tasks",
        )
