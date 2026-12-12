import { A } from "@solidjs/router";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Cpu,
  ListChecks,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-solid";
import { createResource, For, Show } from "solid-js";

import { ActivityFeed } from "../components/ActivityFeed";
import { Avatar } from "../components/Avatar";
import { PageHeader, Panel } from "../components/Layout";
import { RequestCard } from "../components/RequestCard";
import { StatusPill } from "../components/StatusPill";
import { WorkerCard } from "../components/WorkerCard";
import { api } from "../lib/api";
import { duration, relativeTime } from "../lib/format";
import {
  refresh,
  setHireOpen,
  setTaskOpen,
  version,
} from "../lib/store";
import type { Overview } from "../lib/types";

export function OverviewPage() {
  const [data] = createResource<Overview, number>(version, () => api.overview());

  const metrics = () => data()?.metrics;
  const peak = () =>
    Math.max(...(data()?.throughput.map((entry) => entry.completed) ?? [1]), 1);

  return (
    <>
      <PageHeader
        title="Command center"
        subtitle="Your drop-in workforce, its computers, and everything waiting on you."
        actions={
          <>
            <button type="button" class="btn" onClick={() => setTaskOpen("")}>
              <Play size={13} /> Assign task
            </button>
            <button type="button" class="btn btn-primary" onClick={() => setHireOpen(true)}>
              <Plus size={14} /> Hire worker
            </button>
          </>
        }
      />

      <Show when={data()?.open_tasks.length}>
        <div class="panel reveal" style={{ padding: "11px 15px" }}>
          <div style={{ display: "flex", "align-items": "center", gap: "12px", "flex-wrap": "wrap" }}>
            <span class="live-dot" />
            <span class="section-label" style={{ color: "var(--text-dim)" }}>
              Live now
            </span>
            <For each={data()!.open_tasks.slice(0, 2)}>
              {(task) => (
                <A href={`/tasks/${task.id}`} class="live-task">
                  <span class="truncate">{task.title}</span>
                  <span class="muted">· {task.worker?.name}</span>
                  <StatusPill status={task.status} />
                </A>
              )}
            </For>
            <A href="/tasks" class="panel-link" style={{ "margin-left": "auto" }}>
              All tasks <ArrowRight size={12} />
            </A>
          </div>
        </div>
      </Show>

      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Active workforce"
          icon={<Users size={14} />}
          value={metrics()?.active ?? 0}
          suffix={`of ${metrics()?.workforce ?? 0}`}
          delay={0}
          foot={
            <>
              <div class="avatar-stack">
                <For each={(data()?.roster ?? []).slice(0, 4)}>
                  {(worker) => <Avatar name={worker.name} size="sm" />}
                </For>
              </div>
              <span>{metrics()?.computers_ready ?? 0} computers online</span>
            </>
          }
        />

        <KpiCard
          label="Tasks completed"
          icon={<CheckCircle2 size={14} />}
          value={metrics()?.tasks_completed ?? 0}
          delay={50}
          foot={
            <>
              <span
                class={`delta ${(metrics()?.tasks_delta_pct ?? 0) >= 0 ? "delta-up" : "delta-down"}`}
              >
                {(metrics()?.tasks_delta_pct ?? 0) >= 0 ? "↑" : "↓"}{" "}
                {Math.abs(metrics()?.tasks_delta_pct ?? 0)}%
              </span>
              <span>vs prior 7 days</span>
              <span class="kpi-spark">
                <For each={(data()?.throughput ?? []).slice(-12)}>
                  {(entry) => (
                    <span
                      style={{
                        height: `${Math.max(12, (entry.completed / peak()) * 100)}%`,
                      }}
                    />
                  )}
                </For>
              </span>
            </>
          }
        />

        <KpiCard
          label="Awaiting your approval"
          icon={<ShieldCheck size={14} />}
          value={metrics()?.pending_requests ?? 0}
          delay={100}
          foot={
            <>
              <span class={metrics()?.pending_requests ? "dot dot-amber" : "dot dot-live"} />
              <span>
                {metrics()?.pending_requests
                  ? "Access requests need a decision"
                  : "Nothing blocked right now"}
              </span>
            </>
          }
        />

        <KpiCard
          label="Hours handed back"
          icon={<Clock size={14} />}
          value={metrics()?.hours_returned ?? 0}
          suffix="hrs"
          delay={150}
          foot={
            <>
              <span class="mono" style={{ color: "var(--text-dim)" }}>
                {duration(metrics()?.avg_task_seconds ?? 0)}
              </span>
              <span>median run · {metrics()?.tasks_last_7d ?? 0} this week</span>
            </>
          }
        />
      </div>

      <div class="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div style={{ display: "flex", "flex-direction": "column", gap: "16px" }}>
          <Panel
            title="Workforce"
            icon={<Users size={14} />}
            subtitle="Every worker has an employee ID, a computer and scoped access."
            action={
              <A href="/workforce" class="panel-link">
                View all <ArrowUpRight size={12} />
              </A>
            }
          >
            <Show
              when={data()?.roster.length}
              fallback={
                <div class="empty">
                  <span class="empty-icon"><Users size={16} /></span>
                  <span>No workers yet.</span>
                  <button type="button" class="btn btn-sm btn-primary" onClick={() => setHireOpen(true)}>
                    <Plus size={12} /> Hire your first worker
                  </button>
                </div>
              }
            >
              <div class="worker-grid">
                <For each={data()!.roster.slice(0, 4)}>
                  {(worker, index) => <WorkerCard worker={worker} delay={index() * 40} />}
                </For>
              </div>
            </Show>
          </Panel>

          <Panel
            title="Throughput"
            icon={<Sparkles size={14} />}
            subtitle="Completed tasks over the last 14 days."
            action={<span class="panel-sub">peak {peak()} / day</span>}
          >
            <div style={{ display: "flex", gap: "24px", "align-items": "stretch", "flex-wrap": "wrap" }}>
              <div style={{ flex: "1 1 340px", "min-width": 0 }}>
                <div class="chart">
                  <For each={data()?.throughput ?? []}>
                    {(entry) => (
                      <div
                        class="bar-wrap"
                        classList={{ peak: entry.completed === peak() && entry.completed > 0 }}
                        title={`${entry.label} · ${entry.completed} completed`}
                      >
                        <div class="bar-track">
                          <div
                            class="bar"
                            style={{
                              height: `${Math.max(3, (entry.completed / peak()) * 100)}%`,
                            }}
                          />
                        </div>
                        <span class="bar-label">{entry.label.split(" ")[0]}</span>
                      </div>
                    )}
                  </For>
                </div>
                <div class="chart-legend" style={{ "margin-top": "12px" }}>
                  <span class="legend-key">
                    <span class="legend-swatch" /> Completed tasks
                  </span>
                  <span class="legend-key">
                    <span class="legend-swatch" style={{ background: "var(--mint)" }} /> Peak day
                  </span>
                  <span style={{ "margin-left": "auto" }}>
                    {data()?.metrics.tasks_last_7d ?? 0} in the last 7 days
                  </span>
                </div>
              </div>

              <div style={{ flex: "1 1 190px", "min-width": 0, "border-left": "1px solid var(--line)", "padding-left": "20px" }}>
                <div class="section-label" style={{ "margin-bottom": "6px" }}>
                  By department
                </div>
                <For each={data()?.departments ?? []}>
                  {(dept) => (
                    <div class="dept-row">
                      <span>{dept.name}</span>
                      <span style={{ color: "var(--muted)", "font-size": "10.5px" }}>
                        {dept.workers} {dept.workers === 1 ? "person" : "people"} ·{" "}
                        {dept.tasks} tasks
                      </span>
                      <div class="dept-track">
                        <div
                          class="dept-fill"
                          style={{
                            width: `${Math.min(100, (dept.tasks / Math.max(data()?.metrics.tasks_completed ?? 1, 1)) * 100 + 12)}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </div>
          </Panel>
        </div>

        <div style={{ display: "flex", "flex-direction": "column", gap: "16px" }}>
          <Panel
            title="Needs your approval"
            icon={<ShieldCheck size={14} />}
            subtitle="Workers ask before they act outside their access."
            action={
              <A href="/requests" class="panel-link">
                All requests <ArrowRight size={12} />
              </A>
            }
          >
            <Show
              when={data()?.pending_requests.length}
              fallback={
                <div class="empty" style={{ padding: "22px 12px" }}>
                  <span class="empty-icon"><CheckCircle2 size={16} /></span>
                  <span>Inbox zero. Every worker is unblocked.</span>
                </div>
              }
            >
              <For each={data()!.pending_requests.slice(0, 3)}>
                {(request) => <RequestCard request={request} onDecided={refresh} />}
              </For>
            </Show>
          </Panel>

          <Panel
            title="Live activity"
            icon={<ListChecks size={14} />}
            action={
              <A href="/activity" class="panel-link">
                Audit log <ArrowRight size={12} />
              </A>
            }
          >
            <Show
              when={data()?.activity.length}
              fallback={<div class="empty">Nothing has happened yet.</div>}
            >
              <ActivityFeed items={data()!.activity.slice(0, 7)} compact />
            </Show>
          </Panel>
        </div>
      </div>
    </>
  );
}

function KpiCard(props: {
  label: string;
  icon: any;
  value: number | string;
  suffix?: string;
  foot: any;
  delay?: number;
}) {
  return (
    <div class="panel kpi reveal" style={{ "animation-delay": `${props.delay ?? 0}ms` }}>
      <div class="kpi-top">
        <span class="kpi-label">{props.label}</span>
        <span class="kpi-icon">{props.icon}</span>
      </div>
      <div class="kpi-value">
        {props.value}
        <Show when={props.suffix}>
          <span class="kpi-suffix">{props.suffix}</span>
        </Show>
      </div>
      <div class="kpi-foot">{props.foot}</div>
    </div>
  );
}
