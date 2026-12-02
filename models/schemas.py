from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime
from enum import Enum
import uuid


class DRWStatus(str, Enum):
    ACTIVE = "active"
    PAUSED = "paused"
    TERMINATED = "terminated"


class AccessRequestStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class Permission(str, Enum):
    BROWSER = "browser"
    EMAIL_READ = "email_read"
    EMAIL_SEND = "email_send"
    SLACK_READ = "slack_read"
    SLACK_WRITE = "slack_write"
    DOCUMENT_READ = "document_read"
    DOCUMENT_WRITE = "document_write"
    CODE_EXEC = "code_exec"
    INTERNAL_SYSTEMS = "internal_systems"
    HIGH_RISK = "high_risk"


class DRW(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    employee_id: str  # e.g. DRW-4821
    name: str
    role: str
    department: str = "Unassigned"
    manager: str = ""
    status: DRWStatus = DRWStatus.ACTIVE
    base_permissions: List[Permission] = []
    computer_id: str = ""
    computer_status: str = "provisioning"
    created_at: datetime = Field(default_factory=datetime.utcnow)
    memory_summary: str = ""
    total_tasks_completed: int = 0


class AccessRequest(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    drw_id: str
    employee_id: str
    requested_permission: Permission
    reason: str
    context: str = ""
    status: AccessRequestStatus = AccessRequestStatus.PENDING
    created_at: datetime = Field(default_factory=datetime.utcnow)
    reviewed_at: Optional[datetime] = None
    reviewed_by: Optional[str] = None


class Task(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    drw_id: str
    title: str
    description: str
    status: str = "pending"  # pending, running, completed, failed, needs_approval
    created_at: datetime = Field(default_factory=datetime.utcnow)
    completed_at: Optional[datetime] = None
    result: Optional[str] = None
    steps: List[Dict[str, Any]] = []
    requires_approval: bool = False


class ActivityLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    drw_id: str
    employee_id: str
    action: str
    details: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)
