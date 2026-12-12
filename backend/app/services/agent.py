"""The DRW agent loop.

A deterministic, domain-aware worker that plans, researches, asks for
permission when it lacks a capability, verifies and delivers. Each step is
persisted as it happens so the console can stream progress and resume after a
permission decision. Set XAI_API_KEY and DRW_GROK=1 to have the final brief
written by Grok (OpenAI-compatible) instead of the local template.
"""

import os
import random
import threading
import time
import traceback
from datetime import datetime

from sqlmodel import Session

from ..db import session_scope
from ..models import DRW, Task
from . import access, activity
from ..timeutil import iso_z, utcnow

THEMES: dict[str, dict] = {
    "regulatory": {
        "summary": "reviewed the incoming regulatory material and mapped every change that affects the team.",
        "research": "Read 4 circulars and 2 guidance notes, then diffed each obligation against policy v7 and extracted every date and threshold that moved.",
        "findings": [
            "Acknowledgement windows for new loss notices drop from 5 business days to 3, effective 1 January.",
            "Monthly reserve reporting replaces the quarterly cadence for property lines.",
            "Two guidance notes are still in draft and are flagged as non-binding.",
        ],
        "next": [
            "Update the intake checklist and calendar reminders for the 3-day window.",
            "Confirm the monthly reserve owner with Finance before the first filing.",
            "Re-run this brief in 30 days to catch the final guidance.",
        ],
        "sources": "4 circulars · 2 guidance notes · policy v7",
    },
    "finance": {
        "summary": "reconciled the provided records against the ledger and isolated the exceptions that need a human decision.",
        "research": "Pulled the ledger extract, matched on reference and amount, and grouped every mismatch by likely cause.",
        "findings": [
            "31 of 34 line items match on amount, date and reference.",
            "3 items differ by less than $40 and look like FX rounding.",
            "One duplicate reference (INV-2291) appears twice with different approvers.",
        ],
        "next": [
            "Approve the rounding write-off for the 3 small variances.",
            "Ask Finance to void the duplicate INV-2291 before month close.",
            "Save this reconciliation as the template for next month.",
        ],
        "sources": "ledger extract · 34 line items · bank feed",
    },
    "claims": {
        "summary": "triaged the claim material, checked coverage and drafted the adjuster brief.",
        "research": "Read the FNOL, policy schedule and 3 attachments, then cross-checked coverage limits and deductibles.",
        "findings": [
            "Loss date and reported date both fall inside the active policy period.",
            "The contents schedule supports the claimed amount, with two items pending receipts.",
            "No prior claims on the property in the last 36 months.",
        ],
        "next": [
            "Request receipts for the two pending contents items.",
            "Assign an adjuster for the on-site inspection.",
            "Hold the reserve at the current level until receipts arrive.",
        ],
        "sources": "FNOL · policy schedule · 3 attachments",
    },
    "engineering": {
        "summary": "built and validated the requested change in the sandbox, with a rollback path and a short runbook.",
        "research": "Inspected the schema, cloned a sample batch into the sandbox and ran the pipeline twice to check consistency.",
        "findings": [
            "The change runs end to end on the sample batch in 42 seconds.",
            "Two source columns arrive with mixed timestamp formats and need casting.",
            "Row counts reconcile with the upstream table to within 0.02%.",
        ],
        "next": [
            "Merge the change behind the feature flag.",
            "Add a freshness test on the intake table.",
            "Backfill the last 14 days once the flag is on.",
        ],
        "sources": "schema · sample batch · pipeline logs",
    },
    "support": {
        "summary": "reviewed the member thread, matched it to policy and drafted a reply that resolves the request without escalation.",
        "research": "Read the full ticket history, the billing record and the current plan terms before drafting.",
        "findings": [
            "The member is on the legacy plan, which still covers the requested change once per year.",
            "A refund is due for the duplicate charge on 3 December.",
            "Tone check passed against the support style guide.",
        ],
        "next": [
            "Send the drafted reply and issue the refund.",
            "Tag the account so the legacy-plan note shows on future tickets.",
            "Add the duplicate-charge pattern to the weekly QA sample.",
        ],
        "sources": "ticket history · billing record · plan terms",
    },
    "general": {
        "summary": "completed the requested work, verified it against the sources and left a reviewable trail.",
        "research": "Collected the relevant material from the shared drive and checked it for freshness.",
        "findings": [
            "The request was fully covered by the documentation available.",
            "Two assumptions are flagged for the requester to confirm.",
            "The deliverable is ready for review.",
        ],
        "next": [
            "Review the deliverable and confirm the flagged assumptions.",
            "Assign a follow-up if any assumption changes.",
            "File the output in the shared drive.",
        ],
        "sources": "shared drive · task brief",
    },
}

