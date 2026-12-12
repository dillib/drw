from fastapi import APIRouter, Depends
from sqlmodel import Session

from ..catalog import DEPARTMENTS, PERMISSIONS, PRESETS, RISK_ORDER
from ..deps import get_session

router = APIRouter(prefix="/api", tags=["meta"])


@router.get("/meta")
def meta(session: Session = Depends(get_session)):
    return {
        "workspace": {
            "name": "DRW Operations",
            "plan": "Internal preview",
            "manager": {"name": "Dilli B", "role": "Operations director"},
        },
        "permissions": PERMISSIONS,
        "presets": PRESETS,
        "departments": DEPARTMENTS,
        "risk_order": RISK_ORDER,
        "demo": True,
    }
