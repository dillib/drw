"""Identity & Computer provisioning for DRWs."""

from models.schemas import DRW, DRWStatus, Permission
from datetime import datetime
import json
import os
from pathlib import Path

DATA_DIR = Path(__file__).parent.parent / "data"
DATA_DIR.mkdir(exist_ok=True)
DRWS_FILE = DATA_DIR / "drws.json"


def _load_drws() -> list[dict]:
    if not DRWS_FILE.exists():
        return []
    with open(DRWS_FILE, "r") as f:
        return json.load(f)


def _save_drws(drws: list[dict]):
    with open(DRWS_FILE, "w") as f:
        json.dump(drws, f, indent=2, default=str)


def generate_employee_id() -> str:
    """Generate a unique Employee ID like DRW-4821."""
    existing = _load_drws()
    next_num = len(existing) + 1001
    return f"DRW-{next_num}"


def provision_computer(employee_id: str) -> dict:
    """Simulate provisioning a dedicated computer for the DRW."""
    computer_id = f"vm-{employee_id.lower()}"
    return {
        "computer_id": computer_id,
        "status": "ready",
        "hostname": f"{employee_id.lower()}.drw.internal",
        "os": "Ubuntu 24.04 + Browser Desktop",
        "provisioned_at": datetime.utcnow().isoformat(),
    }


def create_drw(
    name: str,
    role: str,
    department: str = "Operations",
    manager: str = "",
    base_permissions: list[Permission] | None = None,
) -> DRW:
    if base_permissions is None:
        # Sensible defaults for knowledge-work DRWs
        base_permissions = [
            Permission.BROWSER,
            Permission.DOCUMENT_READ,
            Permission.EMAIL_READ,
        ]

    employee_id = generate_employee_id()
    computer = provision_computer(employee_id)

    drw = DRW(
        employee_id=employee_id,
        name=name,
        role=role,
        department=department,
        manager=manager,
        status=DRWStatus.ACTIVE,
        base_permissions=base_permissions,
        computer_id=computer["computer_id"],
        computer_status=computer["status"],
    )

    drws = _load_drws()
    drws.append(drw.model_dump())
    _save_drws(drws)

    return drw


def list_drws() -> list[DRW]:
    raw = _load_drws()
    return [DRW(**d) for d in raw]


def get_drw(drw_id: str) -> DRW | None:
    for d in _load_drws():
        if d["id"] == drw_id or d["employee_id"] == drw_id:
            return DRW(**d)
    return None


def update_drw(drw: DRW):
    drws = _load_drws()
    for i, d in enumerate(drws):
        if d["id"] == drw.id:
            drws[i] = drw.model_dump()
            break
    _save_drws(drws)
