import { useNavigate } from "@solidjs/router";
import {
  ArrowRight,
  Cpu,
  LoaderCircle,
  Play,
  Sparkles,
  Wand2,
  X,
} from "lucide-solid";
import {
  createEffect,
  createMemo,
  createResource,
  createSignal,
  For,
  Show,
} from "solid-js";

import { api } from "../lib/api";
import {
  permissionMeta,
  refresh,
  setTaskDraft,
  setTaskOpen,
  taskDraft,
  taskOpen,
  toast,
} from "../lib/store";
import { Avatar } from "./Avatar";
import type { Worker } from "../lib/types";

const TEMPLATES = [
  {
    key: "research",
    label: "Regulatory brief",
    title: "Research and summarise the latest regulatory changes",
    description:
      "Review this quarter's regulatory circulars, summarise what changed for our team and email the summary to the leadership group by Friday.",
  },
  {
    key: "reconcile",
    label: "Reconcile ledger",
    title: "Reconcile the November invoice ledger",
    description:
      "Match every line item against the ledger, isolate the variances and prepare a report of the exceptions with recommended fixes.",
  },
  {
    key: "support",
    label: "Member reply",
    title: "Resolve the duplicate charge for member 8842",
    description:
      "Review the ticket history and billing record, confirm the duplicate charge and draft a reply that resolves it without escalation.",
  },
];

function detectMissing(permissions: string[], text: string): string | null {
  const has = (key: string) => permissions.includes(key);
  const wants = (words: string[]) => words.some((word) => text.includes(word));
  if (wants(["email"]) && wants(["send", "summary", "digest", "draft", "outreach", "notify"]) && !has("email_send")) {
    return "email_send";
  }
  if (wants(["slack"]) && wants(["post", "update", "announce"]) && !has("slack_write")) {
    return "slack_write";
  }
  if (wants(["spreadsheet", "report", "write up", "write-up", "create a doc", "update the doc"]) && !has("document_write")) {
    return "document_write";
  }
  if (wants(["script", "sql", "dbt", "pipeline", "run a query"]) && !has("code_exec")) {
    return "code_exec";
  }
  if (wants(["crm", "salesforce", "claims system", "billing system"]) && !has("internal_systems")) {
    return "internal_systems";
  }
  return null;
}

