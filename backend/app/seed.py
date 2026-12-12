"""Demo workspace so the console is alive on first boot."""

import random
from datetime import datetime, timedelta

from sqlmodel import Session, select

from .catalog import PERMISSION_MAP
from .models import AccessRequest, ActivityLog, DRW, Setting, Task
from .services import agent, identity
from .services import activity as activity_service
from .timeutil import iso_z, utcnow

WORKERS = [
    {
        "name": "Alex Rivera",
        "role": "Claims Research Analyst",
        "department": "Claims",
        "manager": "Dana Whitfield",
        "permissions": ["browser", "document_read", "email_read"],
        "days_ago": 34,
        "memory": ["22 Nov · completed “Q3 circular digest for Claims leadership”"],
    },
    {
        "name": "Priya Nair",
        "role": "Underwriting Operations Associate",
        "department": "Underwriting",
        "manager": "Dana Whitfield",
        "permissions": ["browser", "document_read", "document_write", "email_read", "email_send"],
        "days_ago": 51,
        "memory": ["28 Nov · completed “Broker commission reconciliation, November”"],
    },
    {
        "name": "Marcus Chen",
        "role": "Data Platform Engineer",
        "department": "Platform",
        "manager": "Ravi Patel",
        "permissions": ["browser", "document_read", "code_exec", "internal_systems"],
        "days_ago": 78,
        "memory": ["09 Dec · completed “Warehouse freshness alert audit”"],
    },
    {
        "name": "Sofia Almeida",
        "role": "Member Support Specialist",
        "department": "Support",
        "manager": "Lena Ortiz",
        "permissions": ["browser", "email_read", "email_send", "slack_read", "slack_write"],
        "days_ago": 19,
        "memory": ["11 Dec · completed “Duplicate charge resolution for member 8842”"],
    },
    {
        "name": "Jonah Weber",
        "role": "Compliance Auditor",
        "department": "Legal",
        "manager": "Miriam Cole",
        "permissions": [
            "browser",
            "document_read",
            "document_write",
            "internal_systems",
            "high_risk",
        ],
        "status": "paused",
        "days_ago": 62,
        "memory": ["04 Dec · completed “Vendor SOC 2 evidence audit”"],
    },
]

TASKS = [
    (0, "Summarise Q4 regulatory circulars for property claims", "Read the new state circulars and brief the Claims leadership on every obligation that changes this quarter.", 6),
    (1, "Refresh the underwriting appetite deck", "Update the appetite deck with the Q4 loss ratios and prepare the report for Monday's committee.", 9),
    (2, "Stand up the claims intake dbt model", "Build and validate the claims intake model in the sandbox, then document the runbook.", 2),
    (3, "Resolve the duplicate charge for member 8842", "Review the ticket, confirm the duplicate charge and draft a reply that resolves it without escalation.", 1),
    (4, "Vendor SOC 2 evidence audit", "Audit the evidence pack for the three renewal vendors and flag every control gap.", 8),
    (0, "Evidence pack for the Bundy hail claim", "Assemble the coverage evidence and draft the adjuster brief for claim CLM-48221.", 12),
    (1, "Reconcile broker commission statements", "Reconcile the November broker statements against the ledger and list every variance.", 4),
    (2, "Backfill missing device telemetry for November", "Write a script to backfill the telemetry gap and check row counts against the upstream table.", 5),
    (3, "Draft the holiday coverage response macros", "Write the holiday coverage macros and post the summary in the support Slack channel.", 11),
    (1, "Prepare the December renewal outreach list", "Build the renewal outreach list for accounts expiring in the next 45 days.", 3),
    (2, "Audit warehouse freshness alerts", "Check the freshness alerts against the SLA and report the noisy tables.", 13),
    (3, "Triage the refund backlog for legacy plans", "Review the flagged tickets, confirm the legacy plan rules and draft responses.", 7),
    (0, "Map state notice deadlines into the intake checklist", "Compare the new deadlines against the intake checklist and update the document.", 10),
    (1, "Summarise the Q4 loss ratio movement", "Summarise the Q4 loss ratio movement by line of business for the committee pack.", 0),
    (2, "Track down the duplicate warehouse partition", "Find the duplicated partition in the claims table and document the cleanup plan.", 13),
    (1, "Summarise renewal risk for key accounts", "Summarise renewal exposure for the twelve largest accounts ahead of the Q1 plan.", 12),
    (0, "Compare state complaint handling rules", "Compare the new complaint handling rules across our three largest states.", 11),
    (3, "Draft responses for the weekend ticket queue", "Draft replies for every ticket in the weekend queue and flag the ones needing review.", 10),
    (4, "Check vendor insurance certificates", "Audit the insurance certificates for the renewal vendors and flag expiries.", 9),
    (2, "Optimise the nightly claims job", "Profile the nightly claims job, cut the slowest stage and document the change.", 8),
    (1, "Build the December broker report", "Build the December broker report with commissions, renewals and exceptions.", 6),
    (3, "Tag legacy plan accounts", "Tag every legacy plan account so the note appears on future tickets.", 5),
    (0, "Pull the latest loss trends for Claims", "Pull the latest loss trends by line and prepare the chart pack for Claims.", 4),
    (2, "Validate the telemetry schema change", "Validate the telemetry schema change against the sample batch and report gaps.", 4),
    (1, "Reconcile the Q4 commission accrual", "Reconcile the Q4 commission accrual against the ledger and list adjustments.", 3),
    (3, "Summarise the top support drivers this week", "Summarise the top support drivers and post the update in the support channel.", 3),
    (0, "Update the claims intake checklist", "Update the intake checklist with the new deadlines and circulate the draft.", 2),
    (2, "Draft the platform reliability summary", "Summarise last month's reliability incidents and the actions we shipped.", 2),
    (1, "Audit the renewal discount approvals", "Audit every renewal discount approved last quarter for missing sign-off.", 1),
    (4, "Prepare the compliance training roster", "Prepare the compliance training roster and report who is overdue.", 1),
    (3, "Close the refund backlog", "Work through the refund backlog and resolve every ticket older than five days.", 0),
]

