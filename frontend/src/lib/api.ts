import type {
  AccessRequest,
  Activity,
  Meta,
  Overview,
  Stats,
  Task,
  Worker,
} from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (typeof body?.detail === "string") message = body.detail;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export const api = {
  stats: () => request<Stats>("/stats"),
  overview: () => request<Overview>("/overview"),
  meta: () => request<Meta>("/meta"),
  workers: () => request<Worker[]>("/drws"),
  worker: (id: string) => request<Worker>(`/drws/${id}`),
  hire: (payload: {
    name: string;
    role: string;
    department: string;
    manager: string;
    permissions: string[];
  }) =>
    request<Worker>("/drws", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateWorker: (
    id: string,
    payload: {
      status?: string;
      permissions?: string[];
      role?: string;
      department?: string;
      manager?: string;
    },
  ) =>
    request<Worker>(`/drws/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  workerActivity: (id: string) =>
    request<Activity[]>(`/drws/${id}/activity`),
  tasks: (query: { status?: string; drw_id?: string } = {}) => {
    const params = new URLSearchParams();
    if (query.status) params.set("status", query.status);
    if (query.drw_id) params.set("drw_id", query.drw_id);
    const suffix = params.toString() ? `?${params.toString()}` : "";
    return request<Task[]>(`/tasks${suffix}`);
  },
  task: (id: string) => request<Task>(`/tasks/${id}`),
  createTask: (payload: { drw_id: string; title: string; description: string }) =>
    request<Task>("/tasks", { method: "POST", body: JSON.stringify(payload) }),
  requests: (status?: string) =>
    request<AccessRequest[]>(
      `/access-requests${status ? `?status=${status}` : ""}`,
    ),
  approve: (id: string) =>
    request<{ request: AccessRequest; resumed_task_id: string | null }>(
      `/access-requests/${id}/approve`,
      { method: "POST", body: JSON.stringify({}) },
    ),
  reject: (id: string) =>
    request<{ request: AccessRequest; failed_task_id: string | null }>(
      `/access-requests/${id}/reject`,
      { method: "POST", body: JSON.stringify({}) },
    ),
  activity: (query: { kind?: string; drw_id?: string } = {}) => {
    const params = new URLSearchParams();
    if (query.kind) params.set("kind", query.kind);
    if (query.drw_id) params.set("drw_id", query.drw_id);
    const suffix = params.toString() ? `?${params.toString()}` : "";
    return request<Activity[]>(`/activity${suffix}`);
  },
  resetDemo: () => request<{ ok: boolean }>("/demo/reset", { method: "POST" }),
};