export function TaskDrawer() {
  const navigate = useNavigate();
  const [workerId, setWorkerId] = createSignal("");
  const [title, setTitle] = createSignal("");
  const [description, setDescription] = createSignal("");
  const [submitting, setSubmitting] = createSignal(false);
  const [error, setError] = createSignal("");
  const [template, setTemplate] = createSignal("");

  const [workers] = createResource<Worker[], string | null>(taskOpen, async (open) =>
    open === null ? [] : api.workers().catch(() => []),
  );

  createEffect(() => {
    const target = taskOpen();
    if (target !== null) {
      document.body.style.overflow = "hidden";
      const draft = taskDraft();
      if (draft) {
        setTitle(draft.title);
        setDescription(draft.description);
        setTaskDraft(null);
      }
      if (target) setWorkerId(target);
      else if (!workerId()) {
        const firstActive = workers()?.find((worker) => worker.status === "active");
        if (firstActive) setWorkerId(firstActive.id);
      }
    } else {
      document.body.style.overflow = "";
    }
  });

  createEffect(() => {
    if (taskOpen() === null) {
      setTitle("");
      setDescription("");
      setError("");
      setTemplate("");
    }
  });

  const selected = createMemo(() =>
    (workers() ?? []).find((worker) => worker.id === workerId()),
  );

  const missing = createMemo(() => {
    const worker = selected();
    if (!worker) return null;
    return detectMissing(
      worker.permissions,
      `${title()} ${description()}`.toLowerCase(),
    );
  });

  const close = () => setTaskOpen(null);

  const submit = async () => {
    if (!workerId() || !title().trim() || !description().trim()) {
      setError("Pick a worker, then add a title and clear instructions.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const task = await api.createTask({
        drw_id: workerId(),
        title: title().trim(),
        description: description().trim(),
      });
      if (selected()) {
        toast(
          "Task dispatched",
          `${selected()!.name} is working on “${task.title}”.`,
        );
      }
      close();
      refresh();
      navigate(`/tasks/${task.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not dispatch this task");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Show when={taskOpen() !== null}>
      <div class="backdrop" onClick={close} />
      <aside class="sheet" role="dialog" aria-label="Assign a task">
        <header class="sheet-head">
          <div>
            <div class="sheet-eyebrow">New task</div>
            <h2 class="sheet-title">Assign work</h2>
            <p class="sheet-sub">
              The worker plans, works, verifies and asks for anything it's missing.
            </p>
          </div>
          <button type="button" class="sheet-close" onClick={close} aria-label="Close">
            <X size={15} />
          </button>
        </header>

        <div class="sheet-body">
          <div style={{ display: "grid", gap: "17px" }}>
            <div>
              <div class="section-label" style={{ "margin-bottom": "8px" }}>
                Who should do this?
              </div>
              <div style={{ display: "grid", gap: "6px" }}>
                <For each={(workers() ?? []).filter((worker) => worker.status !== "terminated")}>
                  {(worker) => (
                    <button
                      type="button"
                      class="perm-toggle"
                      style={{
                        "align-items": "center",
                        opacity: worker.status === "active" ? 1 : 0.55,
                      }}
                      classList={{ selected: workerId() === worker.id }}
                      onClick={() => setWorkerId(worker.id)}
                    >
                      <Avatar name={worker.name} size="sm" />
                      <span style={{ flex: 1, "min-width": 0 }}>
                        <span class="perm-label">
                          {worker.name}{" "}
                          <span class="mono muted" style={{ "font-size": "10px" }}>
                            {worker.employee_id}
                          </span>
                        </span>
                        <span class="perm-desc">
                          {worker.role} · {worker.department} ·{" "}
                          {worker.status === "active" ? "available" : worker.status}
                        </span>
                      </span>
                      <Show when={worker.computer.status !== "ready"}>
                        <span class="chip chip-xs">
                          <Cpu size={10} /> provisioning
                        </span>
                      </Show>
                    </button>
                  )}
                </For>
              </div>
            </div>

            <div>
              <div class="section-label" style={{ "margin-bottom": "8px" }}>
                Start from a template
              </div>
              <div style={{ display: "flex", gap: "6px", "flex-wrap": "wrap" }}>
                <For each={TEMPLATES}>
                  {(item) => (
                    <button
                      type="button"
                      class="filter-chip"
                      classList={{ active: template() === item.key }}
                      onClick={() => {
                        setTemplate(template() === item.key ? "" : item.key);
                        setTitle(item.title);
                        setDescription(item.description);
                      }}
                    >
                      <Wand2 size={11} style={{ display: "inline", "margin-right": "4px" }} />
                      {item.label}
                    </button>
                  )}
                </For>
              </div>
            </div>

            <label class="field">
              <span class="field-label">Task title</span>
              <input
                class="field-input"
                value={title()}
                placeholder="e.g. Summarise the Q4 regulatory circulars"
                onInput={(event) => setTitle(event.currentTarget.value)}
              />
            </label>

            <label class="field">
              <span class="field-label">Instructions</span>
              <textarea
                class="field-input"
                rows={6}
                value={description()}
                placeholder="Be specific about the deliverable, the sources to use and who it is for."
                onInput={(event) => setDescription(event.currentTarget.value)}
              />
            </label>

            <Show when={selected()}>
              <div class="panel" style={{ "border-radius": "12px" }}>
                <div class="panel-body" style={{ display: "grid", gap: "10px" }}>
                  <div style={{ display: "flex", "align-items": "center", gap: "8px" }}>
                    <Sparkles size={13} style={{ color: "var(--accent)" }} />
                    <span style={{ "font-size": "11.5px", "font-weight": 550 }}>
                      Capability check
                    </span>
                  </div>
                  <div style={{ display: "flex", "flex-wrap": "wrap", gap: "5px" }}>
                    <For each={selected()!.permissions}>
                      {(key) => (
                        <span class={`chip chip-xs risk-${permissionMeta(key).risk}`}>
                          <span class="chip-dot" />
                          {permissionMeta(key).label}
                        </span>
                      )}
                    </For>
                  </div>
                  <Show
                    when={missing()}
                    fallback={
                      <div class="muted" style={{ "font-size": "11.5px" }}>
                        Everything this task needs is already covered.
                      </div>
                    }
                  >
                    <div class="banner banner-warn" style={{ padding: "9px 10px" }}>
                      <ArrowRight size={13} />
                      <span>
                        This looks like it needs <strong>{permissionMeta(missing()!).label}</strong>.
                        The worker will pause and raise an access request for your approval.
                      </span>
                    </div>
                  </Show>
                </div>
              </div>
            </Show>

            <Show when={error()}>
              <div class="field-error">{error()}</div>
            </Show>
          </div>
        </div>

        <footer class="sheet-foot">
          <button type="button" class="btn btn-ghost" onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            class="btn btn-primary"
            style={{ "margin-left": "auto" }}
            disabled={submitting()}
            onClick={submit}
          >
            {submitting() ? (
              <LoaderCircle size={14} class="animate-spin" />
            ) : (
              <Play size={13} />
            )}
            {submitting() ? "Dispatching…" : "Run task"}
          </button>
        </footer>
      </aside>
    </Show>
  );
}
