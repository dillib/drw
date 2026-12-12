import time

from fastapi.testclient import TestClient

from app.main import app


def wait_for(client: TestClient, path: str, predicate, timeout: float = 25.0) -> dict:
    deadline = time.time() + timeout
    payload = {}
    while time.time() < deadline:
        payload = client.get(path).json()
        if predicate(payload):
            return payload
        time.sleep(0.25)
    raise AssertionError(f"Timed out waiting on {path}: {payload.get('status')}")


def test_meta_exposes_catalogue():
    with TestClient(app) as client:
        response = client.get("/api/meta")
        assert response.status_code == 200
        body = response.json()
        keys = {permission["key"] for permission in body["permissions"]}
        assert {"browser", "email_send", "high_risk"} <= keys
        assert body["departments"]
        assert body["presets"]


def test_hire_task_permission_and_resume_loop():
    with TestClient(app) as client:
        hired = client.post(
            "/api/drws",
            json={
                "name": "Test Worker",
                "role": "Claims Analyst",
                "department": "Claims",
                "manager": "QA",
                "permissions": ["browser", "document_read", "email_read"],
            },
        )
        assert hired.status_code == 201, hired.text
        worker = hired.json()
        assert worker["employee_id"].startswith("DRW-")
        assert worker["computer"]["id"].startswith("vm-drw-")

        worker = wait_for(
            client,
            f"/api/drws/{worker['id']}",
            lambda payload: payload["computer"]["status"] == "ready",
        )

        created = client.post(
            "/api/tasks",
            json={
                "drw_id": worker["id"],
                "title": "Email the weekly claims summary",
                "description": "Summarise the backlog and email the summary to the team.",
            },
        )
        assert created.status_code == 201, created.text
        task_id = created.json()["id"]

        task = wait_for(
            client,
            f"/api/tasks/{task_id}",
            lambda payload: payload["status"] == "awaiting_access",
        )
        assert task["steps"][-1]["status"] == "needs_permission"

        pending = client.get("/api/access-requests?status=pending").json()
        request = next(item for item in pending if item["task_id"] == task_id)
        assert request["permission"] == "email_send"

        approved = client.post(f"/api/access-requests/{request['id']}/approve", json={})
        assert approved.status_code == 200
        assert approved.json()["resumed_task_id"] == task_id

        task = wait_for(
            client,
            f"/api/tasks/{task_id}",
            lambda payload: payload["status"] == "completed",
        )
        assert task["result"] and "Summary" in task["result"]
        stages = [step["stage"] for step in task["steps"]]
        assert "finalize" in stages

        refreshed = client.get(f"/api/drws/{worker['id']}").json()
        assert "email_send" in refreshed["permissions"]
        assert refreshed["total_tasks_completed"] == 1

        activity = client.get("/api/activity").json()
        actions = {entry["action"] for entry in activity}
        assert {"Worker hired", "Task completed", "Access granted"} <= actions

        overview = client.get("/api/overview").json()
        assert overview["metrics"]["workforce"] >= 1
        assert len(overview["throughput"]) == 14


def test_permission_revoke_and_pause():
    with TestClient(app) as client:
        worker = client.post(
            "/api/drws",
            json={
                "name": "Second Worker",
                "role": "Support",
                "department": "Support",
                "manager": "QA",
                "permissions": ["browser", "email_read", "email_send"],
            },
        ).json()

        updated = client.patch(
            f"/api/drws/{worker['id']}",
            json={"permissions": ["browser", "email_read"], "status": "paused"},
        )
        assert updated.status_code == 200
        body = updated.json()
        assert body["status"] == "paused"
        assert "email_send" not in body["permissions"]

        blocked = client.post(
            "/api/tasks",
            json={
                "drw_id": worker["id"],
                "title": "Do work",
                "description": "Anything at all",
            },
        )
        assert blocked.status_code == 409


def test_spa_fallback_never_escapes_the_build_directory():
    with TestClient(app) as client:
        response = client.get("/..%2F..%2F..%2Fbackend%2Fapp%2Fconfig.py")
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/html")
        assert "doctype html" in response.text.lower()


def test_recovery_fails_interrupted_runs_and_finishes_provisioning():
    from app.db import session_scope
    from app.models import DRW, Task
    from app.services.recovery import recover_interrupted
    from app.timeutil import utcnow

    with session_scope() as session:
        worker = DRW(
            employee_id="DRW-9901",
            name="Recovered Worker",
            role="Analyst",
            department="Claims",
            permissions=["browser"],
            computer_id="vm-drw-9901",
            computer_status="provisioning",
        )
        session.add(worker)
        session.flush()
        task = Task(
            drw_id=worker.id,
            title="Interrupted run",
            description="Was running when the server restarted.",
            status="running",
            started_at=utcnow(),
        )
        session.add(task)
        session.flush()
        worker_id, task_id = worker.id, task.id

    with session_scope() as session:
        assert recover_interrupted(session) >= 1

    with session_scope() as session:
        failed = session.get(Task, task_id)
        recovered_worker = session.get(DRW, worker_id)
        assert failed.status == "failed"
        assert "restart" in (failed.result or "")
        assert recovered_worker.computer_status == "ready"


def test_activity_filter_applies_before_the_limit():
    from app.db import session_scope
    from app.models import ActivityLog
    from app.timeutil import utcnow

    marker = "audit-marker-entry"
    with session_scope() as session:
        session.add(
            ActivityLog(
                kind="status",
                action=marker,
                details="older than ninety newer task events",
                timestamp=utcnow(),
            )
        )
        for index in range(90):
            session.add(
                ActivityLog(
                    kind="task",
                    action=f"Task completed {index}",
                    details="noise",
                    timestamp=utcnow(),
                )
            )

    with TestClient(app) as client:
        entries = client.get("/api/activity?kind=status").json()
        assert any(entry["action"] == marker for entry in entries)
