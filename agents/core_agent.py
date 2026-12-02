"""
Core DRW Agent Loop – Grok-ready.

This is structured so you can swap the mock for real Grok API calls.
"""

from models.schemas import DRW, Task, Permission
from services.permissions import has_permission, request_access, log_activity
from services.identity import update_drw
from datetime import datetime
from typing import List, Dict, Any
import json
import os
from pathlib import Path

# Optional: real Grok / OpenAI-compatible client
try:
    from openai import OpenAI
    HAS_OPENAI = True
except ImportError:
    HAS_OPENAI = False


SYSTEM_PROMPT_TEMPLATE = """You are {name}, Employee ID {employee_id}.
You are a Drop-in Remote Worker (DRW) working as a {role} in the {department} department.
Your manager is: {manager}.

You have your own dedicated computer and the following base permissions:
{permissions}

IMPORTANT RULES:
1. You must never claim to have permissions you do not have.
2. If you need additional access to complete a task, you must raise a formal Access Request explaining why.
3. You work carefully and document your steps.
4. For high-risk actions you always ask for human approval first.
5. You are helpful, precise, and treat this like a real job.

Current task: {task_title}
Task description: {task_description}
"""


def build_system_prompt(drw: DRW, task: Task) -> str:
    perms = ", ".join([p.value for p in drw.base_permissions]) or "none"
    return SYSTEM_PROMPT_TEMPLATE.format(
        name=drw.name,
        employee_id=drw.employee_id,
        role=drw.role,
        department=drw.department,
        manager=drw.manager or "Not assigned",
        permissions=perms,
        task_title=task.title,
        task_description=task.description,
    )


def mock_agent_step(drw: DRW, task: Task, step_num: int) -> Dict[str, Any]:
    """
    Simple deterministic mock for prototype demonstration.
    In production this is replaced by a real Grok call.
    """
    if step_num == 1:
        return {
            "thought": f"I am {drw.name} ({drw.employee_id}). I need to understand the task fully.",
            "action": "analyze_task",
            "observation": f"Task received: {task.title}. I will break it down.",
            "status": "continue",
        }
    elif step_num == 2:
        # Check if we might need extra permissions
        needs_email = "email" in task.description.lower() or "send" in task.description.lower()
        if needs_email and not has_permission(drw, Permission.EMAIL_SEND):
            return {
                "thought": "This task appears to require sending email. I do not currently have EMAIL_SEND permission.",
                "action": "request_access",
                "observation": "Raising formal Access Request for EMAIL_SEND.",
                "status": "needs_permission",
                "permission_needed": Permission.EMAIL_SEND.value,
                "reason": f"Required to complete task: {task.title}",
            }
        return {
            "thought": "I have the necessary base permissions. Proceeding with research / execution.",
            "action": "execute",
            "observation": "Gathering information and preparing output using available tools (browser, documents).",
            "status": "continue",
        }
    else:
        return {
            "thought": "Task appears complete based on available information and permissions.",
            "action": "finalize",
            "observation": f"Completed work on: {task.title}. Ready for manager review.",
            "status": "completed",
            "result": f"[Mock Result] Successfully processed '{task.title}' as {drw.role} ({drw.employee_id}).",
        }


def call_grok(system_prompt: str, user_message: str, model: str = "grok-4-20") -> str:
    """
    Real Grok call (OpenAI-compatible API).
    Requires XAI_API_KEY environment variable.
    """
    if not HAS_OPENAI:
        return "OpenAI client not installed."

    api_key = os.getenv("XAI_API_KEY") or os.getenv("GROK_API_KEY")
    if not api_key:
        return "No XAI_API_KEY found. Using mock mode."

    client = OpenAI(
        api_key=api_key,
        base_url="https://api.x.ai/v1",
    )

    response = client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ],
        temperature=0.3,
    )
    return response.choices[0].message.content or ""


def run_agent(drw: DRW, task: Task, max_steps: int = 6, use_real_grok: bool = False) -> Task:
    """
    Main agent execution loop.
    """
    task.status = "running"
    task.steps = []
    system_prompt = build_system_prompt(drw, task)

    log_activity(drw, "task_started", f"Started task: {task.title}")

    for step in range(1, max_steps + 1):
        if use_real_grok:
            # In a full version you would maintain conversation history and tool results
            user_msg = f"Step {step}. Continue working on the task. Think step by step."
            raw = call_grok(system_prompt, user_msg)
            step_result = {
                "thought": raw[:300],
                "action": "grok_response",
                "observation": raw,
                "status": "continue",
            }
        else:
            step_result = mock_agent_step(drw, task, step)

        task.steps.append({
            "step": step,
            "timestamp": datetime.utcnow().isoformat(),
            **step_result,
        })

        status = step_result.get("status")

        if status == "needs_permission":
            perm = Permission(step_result["permission_needed"])
            reason = step_result.get("reason", "Required for task")
            request_access(drw, perm, reason, context=task.title)
            task.status = "needs_approval"
            task.result = f"Access Request raised for {perm.value}. Waiting for manager approval."
            log_activity(drw, "task_paused_for_permission", f"Requested {perm.value}")
            break

        if status == "completed":
            task.status = "completed"
            task.completed_at = datetime.utcnow()
            task.result = step_result.get("result", "Task completed.")
            drw.total_tasks_completed += 1
            update_drw(drw)
            log_activity(drw, "task_completed", f"Finished: {task.title}")
            break

    if task.status == "running":
        task.status = "completed"
        task.completed_at = datetime.utcnow()
        task.result = "Reached max steps. Partial result available."

    return task
