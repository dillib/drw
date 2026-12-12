from datetime import datetime
from typing import Any, Optional
from uuid import uuid4

from sqlalchemy import Column, JSON
from sqlmodel import Field, SQLModel

from .timeutil import utcnow


def uid() -> str:
    return uuid4().hex[:12]


class DRW(SQLModel, table=True):
    __tablename__ = "drws"

    id: str = Field(default_factory=uid, primary_key=True)
    employee_id: str = Field(index=True, unique=True)
    name: str
    role: str
    department: str = "Operations"
    manager: str = ""
    status: str = "active"
    permissions: list[str] = Field(default_factory=list, sa_column=Column(JSON))
    computer_id: str = ""
    computer_status: str = "provisioning"
    computer_meta: dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSON))
    memory: list[str] = Field(default_factory=list, sa_column=Column(JSON))
    total_tasks_completed: int = 0
    created_at: datetime = Field(default_factory=utcnow)


class AccessRequest(SQLModel, table=True):
    __tablename__ = "access_requests"

    id: str = Field(default_factory=uid, primary_key=True)
    drw_id: str = Field(index=True)
    employee_id: str
    permission: str
    reason: str
    context: str = ""
    status: str = "pending"
    task_id: Optional[str] = Field(default=None, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    reviewed_at: Optional[datetime] = None
    reviewed_by: Optional[str] = None


class Task(SQLModel, table=True):
    __tablename__ = "tasks"

    id: str = Field(default_factory=uid, primary_key=True)
    drw_id: str = Field(index=True)
    title: str
    description: str
    status: str = "queued"
    result: Optional[str] = None
    steps: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON))
    created_at: datetime = Field(default_factory=utcnow)
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None


class ActivityLog(SQLModel, table=True):
    __tablename__ = "activity_logs"

    id: str = Field(default_factory=uid, primary_key=True)
    drw_id: str = ""
    employee_id: str = ""
    kind: str = "info"
    action: str
    details: str = ""
    task_id: Optional[str] = None
    timestamp: datetime = Field(default_factory=utcnow, index=True)


class Setting(SQLModel, table=True):
    __tablename__ = "settings"

    key: str = Field(primary_key=True)
    value: str = ""