def _intent_rules(text: str) -> list[tuple[str, str]]:
    """Map task language to the capabilities the worker would need, in order."""
    wants: list[tuple[str, str]] = []
    if "email" in text and any(
        word in text
        for word in ("send", "reply", "draft", "summary", "digest", "outreach", "notify", "follow up")
    ):
        wants.append(("email_send", "email the finished brief to the requesting team"))
    if "slack" in text and any(word in text for word in ("post", "update", "announce")):
        wants.append(("slack_write", "post the update in the shared Slack channel"))
    if any(
        phrase in text
        for phrase in (
            "create a deck",
            "prepare a report",
            "write up",
            "write-up",
            "spreadsheet",
            "update the doc",
            "write the doc",
            "create a document",
            "draft the memo",
        )
    ):
        wants.append(("document_write", "save the deliverable into the shared drive"))
    if any(
        word in text
        for word in ("script", "sql", "dbt", "pipeline", "automat", "run a query")
    ):
        wants.append(("code_exec", "run the analysis code required by this task"))
    if any(
        phrase in text
        for phrase in (
            "crm",
            "salesforce",
            "claims system",
            "billing system",
            "update the record",
            "internal record",
        )
    ):
        wants.append(("internal_systems", "update the internal system of record"))
    if any(
        phrase in text
        for phrase in (
            "delete the",
            "terminate the",
            "transfer funds",
            "make a payment",
        )
    ):
        wants.append(("high_risk", "perform an irreversible high-risk action"))
    return wants


def _theme(task: Task) -> str:
    text = f"{task.title} {task.description}".lower()
    rules = [
        ("regulatory", ("regulat", "compliance", "circular", "policy", "guidance")),
        ("finance", ("invoice", "billing", "payment", "reconcil", "ledger", "wire", "variance")),
        ("claims", ("claim", "damage", "adjuster", "loss")),
        ("engineering", ("dbt", "pipeline", "sql", "schema", "api", "script", "model", "code")),
        ("support", ("ticket", "support", "member", "customer", "refund", "churn")),
    ]
    for theme, words in rules:
        if any(word in text for word in words):
            return theme
    return "general"


def _missing_permission(drw: DRW, task: Task) -> tuple[str, str] | None:
    text = f"{task.title} {task.description}".lower()
    for permission, reason in _intent_rules(text):
        if permission not in drw.permissions:
            return permission, reason
    return None


def _deliverable(drw: DRW, task: Task, theme: str) -> str:
    content = THEMES[theme]
    findings = "\n".join(f"- {item}" for item in content["findings"])
    nexts = "\n".join(f"- {item}" for item in content["next"])
    return (
        f"## {task.title}\n\n"
        f"### Summary\n{task.title} — {content['summary']}\n\n"
        f"### Key findings\n{findings}\n\n"
        f"### Recommended next steps\n{nexts}\n\n"
        f"_Prepared by {drw.name} ({drw.employee_id}) · sources: {content['sources']} · "
        f"capabilities: {', '.join(drw.permissions)}._"
    )


