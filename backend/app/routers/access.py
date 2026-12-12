from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, select

from ..deps import get_session
from ..models import AccessRequest, DRW
from ..serializers import request_out
from ..services import access, agent

router = APIRouter(prefix="/api/access-requests", tags=["access"])


class Decision(BaseModel):
    reviewer: str = "Dilli B"


@router.get("")
def list_requests(
    status: Optional[str] = None,
    limit: int = 60,
    session: Session = Depends(get_session),
):
    query = select(AccessRequest)
    if status:
        statuses = [value for value in status.split(",") if value]
        query = query.where(AccessRequest.status.in_(statuses))
    requests = session.exec(
        query.order_by(AccessRequest.created_at.desc()).limit(limit)
    ).all()
    workers = {drw.id: drw for drw in session.exec(select(DRW)).all()}
    return [request_out(req, workers.get(req.drw_id)) for req in requests]


@router.post("/{request_id}/approve")
def approve(
    request_id: str,
    decision: Decision = Decision(),
    session: Session = Depends(get_session),
):
    req, resume_task_id = access.approve_request(session, request_id, decision.reviewer)
    if not req:
        raise HTTPException(status_code=404, detail="Request not found or already decided")
    session.commit()
    if resume_task_id:
        agent.start_task_run(resume_task_id)
    drw = session.get(DRW, req.drw_id)
    return {
        "request": request_out(req, drw),
        "resumed_task_id": resume_task_id,
    }


@router.post("/{request_id}/reject")
def reject(
    request_id: str,
    decision: Decision = Decision(),
    session: Session = Depends(get_session),
):
    req, failed_task_id = access.reject_request(session, request_id, decision.reviewer)
    if not req:
        raise HTTPException(status_code=404, detail="Request not found or already decided")
    session.commit()
    drw = session.get(DRW, req.drw_id)
    return {"request": request_out(req, drw), "failed_task_id": failed_task_id}
