from sqlmodel import select

from ..models import DRW, Task
from ..timeutil import utcnow
from . import activity


def recover_interrupted(session) -> int:
    """Reconcile jobs whose worker threads died with the previous process."""
    recovered = 0

    stalled = session.exec(
        select(Task).where(Task.status.in_(("queued", "running")))
    ).all()
    for task in stalled:
        task.status = "failed"
        task.result = (
            "This run was interrupted by a server restart before it finished. "
            "Nothing was delivered — assign it again to retry."
        )
        task.completed_at = utcnow()
        session.add(task)
        drw = session.get(DRW, task.drw_id)
        activity.log(
            session,
            drw,
            "task",
            "Task interrupted",
            f"{task.title} · server restarted mid-run",
            task_id=task.id,
        )
        recovered += 1

    provisioning = session.exec(
        select(DRW).where(DRW.computer_status == "provisioning")
    ).all()
    for drw in provisioning:
        drw.computer_status = "ready"
        session.add(drw)
        activity.log(
            session,
            drw,
            "computer",
            "Computer online",
            f"{drw.computer_id} finished provisioning after a restart",
        )
        recovered += 1

    return recovered