AWAITING = {
    "worker": 0,
    "title": "Send the weekly regulatory digest to Claims leadership",
    "description": "Compile this week's regulatory digest and email the summary to the Claims leadership team before Friday.",
    "reason": "Required to email the finished brief to the requesting team for “Send the weekly regulatory digest to Claims leadership”.",
}

EXTRA_REQUESTS = [
    (
        1,
        "internal_systems",
        "Need to read the policy administration records to reconcile renewal premiums without exporting CSVs by hand.",
        "December renewal reconciliation",
        "high",
    ),
    (
        3,
        "document_write",
        "The response templates live in the shared drive; I need write access to save the approved macros there.",
        "Holiday coverage macros",
        "medium",
    ),
]


def _seed_steps(drw: DRW, task: Task, ended_at: datetime) -> list[dict]:
    steps = agent.plan_steps(drw, task, request_access=False)
    total = len(steps)
    out: list[dict] = []
    for position, step in enumerate(steps, start=1):
        step = {key: value for key, value in step.items() if key != "delay"}
        step["index"] = position
        step["timestamp"] = iso_z(
            ended_at - timedelta(seconds=(total - position) * 47 + random.randint(0, 12))
        )
        step["duration_ms"] = random.randint(900, 3400)
        out.append(step)
    return out