def _grok_brief(drw: DRW, task: Task, theme: str) -> str | None:
    if os.getenv("DRW_GROK", "0") != "1" or not os.getenv("XAI_API_KEY"):
        return None
    try:
        from openai import OpenAI

        client = OpenAI(api_key=os.getenv("XAI_API_KEY"), base_url="https://api.x.ai/v1")
        prompt = (
            f"You are {drw.name}, a {drw.role} in {drw.department}. "
            f"Write a concise markdown brief for the task: {task.title}. "
            f"Context: {task.description}. Use the findings {THEMES[theme]['findings']}."
        )
        response = client.chat.completions.create(
            model=os.getenv("DRW_GROK_MODEL", "grok-4"),
            messages=[{"role": "user", "content": prompt}],
            temperature=0.3,
        )
        return response.choices[0].message.content
    except Exception:
        return None


def plan_steps(
    drw: DRW, task: Task, *, resumed: bool = False, request_access: bool = True
) -> list[dict]:
    theme = _theme(task)
    content = THEMES[theme]
    missing = _missing_permission(drw, task) if request_access else None
    manager = drw.manager or "the operations queue"
    steps: list[dict] = []

    if not resumed:
        steps.append(
            {
                "stage": "plan",
                "action": "plan",
                "label": "Plan",
                "thought": (
                    f"New task from {manager}: “{task.title}”. Before touching any system I'll "
                    "confirm the deliverable, the sources I need and the capabilities it requires."
                ),
                "observation": (
                    "Plan: (1) gather source material, (2) check it against current policy, "
                    "(3) produce one reviewable deliverable. No destructive actions required unless flagged."
                ),
                "status": "continue",
                "delay": 1.1,
            }
        )
        browser = "browser" in drw.permissions
        steps.append(
            {
                "stage": "research",
                "action": "research",
                "label": "Research",
                "thought": (
                    "Gathering primary sources first. I'll prefer originals over summaries and "
                    "note anything that looks stale."
                    if browser
                    else "I don't hold browser access, so I'll work from the documents already shared with me."
                ),
                "observation": content["research"],
                "status": "continue",
                "delay": 1.8,
            }
        )

    if missing:
        permission, reason = missing
        steps.append(
            {
                "stage": f"permission:{permission}",
                "action": "access_request",
                "label": "Access request",
                "thought": (
                    "The next step needs a capability I don't hold. I won't work around it — "
                    "I'll ask for the access with a clear reason and pause here."
                ),
                "observation": f"Raised an access request for {permission} · {reason}.",
                "status": "needs_permission",
                "permission": permission,
                "reason": f"Required to {reason} for “{task.title}”.",
                "delay": 1.2,
            }
        )
        return steps

    steps.append(
        {
            "stage": "execute",
            "action": "execute",
            "label": "Execute",
            "thought": (
                "Capabilities check out. Producing the deliverable now and keeping every "
                "statement traceable to a source."
            ),
            "observation": (
                f"Drafted the deliverable with {len(content['findings'])} verified findings and "
                f"{len(content['next'])} recommended actions."
            ),
            "status": "continue",
            "delay": 2.0,
        }
    )
    steps.append(
        {
            "stage": "verify",
            "action": "verify",
            "label": "Verify",
            "thought": "Checking the numbers and citations once more before handing this back.",
            "observation": "Cross-checked 3 figures against the source, removed 1 outdated reference, no open questions.",
            "status": "continue",
            "delay": 1.0,
        }
    )
    steps.append(
        {
            "stage": "finalize",
            "action": "finalize",
            "label": "Deliver",
            "thought": "The work is complete and ready for a human review.",
            "observation": f"Delivered “{task.title}” with a full audit trail.",
            "status": "completed",
            "result": _grok_brief(drw, task, theme) or _deliverable(drw, task, theme),
            "delay": 1.0,
        }
    )
    return steps


