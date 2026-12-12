from typing import Optional

from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from ..deps import get_session
from ..models import ActivityLog, DRW
from ..serializers import activity_out

router = APIRouter(prefix="/api/activity", tags=["activity"])


@router.get("")
def list_activity(
    kind: Optional[str] = None,
    drw_id: Optional[str] = None,
    limit: int = 80,
    session: Session = Depends(get_session),
):
    query = select(ActivityLog).order_by(ActivityLog.timestamp.desc()).limit(min(limit, 300))
    entries = session.exec(query).all()
    if kind:
        kinds = {value for value in kind.split(",") if value}
        entries = [entry for entry in entries if entry.kind in kinds]
    if drw_id:
        entries = [entry for entry in entries if entry.drw_id == drw_id]
    workers = {drw.id: drw for drw in session.exec(select(DRW)).all()}
    return [activity_out(entry, workers.get(entry.drw_id)) for entry in entries]
