import { useNavigate } from "@solidjs/router";
import {
  ArrowRight,
  CornerDownLeft,
  ListChecks,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-solid";
import { createMemo, createResource, createSignal, For, onCleanup, onMount, Show } from "solid-js";

import { api } from "../lib/api";
import { paletteOpen, setHireOpen, setPaletteOpen, setTaskDraft, setTaskOpen } from "../lib/store";
import type { Worker } from "../lib/types";
import { Avatar } from "./Avatar";

interface Item {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon?: "nav" | "action";
  worker?: { name: string; id: string; role: string };
  run: () => void;
}

export function CommandPalette() {
  const navigate = useNavigate();
  const [query, setQuery] = createSignal("");
  const [active, setActive] = createSignal(0);

  const [workers] = createResource<Worker[], boolean | null>(paletteOpen, async (open) =>
    open ? api.workers().catch(() => []) : [],
  );

  const items = createMemo<Item[]>(() => {
    const base: Item[] = [
      {
        id: "nav-home",
        group: "Navigate",
        label: "Command center",
        hint: "Overview of the whole workforce",
        run: () => navigate("/"),
      },
      {
        id: "nav-workforce",
        group: "Navigate",
        label: "Workforce",
        hint: "Every worker and their computer",
        run: () => navigate("/workforce"),
      },
      {
        id: "nav-tasks",
        group: "Navigate",
        label: "Tasks",
        hint: "Runs, results and live timelines",
        run: () => navigate("/tasks"),
      },
      {
        id: "nav-requests",
        group: "Navigate",
        label: "Access requests",
        hint: "Approve or decline capabilities",
        run: () => navigate("/requests"),
      },
      {
        id: "nav-activity",
        group: "Navigate",
        label: "Activity",
        hint: "Full audit trail",
        run: () => navigate("/activity"),
      },
      {
        id: "act-hire",
        group: "Actions",
        label: "Hire a drop-in remote worker",
        hint: "Identity, computer and base access",
        run: () => setHireOpen(true),
      },
      {
        id: "act-task",
        group: "Actions",
        label: "Assign a task",
        hint: "Dispatch work to a worker",
        run: () => {
          setTaskDraft(null);
          setTaskOpen("");
        },
      },
    ];
    const people: Item[] = (workers() ?? []).map((worker) => ({
      id: `worker-${worker.id}`,
      group: "Workers",
      label: worker.name,
      hint: `${worker.role} · ${worker.employee_id}`,
      worker: { name: worker.name, id: worker.id, role: worker.role },
      run: () => navigate(`/workforce/${worker.id}`),
    }));
    const all = [...base, ...people];
    const needle = query().trim().toLowerCase();
    if (!needle) return all;
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(needle) ||
        (item.hint ?? "").toLowerCase().includes(needle),
    );
  });

  const close = () => {
    setPaletteOpen(false);
    setQuery("");
    setActive(0);
  };

  const choose = (item?: Item) => {
    if (!item) return;
    close();
    item.run();
  };

  const onKey = (event: KeyboardEvent) => {
    if (!paletteOpen()) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, items().length - 1));
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    }
    if (event.key === "Enter") {
      event.preventDefault();
      choose(items()[active()]);
    }
  };

  onMount(() => {
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  const grouped = createMemo(() => {
    const groups: { name: string; items: Item[] }[] = [];
    for (const item of items()) {
      const group = groups.find((entry) => entry.name === item.group);
      if (group) group.items.push(item);
      else groups.push({ name: item.group, items: [item] });
    }
    return groups;
  });

  let inputRef: HTMLInputElement | undefined;

  return (
    <Show when={paletteOpen()}>
      <div class="backdrop" style={{ "z-index": 70 }} onClick={close} />
      <div class="palette" role="dialog" aria-label="Command palette">
        <div class="palette-input">
          <Search size={17} style={{ color: "var(--muted)" }} />
          <input
            ref={inputRef}
            value={query()}
            placeholder="Search workers, runs, or jump somewhere…"
            onInput={(event) => {
              setQuery(event.currentTarget.value);
              setActive(0);
            }}
            autofocus
          />
          <span class="kbd">Esc</span>
        </div>
        <div class="palette-list">
          <Show
            when={items().length}
            fallback={<div class="palette-empty">No matches. Try a worker name or a page.</div>}
          >
            <For each={grouped()}>
              {(group) => (
                <>
                  <div class="palette-group">{group.name}</div>
                  <For each={group.items}>
                    {(item) => {
                      const index = () => items().indexOf(item);
                      return (
                        <button
                          type="button"
                          class="palette-item"
                          classList={{ active: active() === index() }}
                          onMouseEnter={() => setActive(index())}
                          onClick={() => choose(item)}
                        >
                          <Show
                            when={item.worker}
                            fallback={
                              <Show
                                when={item.id.startsWith("act")}
                                fallback={
                                  <Show
                                    when={item.group === "Navigate" && item.id === "nav-tasks"}
                                    fallback={<ArrowRight size={15} />}
                                  >
                                    <ListChecks size={15} />
                                  </Show>
                                }
                              >
                                <Show when={item.id === "act-hire"} fallback={<Plus size={15} />}>
                                  <UserPlus size={15} />
                                </Show>
                              </Show>
                            }
                          >
                            <Avatar name={item.worker!.name} size="sm" />
                          </Show>
                          <span class="truncate">{item.label}</span>
                          <span class="palette-key truncate">{item.hint}</span>
                        </button>
                      );
                    }}
                  </For>
                </>
              )}
            </For>
          </Show>
        </div>
        <div
          style={{
            display: "flex",
            "align-items": "center",
            gap: "14px",
            padding: "9px 14px",
            "border-top": "1px solid var(--line)",
            "font-size": "10.5px",
            color: "var(--muted)",
          }}
        >
          <span style={{ display: "inline-flex", gap: "5px", "align-items": "center" }}>
            <span class="kbd">↑</span>
            <span class="kbd">↓</span> navigate
          </span>
          <span style={{ display: "inline-flex", gap: "5px", "align-items": "center" }}>
            <CornerDownLeft size={11} /> open
          </span>
          <span style={{ "margin-left": "auto", display: "inline-flex", gap: "5px", "align-items": "center" }}>
            <Sparkles size={11} /> DRW console
          </span>
        </div>
      </div>
    </Show>
  );
}
