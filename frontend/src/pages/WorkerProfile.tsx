import { A, useNavigate, useParams } from "@solidjs/router";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Cpu,
  HardDrive,
  KeyRound,
  ListChecks,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-solid";
import { createMemo, createResource, createSignal, For, Show } from "solid-js";

import { ActivityFeed } from "../components/ActivityFeed";
import { Avatar } from "../components/Avatar";
import { Panel } from "../components/Layout";
import { StatusPill } from "../components/StatusPill";
import { api } from "../lib/api";
import type { Activity, Task, Worker } from "../lib/types";
import { dateTime, duration, longDate, relativeTime } from "../lib/format";
import {
  meta,
  permissionMeta,
  refresh,
  setTaskOpen,
  toast,
  version,
} from "../lib/store";

export function WorkerProfilePage() {
  const params = useParams();
  const navigate = useNavigate();

  const [worker, { refetch }] = createResource<Worker, string>(
    () => `${params.id}:${version()}`,
    () => api.worker(params.id ?? ""),
  );

  const [tasks, { refetch: refetchTasks }] = createResource<Task[], string | null>(
    () => (worker() ? `${worker()!.id}:${version()}` : null),
    () => api.tasks({ drw_id: worker()!.id }),
  );

  const [activity, { refetch: refetchActivity }] = createResource<Activity[], string | null>(
    () => (worker() ? `${worker()!.id}:${version()}` : null),
    () => api.workerActivity(worker()!.id),
  );

  const [grantOpen, setGrantOpen] = createSignal(false);
  const [busy, setBusy] = createSignal(false);

  const available = createMemo(() => {
    const owned = new Set(worker()?.permissions ?? []);
    return (meta()?.permissions ?? []).filter(
      (permission) => !owned.has(permission.key),
    );
  });

  const setPermissions = async (permissions: string[], message: string) => {
    if (!worker()) return;
    setBusy(true);
    try {
      await api.updateWorker(worker()!.id, { permissions });
      toast(message);
      refresh();
      refetch();
      refetchActivity();
    } catch (err) {
      toast("Could not update access", err instanceof Error ? err.message : undefined, "danger");
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async () => {
    if (!worker()) return;
    const next = worker()!.status === "active" ? "paused" : "active";
    setBusy(true);
    try {
      await api.updateWorker(worker()!.id, { status: next });
      toast(
        next === "active" ? "Worker resumed" : "Worker paused",
        next === "active"
          ? `${worker()!.name} can accept work again.`
          : `${worker()!.name} won't accept new tasks until resumed.`,
        next === "active" ? "success" : "info",
      );
      refresh();
      refetch();
      refetchActivity();
    } catch (err) {
      toast("Could not change status", err instanceof Error ? err.message : undefined, "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Show
      when={worker()}
      fallback={
        <div class="panel">
          <div class="empty" style={{ padding: "70px 20px" }}>
            <Show
              when={worker.error}
              fallback={<span class="skeleton" style={{ width: "160px", height: "18px" }} />}
            >
              <span class="empty-icon"><Cpu size={17} /></span>
              <span>This worker could not be loaded.</span>
              <A href="/workforce" class="btn btn-sm">
                Back to workforce
              </A>
            </Show>
          </div>
        </div>
      }
    >
      <div style={{ display: "flex", "flex-direction": "column", gap: "18px" }}>
        <A
          href="/workforce"
          class="panel-link"
          style={{ "align-self": "flex-start", "margin-left": "-8px" }}
        >
          <ArrowLeft size={13} /> Workforce
        </A>

        <div class="panel reveal" style={{ padding: "20px 22px" }}>
          <div style={{ display: "flex", gap: "16px", "flex-wrap": "wrap", "align-items": "flex-start" }}>
            <Avatar name={worker()!.name} size="xl" />
            <div style={{ "min-width": 0, flex: 1 }}>
              <div style={{ display: "flex", "align-items": "center", gap: "10px", "flex-wrap": "wrap" }}>
                <h1 style={{ "font-size": "23px", "letter-spacing": "-0.03em" }}>{worker()!.name}</h1>
                <StatusPill status={worker()!.status} />
                <Show when={worker()!.computer.status === "ready"}>
                  <span class="chip chip-xs" style={{ color: "#a9f2d7", "border-color": "rgba(69,224,166,.24)" }}>
                    <span class="live-dot" style={{ width: "5px", height: "5px" }} /> Online
                  </span>
                </Show>
              </div>
              <div class="dim" style={{ "margin-top": "4px", "font-size": "13px" }}>
                {worker()!.role} · {worker()!.department}
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "14px",
                  "flex-wrap": "wrap",
                  "margin-top": "12px",
                  "font-size": "11.5px",
                  color: "var(--muted)",
                }}
              >
                <span class="mono">{worker()!.employee_id}</span>
                <span>Reports to {worker()!.manager || "—"}</span>
                <span>Hired {longDate(worker()!.created_at)}</span>
                <span>{worker()!.total_tasks_completed} tasks completed</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "7px", "flex-wrap": "wrap" }}>
              <button type="button" class="btn" disabled={busy()} onClick={toggleStatus}>
                <Show when={worker()!.status === "active"} fallback={<Play size={13} />}>
                  <Pause size={13} />
                </Show>
                {worker()!.status === "active" ? "Pause" : "Resume"}
              </button>
              <button
                type="button"
                class="btn btn-primary"
                disabled={worker()!.status !== "active"}
                onClick={() => setTaskOpen(worker()!.id)}
              >
                <Play size={13} /> Assign task
              </button>
            </div>
          </div>
        </div>

        <div class="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
          <div style={{ display: "flex", "flex-direction": "column", gap: "16px" }}>
            <Panel
              title="Recent tasks"
              icon={<ListChecks size={14} />}
              subtitle={`${tasks()?.length ?? 0} runs on record`}
              action={
                <A href="/tasks" class="panel-link">
                  All tasks <ArrowRight size={12} />
                </A>
              }
            >
              <Show
                when={tasks()?.length}
                fallback={<div class="empty">No tasks yet — assign the first one.</div>}
              >
                <div class="list">
                  <For each={tasks()!.slice(0, 8)}>
                    {(task) => (
                      <div class="list-row" onClick={() => navigate(`/tasks/${task.id}`)}>
                        <div style={{ "min-width": 0, flex: 1 }}>
                          <div class="list-title">{task.title}</div>
                          <div class="list-sub">
                            <span>{relativeTime(task.created_at)}</span>
                            <span class="sep" />
                            <span>{task.step_count} steps</span>
                            <Show when={task.status === "completed"}>
                              <span class="sep" />
                              <span>{duration((new Date(task.completed_at!).getTime() - new Date(task.started_at ?? task.created_at).getTime()) / 1000)}</span>
                            </Show>
                          </div>
                        </div>
                        <StatusPill status={task.status} />
                        <ArrowUpRight size={13} style={{ color: "var(--muted)" }} />
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </Panel>

            <Panel
              title="Access & permissions"
              icon={<ShieldCheck size={14} />}
              subtitle="Everything this worker can touch. Changes are audited."
              action={
                <button
                  type="button"
                  class="panel-link"
                  onClick={() => setGrantOpen(!grantOpen())}
                >
                  <Plus size={12} /> Grant access
                </button>
              }
            >
              <div style={{ display: "flex", "flex-wrap": "wrap", gap: "6px" }}>
                <For each={worker()!.permissions}>
                  {(permission) => (
                    <span class={`chip risk-${permissionMeta(permission).risk}`} title={permissionMeta(permission).description}>
                      <span class="chip-dot" />
                      {permissionMeta(permission).label}
                      <button
                        type="button"
                        class="chip-remove"
                        aria-label="Revoke"
                        disabled={busy()}
                        onClick={() =>
                          setPermissions(
                            worker()!.permissions.filter((key) => key !== permission),
                            `${permissionMeta(permission).label} revoked`,
                          )
                        }
                      >
                        <X size={10} />
                      </button>
                    </span>
                  )}
                </For>
              </div>

              <Show when={grantOpen()}>
                <div style={{ "margin-top": "14px", "padding-top": "13px", "border-top": "1px solid var(--line)" }}>
                  <div class="section-label" style={{ "margin-bottom": "8px" }}>
                    Available to grant
                  </div>
                  <Show
                    when={available().length}
                    fallback={<div class="muted" style={{ "font-size": "11.5px" }}>This worker already holds every capability.</div>}
                  >
                    <div style={{ display: "flex", "flex-direction": "column", gap: "5px" }}>
                      <For each={available()}>
                        {(permission) => (
                          <button
                            type="button"
                            class="perm-toggle"
                            disabled={busy()}
                            onClick={() =>
                              setPermissions(
                                [...worker()!.permissions, permission.key],
                                `${permission.label} granted`,
                              )
                            }
                          >
                            <span class={`risk-dot risk-${permission.risk}`} style={{ "margin-top": "6px" }} />
                            <span style={{ flex: 1 }}>
                              <span class="perm-label">{permission.label}</span>
                              <span class="perm-desc">{permission.description}</span>
                            </span>
                            <Plus size={12} style={{ color: "var(--muted)", "margin-top": "3px" }} />
                          </button>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>
              </Show>

              <div class="banner" style={{ "margin-top": "14px" }}>
                <KeyRound size={14} />
                <span>
                  Permissions are the only path to sensitive systems. Anything else needs a
                  formal access request you approve.
                </span>
              </div>
            </Panel>
          </div>

          <div style={{ display: "flex", "flex-direction": "column", gap: "16px" }}>
            <Panel
              title="Computer"
              icon={<Cpu size={14} />}
              action={<StatusPill status={worker()!.computer.status} />}
            >
              <div class="terminal">
                <div class="terminal-bar">
                  <span class="terminal-dot" />
                  <span class="terminal-dot" />
                  <span class="terminal-dot" />
                  <span class="terminal-title">{worker()!.computer.hostname}</span>
                </div>
                <div class="terminal-body">
                  <div class="terminal-line">
                    <span class="terminal-prompt">$</span>drw status {worker()!.employee_id}
                  </div>
                  <div class="terminal-line">
                    <span class="ok">●</span> session active · sso verified · {worker()!.computer.region}
                  </div>
                  <div class="terminal-line">
                    <span class="terminal-prompt">$</span>agent --queue
                  </div>
                  <div class="terminal-line">
                    {tasks()?.filter((task) => ["queued", "running", "awaiting_access"].includes(task.status)).length ?? 0} open ·{" "}
                    {worker()!.total_tasks_completed} completed
                  </div>
                  <div class="terminal-line">
                    <span class="terminal-prompt">$</span>
                    <span class="ok">_</span>
                  </div>
                </div>
              </div>

              <dl class="kv" style={{ "margin-top": "14px" }}>
                <dt>Machine</dt>
                <dd class="mono">{worker()!.computer.id}</dd>
                <dt>System</dt>
                <dd>{worker()!.computer.os}</dd>
                <dt>Region</dt>
                <dd>{worker()!.computer.region} · {worker()!.computer.ip}</dd>
                <dt>Compute</dt>
                <dd>
                  {worker()!.computer.cpu} vCPU · {worker()!.computer.memory_gb} GB RAM ·{" "}
                  {worker()!.computer.disk_gb} GB SSD
                </dd>
                <dt>Provisioned</dt>
                <dd>{dateTime(worker()!.computer.provisioned_at)}</dd>
              </dl>
            </Panel>

            <Panel title="Memory" icon={<HardDrive size={14} />} subtitle="What this worker carries between tasks.">
              <Show
                when={worker()!.memory.length}
                fallback={<div class="muted" style={{ "font-size": "12px" }}>No long-term memory yet.</div>}
              >
                <div style={{ display: "flex", "flex-direction": "column", gap: "8px" }}>
                  <For each={worker()!.memory}>
                    {(entry) => (
                      <div style={{ display: "flex", gap: "8px", "font-size": "11.5px", color: "var(--text-dim)", "line-height": 1.5 }}>
                        <Check size={12} style={{ color: "var(--mint)", "margin-top": "2px", flex: "none" }} />
                        <span>{entry}</span>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </Panel>

            <Panel title="Activity" icon={<Sparkles size={14} />}>
              <Show
                when={activity()?.length}
                fallback={<div class="empty">No activity yet.</div>}
              >
                <ActivityFeed items={activity()!.slice(0, 8)} />
              </Show>
            </Panel>
          </div>
        </div>
      </div>
    </Show>
  );
}