def seed(session: Session) -> bool:
    if session.exec(select(DRW)).first() is not None:
        return False

    now = utcnow()
    workers: list[DRW] = []

    for index, spec in enumerate(WORKERS):
        employee_id = f"DRW-{1001 + index}"
        computer_id, meta = identity.build_computer(employee_id, index)
        created_at = now - timedelta(days=spec["days_ago"])
        meta["provisioned_at"] = iso_z(created_at)
        drw = DRW(
            employee_id=employee_id,
            name=spec["name"],
            role=spec["role"],
            department=spec["department"],
            manager=spec["manager"],
            status=spec.get("status", "active"),
            permissions=spec["permissions"],
            computer_id=computer_id,
            computer_status="ready",
            computer_meta=meta,
            memory=spec["memory"],
            created_at=created_at,
        )
        session.add(drw)
        workers.append(drw)
    session.flush()

    for drw in workers:
        hire_log = ActivityLog(
            drw_id=drw.id,
            employee_id=drw.employee_id,
            kind="hire",
            action="Worker hired",
            details=f"{drw.name} joined {drw.department} as {drw.role}",
            timestamp=drw.created_at,
        )
        session.add(hire_log)
        boot_log = ActivityLog(
            drw_id=drw.id,
            employee_id=drw.employee_id,
            kind="computer",
            action="Computer online",
            details=f"{drw.computer_id} provisioned in us-east-1",
            timestamp=drw.created_at + timedelta(minutes=4),
        )
        session.add(boot_log)

    for worker_index, title, description, days_ago in TASKS:
        drw = workers[worker_index]
        completed_at = now - timedelta(
            days=days_ago, hours=random.randint(0, 7), minutes=random.randint(0, 59)
        )
        created_at = completed_at - timedelta(minutes=random.randint(9, 40))
        task = Task(
            drw_id=drw.id,
            title=title,
            description=description,
            status="completed",
            created_at=created_at,
            started_at=created_at + timedelta(minutes=1),
            completed_at=completed_at,
        )
        steps = _seed_steps(drw, task, completed_at)
        task.steps = steps
        task.result = next(
            (step.get("result") for step in steps if step.get("status") == "completed"),
            "Completed.",
        )
        session.add(task)
        drw.total_tasks_completed += 1
        session.add(
            ActivityLog(
                drw_id=drw.id,
                employee_id=drw.employee_id,
                kind="task",
                action="Task completed",
                details=f"{title} · {len(steps)} steps",
                task_id=task.id,
                timestamp=completed_at,
            )
        )

    drw = workers[AWAITING["worker"]]
    paused_at = now - timedelta(hours=5, minutes=12)
    task = Task(
        drw_id=drw.id,
        title=AWAITING["title"],
        description=AWAITING["description"],
        status="awaiting_access",
        created_at=paused_at - timedelta(minutes=6),
        started_at=paused_at - timedelta(minutes=5),
        result=(
            "Paused — requested **email_send** access from the manager. "
            "The task resumes automatically once it is approved."
        ),
    )
    steps = agent.plan_steps(drw, task)
    stored: list[dict] = []
    for position, step in enumerate(steps, start=1):
        if step["status"] == "completed":
            break
        step = {key: value for key, value in step.items() if key != "delay"}
        step["index"] = position
        step["timestamp"] = iso_z(paused_at - timedelta(seconds=(3 - position) * 38))
        step["duration_ms"] = random.randint(900, 2400)
        stored.append(step)
        if step["status"] == "needs_permission":
            break
    task.steps = stored
    session.add(task)
    session.flush()

    session.add(
        AccessRequest(
            drw_id=drw.id,
            employee_id=drw.employee_id,
            permission="email_send",
            reason=AWAITING["reason"],
            context=AWAITING["title"],
            task_id=task.id,
            created_at=paused_at,
        )
    )
    session.add(
        ActivityLog(
            drw_id=drw.id,
            employee_id=drw.employee_id,
            kind="access",
            action="Access requested",
            details=f"{PERMISSION_MAP['email_send']['label']} · {AWAITING['reason']}",
            task_id=task.id,
            timestamp=paused_at,
        )
    )

    for worker_index, permission, reason, context, _risk in EXTRA_REQUESTS:
        requester = workers[worker_index]
        requested_at = now - timedelta(hours=random.randint(8, 30), minutes=random.randint(0, 59))
        session.add(
            AccessRequest(
                drw_id=requester.id,
                employee_id=requester.employee_id,
                permission=permission,
                reason=reason,
                context=context,
                created_at=requested_at,
            )
        )
        session.add(
            ActivityLog(
                drw_id=requester.id,
                employee_id=requester.employee_id,
                kind="access",
                action="Access requested",
                details=f"{PERMISSION_MAP[permission]['label']} · {reason}",
                timestamp=requested_at,
            )
        )

    session.add(Setting(key="seeded", value=now.isoformat()))
    return True


def reset(session: Session) -> None:
    for model in (ActivityLog, AccessRequest, Task, DRW, Setting):
        for row in session.exec(select(model)).all():
            session.delete(row)
    session.flush()
    seed(session)
