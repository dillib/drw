import json
import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from ..db import session_scope
from ..deps import get_session
from ..models import AccessRequest, DRW, Task
from ..serializers import iso, request_out, task_out
from ..services import agent

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


class TaskPayload(BaseModel):
    drw_id: str
    title: str = Field(min_length=1, max_length=180)
    description: str = Field(min_length=1, max_length=6000)


def _workers(session: Session) -> dict[str, DRW]:
    return {drw.id: drw for drw in session.exec(select(DRW)).all()}


@router.get("")
def list_tasks(
    status: Optional[str] = None,
    drw_id: Optional[str] = None,
    limit: int = 80,
    session: Session = Depends(get_session),
):
    query = select(Task)
    if status:
        statuses = [value for value in status.split(",") if value]
        query = query.where(Task.status.in_(statuses))
    if drw_id:
        query = query.where(Task.drw_id == drw_id)
    tasks = session.exec(
        query.order_by(Task.created_at.desc()).limit(limit)
    ).all()
    workers = _workers(session)
    return [task_out(task, workers.get(task.drw_id)) for task in tasks]


@router.post("", status_code=201)
def create_task(payload: TaskPayload, session: Session = Depends(get_session)):
    drw = session.get(DRW, payload.drw_id)
    if not drw:
        raise HTTPException(status_code=404, detail="Worker not found")
    if drw.status != "active":
        raise HTTPException(
            status_code=409, detail=f"{drw.name} is {drw.status} and cannot take work"
        )
    if drw.computer_status != "ready":
        raise HTTPException(
            status_code=409, detail="This worker's computer is still provisioning"
        )

    task = Task(
        drw_id=drw.id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        status="queued",
    )
    session.add(task)
    session.commit()
    agent.start_task_run(task.id)
    return task_out(task, drw, include_steps=True)


@router.get("/{task_id}")
def get_task(task_id: str, session: Session = Depends(get_session)):
    task = session.get(Task, task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    drw = session.get(DRW, task.drw_id)
    payload = task_out(task, drw, include_steps=True)
    request = session.exec(
        select(AccessRequest)
        .where(AccessRequest.task_id == task.id)
        .order_by(AccessRequest.created_at.desc())
    ).first()
    payload["access_request"] = request_out(request, drw) if request else None
    return payload


@router.get("/{task_id}/events")
def task_events(task_id: str, session: Session = Depends(get_session)):
    if not session.get(Task, task_id):
        raise HTTPException(status_code=404, detail="Task not found")

    def stream():
        previous: Optional[str] = None
        deadline = time.time() + 300
        tick = 0
        while time.time() < deadline:
            with session_scope() as live:
                task = live.get(Task, task_id)
                if task is None:
                    break
                drw = live.get(DRW, task.drw_id)
                request = live.exec(
                    select(AccessRequest)
                    .where(AccessRequest.task_id == task.id)
                    .order_by(AccessRequest.created_at.desc())
                ).first()
                payload = {
                    "status": task.status,
                    "steps": task.steps or [],
                    "result": task.result,
                    "completed_at": iso(task.completed_at),
                    "access_request": request_out(request, drw) if request else None,
                }
            encoded = json.dumps(payload, default=str)
            if encoded != previous:
                yield f"event: update\ndata: {encoded}\n\n"
                previous = encoded
            if payload["status"] in ("completed", "failed"):
                break
            tick += 1
            if tick % 10 == 0:
                yield ": keep-alive\n\n"
            time.sleep(0.3)
        yield "event: end\ndata: {}\n\n"

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