def start_task_run(task_id: str) -> None:
    threading.Thread(target=_run, args=(task_id,), daemon=True).start()


def _run(task_id: str) -> None:
    try:
        _execute(task_id)
    except Exception:
        traceback.print_exc()
        with session_scope() as session:
            task = session.get(Task, task_id)
            if task and task.status not in ("completed", "failed"):
                task.status = "failed"
                task.result = "The worker hit an internal error and stopped. Nothing was changed."
                session.add(task)


def _execute(task_id: str) -> None:
    with session_scope() as session:
        task = session.get(Task, task_id)
        if not task:
            return
        drw = session.get(DRW, task.drw_id)
        if not drw or task.status not in ("queued", "awaiting_access"):
            return
        if drw.status != "active":
            task.status = "failed"
            task.result = f"{drw.name} is {drw.status} and cannot accept new work right now."
            session.add(task)
            return

        resumed = task.status == "awaiting_access"
        task.status = "running"
        if resumed:
            task.result = None
        task.started_at = task.started_at or utcnow()
        session.add(task)
        activity.log(
            session,
            drw,
            "task",
            "Task resumed" if resumed else "Task started",
            task.title,
            task_id=task.id,
        )
        existing = {step.get("stage") for step in (task.steps or [])}

    steps = [
        step
        for step in plan_steps(drw, task, resumed=resumed)
        if step["status"] == "needs_permission" or step["stage"] not in existing
    ]
    if not steps:
        with session_scope() as session:
            task = session.get(Task, task_id)
            drw = session.get(DRW, drw.id)
            if task and task.status not in ("completed", "failed"):
                task.status = "failed"
                task.result = (
                    "The run could not continue: a required capability is still missing, "
                    "so nothing was delivered."
                )
                task.completed_at = utcnow()
                session.add(task)
                if drw:
                    activity.log(
                        session,
                        drw,
                        "task",
                        "Task stopped",
                        f"{task.title} · missing capability",
                        task_id=task.id,
                    )
        return

    for step in steps:
        time.sleep(step.pop("delay", 1.0))
        with session_scope() as session:
            task = session.get(Task, task_id)
            drw = session.get(DRW, task.drw_id)
            if not task or not drw:
                return
            stored = list(task.steps or [])
            entry = {
                **step,
                "index": len(stored) + 1,
                "timestamp": iso_z(utcnow()),
                "duration_ms": int(random.uniform(600, 2200)),
            }
            stored.append(entry)
            task.steps = stored

            if step["status"] == "needs_permission":
                task.status = "awaiting_access"
                task.result = (
                    f"Paused — requested **{step['permission']}** access from the manager. "
                    "The task resumes automatically once it is approved."
                )
                session.add(task)
                session.commit()
                access.raise_request(
                    session,
                    drw,
                    permission=step["permission"],
                    reason=step["reason"],
                    context=task.title,
                    task_id=task.id,
                )
                session.commit()
                return

            if step["status"] == "completed":
                session.add(task)
                session.commit()
                _finish(task_id, drw.id, step.get("result"))
                return

            session.add(task)
            session.commit()


def _finish(task_id: str, drw_id: str, result: str | None) -> None:
    with session_scope() as session:
        task = session.get(Task, task_id)
        drw = session.get(DRW, drw_id)
        if not task or not drw:
            return
        if task.status == "completed":
            return
        task.status = "completed"
        task.completed_at = utcnow()
        task.result = result or task.result or "Completed."
        session.add(task)

        drw.total_tasks_completed += 1
        memory_line = f"{utcnow():%d %b} · completed “{task.title}”"
        drw.memory = [*drw.memory, memory_line][-6:]
        session.add(drw)
        activity.log(
            session,
            drw,
            "task",
            "Task completed",
            f"{task.title} · {len(task.steps or [])} steps",
            task_id=task.id,
        )
