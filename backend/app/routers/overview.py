from collections import Counter
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from ..deps import get_session
from ..models import AccessRequest, ActivityLog, DRW, Task
from ..seed import reset as reset_demo
from ..serializers import activity_out, drw_out, iso, request_out, task_out
from ..timeutil import as_naive_utc, utcnow

router = APIRouter(prefix="/api", tags=["overview"])


def _collect(session: Session):
    return (
        session.exec(select(DRW).order_by(DRW.created_at)).all(),
        session.exec(select(Task)).all(),
        session.exec(select(AccessRequest)).all(),
    )


@router.get("/stats")
def stats(session: Session = Depends(get_session)):
    workers, tasks, requests = _collect(session)
    return {
        "workforce": len(workers),
        "active": sum(1 for w in workers if w.status == "active"),
        "pending_requests": sum(1 for r in requests if r.status == "pending"),
        "running_tasks": sum(1 for t in tasks if t.status == "running"),
        "awaiting_tasks": sum(1 for t in tasks if t.status == "awaiting_access"),
        "tasks_completed": sum(1 for t in tasks if t.status == "completed"),
        "computers_ready": sum(1 for w in workers if w.computer_status == "ready"),
    }


@router.get("/overview")
def overview(session: Session = Depends(get_session)):
    workers, tasks, requests = _collect(session)
    now = utcnow()
    by_id = {drw.id: drw for drw in workers}

    completed = [t for t in tasks if t.status == "completed" and t.completed_at]
    pending = sorted(
        [r for r in requests if r.status == "pending"], key=lambda r: r.created_at
    )

    today = now.date()
    days = [today - timedelta(days=offset) for offset in range(13, -1, -1)]
    counts = {day.isoformat(): 0 for day in days}
    for task in completed:
        key = task.completed_at.date().isoformat()
        if key in counts:
            counts[key] += 1
    throughput = [
        {
            "date": key,
            "label": datetime.fromisoformat(key).strftime("%d %b"),
            "completed": value,
        }
        for key, value in counts.items()
    ]

    week_ago = as_naive_utc(now - timedelta(days=7))
    prior_week_start = week_ago - timedelta(days=7)
    stamps = {task.id: as_naive_utc(task.completed_at) for task in completed}
    last_week = [t for t in completed if stamps[t.id] >= week_ago]
    prior_week = [
        t
        for t in completed
        if prior_week_start <= stamps[t.id] < week_ago
    ]
    if prior_week:
        delta = round((len(last_week) - len(prior_week)) / len(prior_week) * 100)
    else:
        delta = 100 if last_week else 0

    durations = [
        (
            as_naive_utc(task.completed_at) - as_naive_utc(task.started_at)
        ).total_seconds()
        for task in completed
        if task.started_at
    ]
    avg_seconds = round(sum(durations) / len(durations)) if durations else 0

    departments = Counter(drw.department for drw in workers)
    dept_tasks = Counter(
        by_id[task.drw_id].department for task in completed if task.drw_id in by_id
    )

    logs = session.exec(
        select(ActivityLog).order_by(ActivityLog.timestamp.desc()).limit(12)
    ).all()

    open_tasks = [
        task_out(task, by_id.get(task.drw_id))
        for task in sorted(tasks, key=lambda t: t.created_at, reverse=True)
        if task.status in ("queued", "running", "awaiting_access")
    ]

    return {
        "metrics": {
            "workforce": len(workers),
            "active": sum(1 for w in workers if w.status == "active"),
            "paused": sum(1 for w in workers if w.status == "paused"),
            "computers_ready": sum(
                1 for w in workers if w.computer_status == "ready"
            ),
            "computers_total": len(workers),
            "tasks_completed": len(completed),
            "tasks_last_7d": len(last_week),
            "tasks_delta_pct": delta,
            "pending_requests": len(pending),
            "open_tasks": len(open_tasks),
            "avg_task_seconds": avg_seconds,
            "hours_returned": round(len(completed) * 1.9),
        },
        "throughput": throughput,
        "departments": [
            {
                "name": name,
                "workers": count,
                "tasks": dept_tasks.get(name, 0),
            }
            for name, count in departments.most_common()
        ],
        "roster": [drw_out(drw) for drw in workers],
        "pending_requests": [
            request_out(req, by_id.get(req.drw_id)) for req in pending
        ],
        "activity": [activity_out(entry, by_id.get(entry.drw_id)) for entry in logs],
        "open_tasks": open_tasks,
    }


@router.post("/demo/reset")
def reset(session: Session = Depends(get_session)):
    reset_demo(session)
    session.commit()
    return {"ok": True, "reset_at": iso(utcnow())}
