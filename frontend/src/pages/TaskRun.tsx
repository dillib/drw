import { A, useParams } from "@solidjs/router";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Clock,
  Copy,
  ListChecks,
  LoaderCircle,
  ShieldAlert,
  Sparkles,
} from "lucide-solid";
import {
  createEffect,
  createResource,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";

import { Avatar } from "../components/Avatar";
import { Panel } from "../components/Layout";
import { RequestCard } from "../components/RequestCard";
import { StatusPill } from "../components/StatusPill";
import { StepTimeline } from "../components/StepTimeline";
import { api } from "../lib/api";
import { clockTime, dateTime, duration, elapsed, relativeTime } from "../lib/format";
import { Markdown } from "../lib/markdown";
import { refresh, setTaskDraft, setTaskOpen, toast, version } from "../lib/store";
import type { AccessRequest, Step, Task } from "../lib/types";

interface LiveState {
  status: string;
  steps: Step[];
  result: string | null;
  access_request?: AccessRequest | null;
}

export function TaskRunPage() {
  const params = useParams();
  const [task, { refetch }] = createResource<Task, string>(
    () => `${params.id}:${version()}`,
    () => api.task(params.id ?? ""),
  );

  const [live, setLive] = createSignal<LiveState | null>(null);
  const [lastTask, setLastTask] = createSignal<Task | null>(null);
  const [copied, setCopied] = createSignal(false);
  let source: EventSource | undefined;
  let retryTimer: number | undefined;
  let connectedKey = "";
  let retries = 0;

  const connect = (taskId: string) => {
    if (retryTimer) {
      window.clearTimeout(retryTimer);
      retryTimer = undefined;
    }
    source?.close();
    const stream = new EventSource(`/api/tasks/${taskId}/events`);
    source = stream;
    stream.addEventListener("update", (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent).data) as LiveState;
        retries = 0;
        setLive(payload);
        if (["completed", "failed"].includes(payload.status)) {
          stream.close();
          window.setTimeout(() => {
            refresh();
            refetch();
          }, 350);
        }
      } catch {
        /* ignore malformed frame */
      }
    });
    stream.onerror = () => {
      stream.close();
      const delay = Math.min(1500 * 1.6 ** retries, 15000);
      retries += 1;
      if (retryTimer) window.clearTimeout(retryTimer);
      retryTimer = window.setTimeout(() => {
        retryTimer = undefined;
        connect(taskId);
      }, delay);
    };
  };

  createEffect(() => {
    const current = task.state === "ready" ? task() : undefined;
    if (current) setLastTask(current);
    const key = `${current?.id ?? ""}:${current?.status ?? ""}`;
    if (!current || key === connectedKey) return;
    connectedKey = key;

    if (!["queued", "running", "awaiting_access"].includes(current.status)) {
      source?.close();
      source = undefined;
      setLive(null);
      return;
    }
    connect(current.id);
  });

  onCleanup(() => {
    source?.close();
    if (retryTimer) window.clearTimeout(retryTimer);
  });

  const status = () => live()?.status ?? lastTask()?.status ?? "queued";
  const steps = () => live()?.steps ?? lastTask()?.steps ?? [];
  const result = () => live()?.result ?? lastTask()?.result ?? null;
  const running = () => ["queued", "running"].includes(status());

  const copyResult = async () => {
    if (!result()) return;
    try {
      await navigator.clipboard.writeText(result()!);
      setCopied(true);
      toast("Deliverable copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast("Copy failed", "Select the text manually", "danger");
    }
  };

  const pendingRequest = () => {
    const request =
      live()?.access_request ??
      (lastTask()?.access_request as AccessRequest | null | undefined);
    return request && request.status === "pending" ? request : null;
  };

  return (
    <Show
      when={lastTask()}
      fallback={
        <div class="panel">
          <div class="empty" style={{ padding: "70px 20px" }}>
            <Show
              when={task.error}
              fallback={
                <>
                  <LoaderCircle size={17} class="animate-spin" />
                  <span>Loading run…</span>
                </>
              }
            >
              <span class="empty-icon"><ListChecks size={17} /></span>
              <span>This run could not be loaded.</span>
              <span class="muted" style={{ "font-size": "11px" }}>
                {task.error instanceof Error ? task.error.message : "Connection lost."}
              </span>
              <div style={{ display: "flex", gap: "6px" }}>
                <button type="button" class="btn btn-sm" onClick={() => refetch()}>
                  Retry
                </button>
                <A href="/tasks" class="btn btn-sm">Back to tasks</A>
              </div>
            </Show>
          </div>
        </div>
      }
    >
      <div style={{ display: "flex", "flex-direction": "column", gap: "18px" }}>
        <div style={{ display: "flex", "align-items": "center", gap: "8px" }}>
          <A href="/tasks" class="panel-link" style={{ "margin-left": "-8px" }}>
            <ArrowLeft size={13} /> Tasks
          </A>
          <ChevronRight size={12} style={{ color: "var(--muted)" }} />
          <span class="mono muted" style={{ "font-size": "11px" }}>
            {lastTask()!.id}
          </span>
        </div>

        <div class="panel reveal" style={{ padding: "20px 22px" }}>
          <div style={{ display: "flex", gap: "16px", "flex-wrap": "wrap", "align-items": "flex-start" }}>
            <div style={{ "min-width": 0, flex: 1 }}>
              <div style={{ display: "flex", "align-items": "center", gap: "9px", "flex-wrap": "wrap" }}>
                <StatusPill status={status()} />
                <Show when={running()}>
                  <span class="chip chip-xs" style={{ color: "#cfe9ff", "border-color": "rgba(99,184,255,.26)" }}>
                    <span class="live-dot" style={{ width: "5px", height: "5px", background: "var(--sky)" }} /> live
                  </span>
                </Show>
                <span class="muted" style={{ "font-size": "11px" }}>
                  created {relativeTime(lastTask()!.created_at)}
                </span>
              </div>
              <h1 style={{ "font-size": "23px", "letter-spacing": "-0.03em", "margin-top": "9px" }}>
                {lastTask()!.title}
              </h1>
              <p class="dim" style={{ "font-size": "12.5px", "margin-top": "6px", "max-width": "760px" }}>
                {lastTask()!.description}
              </p>
            </div>
            <div style={{ display: "flex", gap: "8px", "flex-wrap": "wrap" }}>
              <Show when={lastTask()!.worker}>
                <A href={`/workforce/${lastTask()!.worker!.id}`} class="btn">
                  <Avatar name={lastTask()!.worker!.name} size="sm" />
                  <span>{lastTask()!.worker!.name}</span>
                  <ChevronRight size={12} />
                </A>
              </Show>
              <button
                type="button"
                class="btn"
                onClick={() => {
                  setTaskDraft({
                    title: lastTask()!.title,
                    description: lastTask()!.description,
                  });
                  setTaskOpen(lastTask()!.worker?.id ?? "");
                }}
              >
                <Sparkles size={13} /> Re-run
              </button>
            </div>
          </div>
        </div>

        <div class="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
          <Panel
            title="Run timeline"
            icon={<ListChecks size={14} />}
            subtitle={`${steps().length} steps · every action is recorded`}
            action={
              <Show when={running()}>
                <span class="chip chip-xs">
                  <LoaderCircle size={10} class="animate-spin" /> working
                </span>
              </Show>
            }
          >
            <Show
              when={steps().length}
              fallback={
                <div class="empty">
                  <LoaderCircle size={16} class="animate-spin" />
                  <span>The worker is picking up the task…</span>
                </div>
              }
            >
              <StepTimeline steps={steps()} running={running() && status() === "running"} />
            </Show>

            <Show when={status() === "awaiting_access"}>
              <div class="banner banner-warn" style={{ "margin-top": "16px" }}>
                <ShieldAlert size={15} />
                <span>
                  The worker stopped at the boundary of its access. Approve the request on the
                  right to let it continue — the run resumes from this step.
                </span>
              </div>
            </Show>
          </Panel>

          <div style={{ display: "flex", "flex-direction": "column", gap: "16px" }}>
            <Show when={status() === "awaiting_access" && pendingRequest()}>
              <div
                class="panel reveal"
                style={{ "border-color": "rgba(255,197,97,.28)", background: "linear-gradient(180deg, rgba(255,197,97,.07), rgba(255,255,255,.015))" }}
              >
                <div class="panel-head">
                  <h2 class="panel-title" style={{ color: "#ffe2ab" }}>
                    <ShieldAlert size={14} /> Waiting on your decision
                  </h2>
                </div>
                <div class="panel-body">
                  <RequestCard request={pendingRequest()!} onDecided={() => refetch()} />
                </div>
              </div>
            </Show>

            <Panel
              title="Deliverable"
              icon={<Check size={14} />}
              action={
                <Show when={result()}>
                  <button type="button" class="panel-link" onClick={copyResult}>
                    {copied() ? <Check size={12} /> : <Copy size={12} />}
                    {copied() ? "Copied" : "Copy"}
                  </button>
                </Show>
              }
            >
              <Show
                when={result()}
                fallback={
                  <div class="empty" style={{ padding: "28px 12px" }}>
                    <LoaderCircle size={16} class={running() ? "animate-spin" : ""} />
                    <span>
                      {status() === "awaiting_access"
                        ? "A draft is held until access is granted."
                        : "The deliverable appears here when the run finishes."}
                    </span>
                  </div>
                }
              >
                <Markdown text={result()!} />
              </Show>
            </Panel>

            <Panel title="Run details" icon={<Clock size={14} />}>
              <dl class="kv">
                <dt>Worker</dt>
                <dd>{lastTask()!.worker?.name ?? "—"}</dd>
                <dt>Employee</dt>
                <dd class="mono">{lastTask()!.worker?.employee_id ?? "—"}</dd>
                <dt>Status</dt>
                <dd>{status().replace(/_/g, " ")}</dd>
                <dt>Started</dt>
                <dd>{lastTask()!.started_at ? clockTime(lastTask()!.started_at) : "—"}</dd>
                <Show when={lastTask()!.completed_at}>
                  <dt>Finished</dt>
                  <dd>{dateTime(lastTask()!.completed_at)}</dd>
                </Show>
                <dt>Elapsed</dt>
                <dd>{elapsed(lastTask()!.started_at, lastTask()!.completed_at ?? undefined)}</dd>
                <dt>Steps</dt>
                <dd>{steps().length}</dd>
              </dl>
            </Panel>
          </div>
        </div>
      </div>
    </Show>
  );
}
