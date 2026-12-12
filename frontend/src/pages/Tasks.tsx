import { useNavigate } from "@solidjs/router";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ListChecks,
  Play,
  Search,
  ShieldAlert,
} from "lucide-solid";
import { createMemo, createResource, createSignal, For, Show } from "solid-js";

import { PageHeader } from "../components/Layout";
import { StatusPill } from "../components/StatusPill";
import { api } from "../lib/api";
import { duration, relativeTime } from "../lib/format";
import { setTaskOpen, version } from "../lib/store";
import type { Task } from "../lib/types";

const FILTERS = [
  { key: "all", label: "All runs" },
  { key: "running", label: "In flight" },
  { key: "awaiting_access", label: "Awaiting access" },
  { key: "completed", label: "Completed" },
  { key: "failed", label: "Failed" },
];

function isLive(status: string) {
  return ["running", "queued", "awaiting_access"].includes(status);
}

function matches(task: Task, filter: string) {
  if (filter === "all") return true;
  if (filter === "running") return isLive(task.status);
  return task.status === filter;
}

export function TasksPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = createSignal("all");
  const [query, setQuery] = createSignal("");
  const [tasks] = createResource<Task[], number>(version, () => api.tasks());

  const visible = createMemo(() => {
    const needle = query().trim().toLowerCase();
    return (tasks() ?? []).filter((task) => {
      if (!matches(task, filter())) return false;
      if (!needle) return true;
      return (
        task.title.toLowerCase().includes(needle) ||
        (task.worker?.name ?? "").toLowerCase().includes(needle) ||
        task.description.toLowerCase().includes(needle)
      );
    });
  });

  const counts = createMemo(() => {
    const list = tasks() ?? [];
    return {
      all: list.length,
      running: list.filter((task) => isLive(task.status)).length,
      awaiting_access: list.filter((task) => task.status === "awaiting_access").length,
      completed: list.filter((task) => task.status === "completed").length,
      failed: list.filter((task) => task.status === "failed").length,
    };
  });

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle="Every run, its live timeline and the deliverable it produced."
        actions={
          <button type="button" class="btn btn-primary" onClick={() => setTaskOpen("")}>
            <Play size={13} /> Assign task
          </button>
        }
      />

      <div
        class="panel reveal"
        style={{ padding: "12px 14px", display: "flex", "align-items": "center", gap: "12px", "flex-wrap": "wrap" }}
      >
        <div class="filters">
          <For each={FILTERS}>
            {(item) => (
              <button
                type="button"
                class="filter-chip"
                classList={{ active: filter() === item.key }}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
                <span class="count">{counts()[item.key as keyof typeof counts]}</span>
              </button>
            )}
          </For>
        </div>
        <div style={{ "margin-left": "auto", position: "relative", "min-width": "200px", flex: "0 1 280px" }}>
          <Search
            size={13}
            style={{ position: "absolute", left: "11px", top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }}
          />
          <input
            class="field-input"
            style={{ height: "33px", "padding-left": "31px", "font-size": "12.5px" }}
            placeholder="Search runs…"
            value={query()}
            onInput={(event) => setQuery(event.currentTarget.value)}
          />
        </div>
      </div>

      <section class="panel reveal">
        <Show
          when={visible().length}
          fallback={
            <div class="empty" style={{ padding: "56px 20px" }}>
              <span class="empty-icon"><ListChecks size={18} /></span>
              <span>No runs match this view.</span>
              <button type="button" class="btn btn-sm btn-primary" onClick={() => setTaskOpen("")}>
                <Play size={12} /> Assign a task
              </button>
            </div>
          }
        >
          <div class="panel-body" style={{ padding: "6px 18px" }}>
            <div class="list">
              <For each={visible()}>
                {(task) => (
                  <div class="list-row" onClick={() => navigate(`/tasks/${task.id}`)}>
                    <span
                      class="activity-icon"
                      style={
                        task.status === "failed"
                          ? { color: "#ffc2cc", background: "rgba(255,122,144,.1)", "border-color": "rgba(255,122,144,.22)" }
                          : task.status === "awaiting_access"
                            ? { color: "#ffe2ab", background: "rgba(255,197,97,.1)", "border-color": "rgba(255,197,97,.22)" }
                            : undefined
                      }
                    >
                      <Show
                        when={task.status === "awaiting_access"}
                        fallback={
                          <Show when={task.status === "completed"} fallback={<Clock size={13} />}>
                            <CheckCircle2 size={13} />
                          </Show>
                        }
                      >
                        <ShieldAlert size={13} />
                      </Show>
                    </span>
                    <div style={{ "min-width": 0, flex: 1 }}>
                      <div class="list-title">{task.title}</div>
                      <div class="list-sub">
                        <span>{task.worker?.name ?? "Unassigned"}</span>
                        <span class="sep" />
                        <span>{task.worker?.department}</span>
                        <span class="sep" />
                        <span>{relativeTime(task.created_at)}</span>
                        <span class="sep" />
                        <span>{task.step_count} steps</span>
                        <Show when={task.status === "completed" && task.started_at && task.completed_at}>
                          <span class="sep" />
                          <span>
                            {duration(
                              (new Date(task.completed_at!).getTime() -
                                new Date(task.started_at!).getTime()) /
                                1000,
                            )}
                          </span>
                        </Show>
                      </div>
                    </div>
                    <div class="list-meta">
                      <StatusPill status={task.status} />
                      <ArrowUpRight size={13} style={{ color: "var(--muted)" }} />
                    </div>
                  </div>
                )}
              </For>
            </div>
          </div>
        </Show>
      </section>
    </>
  );
}
