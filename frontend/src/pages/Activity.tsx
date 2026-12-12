import { Cpu, Download, KeyRound, ListChecks, Power, RefreshCw, Search, UserPlus } from "lucide-solid";
import { createMemo, createResource, createSignal, For, Show } from "solid-js";

import { ActivityFeed } from "../components/ActivityFeed";
import { PageHeader } from "../components/Layout";
import { api } from "../lib/api";
import { longDate } from "../lib/format";
import { refresh, toast, version } from "../lib/store";
import type { Activity, Worker } from "../lib/types";

const KINDS = [
  { key: "all", label: "Everything" },
  { key: "task", label: "Tasks", icon: ListChecks },
  { key: "access", label: "Access", icon: KeyRound },
  { key: "hire", label: "Hires", icon: UserPlus },
  { key: "computer", label: "Computers", icon: Cpu },
  { key: "status", label: "Status", icon: Power },
];

function dayKey(value: string) {
  return new Date(value).toDateString();
}

export function ActivityPage() {
  const [kind, setKind] = createSignal("all");
  const [workerId, setWorkerId] = createSignal("");
  const [query, setQuery] = createSignal("");
  const [resetting, setResetting] = createSignal(false);
  const [entries] = createResource<Activity[], string>(
    () => `${kind()}:${workerId()}:${version()}`,
    () =>
      api.activity({
        kind: kind() === "all" ? undefined : kind(),
        drw_id: workerId() || undefined,
      }),
  );
  const [workers] = createResource<Worker[], number>(version, () => api.workers());

  const visible = createMemo(() => {
    const needle = query().trim().toLowerCase();
    if (!needle) return entries() ?? [];
    return (entries() ?? []).filter(
      (entry) =>
        entry.action.toLowerCase().includes(needle) ||
        entry.details.toLowerCase().includes(needle) ||
        entry.employee_id.toLowerCase().includes(needle),
    );
  });

  const grouped = createMemo(() => {
    const groups: { day: string; items: Activity[] }[] = [];
    for (const entry of visible()) {
      const day = dayKey(entry.timestamp);
      const existing = groups.find((group) => group.day === day);
      if (existing) existing.items.push(entry);
      else groups.push({ day, items: [entry] });
    }
    return groups;
  });

  const resetDemo = async () => {
    if (!window.confirm("Reset the demo workspace? This restores the seeded workers and tasks.")) return;
    setResetting(true);
    try {
      await api.resetDemo();
      refresh();
      toast("Demo workspace reset", "Seeded workers, tasks and requests restored.");
    } catch (err) {
      toast("Reset failed", err instanceof Error ? err.message : undefined, "danger");
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Activity"
        subtitle="The full audit trail — every hire, task, permission and decision."
        actions={
          <button type="button" class="btn" disabled={resetting()} onClick={resetDemo}>
            <RefreshCw size={13} class={resetting() ? "animate-spin" : ""} /> Reset demo
          </button>
        }
      />

      <div
        class="panel reveal"
        style={{ padding: "12px 14px", display: "flex", "align-items": "center", gap: "12px", "flex-wrap": "wrap" }}
      >
        <div class="filters">
          <For each={KINDS}>
            {(item) => (
              <button
                type="button"
                class="filter-chip"
                classList={{ active: kind() === item.key }}
                onClick={() => setKind(item.key)}
              >
                {item.label}
              </button>
            )}
          </For>
        </div>
        <div style={{ display: "flex", gap: "8px", "margin-left": "auto", "flex-wrap": "wrap" }}>
          <select
            class="field-input"
            style={{ height: "33px", width: "170px", "font-size": "12px" }}
            value={workerId()}
            onChange={(event) => setWorkerId(event.currentTarget.value)}
          >
            <option value="">All workers</option>
            <For each={workers() ?? []}>
              {(worker) => <option value={worker.id}>{worker.name}</option>}
            </For>
          </select>
          <div style={{ position: "relative" }}>
            <Search
              size={13}
              style={{ position: "absolute", left: "11px", top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }}
            />
            <input
              class="field-input"
              style={{ height: "33px", width: "190px", "padding-left": "31px", "font-size": "12px" }}
              placeholder="Search the trail…"
              value={query()}
              onInput={(event) => setQuery(event.currentTarget.value)}
            />
          </div>
        </div>
      </div>

      <Show
        when={visible().length}
        fallback={
          <div class="panel">
            <div class="empty" style={{ padding: "58px 20px" }}>
              <span class="empty-icon"><ListChecks size={17} /></span>
              <span>No activity matches these filters.</span>
            </div>
          </div>
        }
      >
        <div style={{ display: "flex", "flex-direction": "column", gap: "14px" }}>
          <For each={grouped()}>
            {(group) => (
              <section class="panel reveal">
                <div class="panel-head" style={{ "padding-bottom": "2px" }}>
                  <h2 class="panel-title" style={{ "font-size": "11px", "letter-spacing": "0.1em", "text-transform": "uppercase", color: "var(--muted)" }}>
                    {group.day === new Date().toDateString() ? "Today" : longDate(group.items[0].timestamp)}
                  </h2>
                  <span class="panel-sub">{group.items.length} events</span>
                </div>
                <div class="panel-body" style={{ padding: "8px 20px 14px" }}>
                  <ActivityFeed items={group.items} compact />
                </div>
              </section>
            )}
          </For>
        </div>
      </Show>
    </>
  );
}
