import { Plus, Search, Users } from "lucide-solid";
import { createMemo, createResource, createSignal, For, Show } from "solid-js";

import { PageHeader } from "../components/Layout";
import { WorkerCard } from "../components/WorkerCard";
import { api } from "../lib/api";
import { setHireOpen, version } from "../lib/store";
import type { Worker } from "../lib/types";

const FILTERS = [
  { key: "all", label: "Everyone" },
  { key: "active", label: "Active" },
  { key: "paused", label: "Paused" },
];

export function WorkforcePage() {
  const [query, setQuery] = createSignal("");
  const [filter, setFilter] = createSignal("all");
  const [workers] = createResource<Worker[], number>(version, () => api.workers());

  const visible = createMemo(() => {
    const needle = query().trim().toLowerCase();
    return (workers() ?? []).filter((worker) => {
      if (filter() !== "all" && worker.status !== filter()) return false;
      if (!needle) return true;
      return (
        worker.name.toLowerCase().includes(needle) ||
        worker.role.toLowerCase().includes(needle) ||
        worker.department.toLowerCase().includes(needle) ||
        worker.employee_id.toLowerCase().includes(needle)
      );
    });
  });

  const counts = createMemo(() => ({
    all: workers()?.length ?? 0,
    active: workers()?.filter((worker) => worker.status === "active").length ?? 0,
    paused: workers()?.filter((worker) => worker.status === "paused").length ?? 0,
  }));

  return (
    <>
      <PageHeader
        title="Workforce"
        subtitle="People-shaped AI teammates with their own identity, computer and scoped access."
        actions={
          <button type="button" class="btn btn-primary" onClick={() => setHireOpen(true)}>
            <Plus size={14} /> Hire worker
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
            placeholder="Search name, role or ID…"
            value={query()}
            onInput={(event) => setQuery(event.currentTarget.value)}
          />
        </div>
      </div>

      <Show
        when={visible().length}
        fallback={
          <div class="panel">
            <div class="empty" style={{ padding: "60px 20px" }}>
              <span class="empty-icon"><Users size={18} /></span>
              <span>No workers match this search.</span>
            </div>
          </div>
        }
      >
        <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <For each={visible()}>
            {(worker, index) => <WorkerCard worker={worker} delay={index() * 35} />}
          </For>
          <button
            type="button"
            class="panel reveal"
            style={{
              "min-height": "178px",
              display: "flex",
              "flex-direction": "column",
              "align-items": "center",
              "justify-content": "center",
              gap: "9px",
              "border-style": "dashed",
              color: "var(--muted)",
              cursor: "pointer",
              "animation-delay": `${visible().length * 35}ms`,
            }}
            onClick={() => setHireOpen(true)}
          >
            <span class="empty-icon">
              <Plus size={17} />
            </span>
            <span style={{ "font-size": "12px" }}>Hire another worker</span>
            <span style={{ "font-size": "10.5px" }}>Takes about 30 seconds</span>
          </button>
        </div>
      </Show>
    </>
  );
}
