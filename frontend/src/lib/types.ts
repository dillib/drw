export type Risk = "low" | "medium" | "high";
export type WorkerStatus = "active" | "paused" | "terminated";
export type TaskStatus = "queued" | "running" | "awaiting_access" | "completed" | "failed";

export interface Computer {
  id: string;
  status: "provisioning" | "ready";
  hostname: string;
  os: string;
  region: string;
  cpu: number;
  memory_gb: number;
  disk_gb: number;
  ip: string;
  image: string;
  provisioned_at: string;
}

export interface WorkerSummary {
  id: string;
  employee_id: string;
  name: string;
  role: string;
  department: string;
  status: WorkerStatus;
}

export interface Worker extends WorkerSummary {
  manager: string;
  permissions: string[];
  risk: Risk;
  computer: Computer;
  memory: string[];
  total_tasks_completed: number;
  created_at: string;
}

export interface Step {
  index: number;
  stage: string;
  action: string;
  label?: string;
  thought: string;
  observation: string;
  status: "continue" | "needs_permission" | "completed";
  timestamp: string;
  duration_ms?: number;
  permission?: string;
  reason?: string;
  result?: string;
}

export interface AccessRequest {
  id: string;
  drw_id: string;
  employee_id: string;
  permission: string;
  permission_label: string;
  permission_group: string;
  risk: Risk;
  reason: string;
  context: string;
  status: "pending" | "approved" | "rejected";
  task_id: string | null;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  worker: WorkerSummary | null;
}

export interface Task {
  id: string;
  drw_id: string;
  title: string;
  description: string;
  status: TaskStatus;
  result: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  step_count: number;
  worker: WorkerSummary | null;
  steps?: Step[];
  access_request?: AccessRequest | null;
}

export interface Activity {
  id: string;
  drw_id: string;
  employee_id: string;
  kind: "task" | "access" | "hire" | "computer" | "status" | string;
  action: string;
  details: string;
  task_id: string | null;
  timestamp: string;
  worker: WorkerSummary | null;
}

export interface PermissionMeta {
  key: string;
  label: string;
  group: string;
  risk: Risk;
  description: string;
}

export interface Preset {
  key: string;
  label: string;
  description: string;
  permissions: string[];
}

export interface Meta {
  workspace: {
    name: string;
    plan: string;
    manager: { name: string; role: string };
  };
  permissions: PermissionMeta[];
  presets: Preset[];
  departments: string[];
  demo: boolean;
}

export interface Metrics {
  workforce: number;
  active: number;
  paused: number;
  computers_ready: number;
  computers_total: number;
  tasks_completed: number;
  tasks_last_7d: number;
  tasks_delta_pct: number;
  pending_requests: number;
  open_tasks: number;
  avg_task_seconds: number;
  hours_returned: number;
}

export interface Overview {
  metrics: Metrics;
  throughput: { date: string; label: string; completed: number }[];
  departments: { name: string; workers: number; tasks: number }[];
  roster: Worker[];
  pending_requests: AccessRequest[];
  activity: Activity[];
  open_tasks: Task[];
}

export interface Stats {
  workforce: number;
  active: number;
  pending_requests: number;
  running_tasks: number;
  awaiting_tasks: number;
  tasks_completed: number;
  computers_ready: number;
}
