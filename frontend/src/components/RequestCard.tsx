import { Check, Clock, LoaderCircle, X } from "lucide-solid";
import { createSignal, Show } from "solid-js";

import { api } from "../lib/api";
import { relativeTime } from "../lib/format";
import { permissionMeta, refresh, toast } from "../lib/store";
import type { AccessRequest } from "../lib/types";
import { Avatar } from "./Avatar";
import { RiskBadge } from "./StatusPill";

export function RequestCard(props: { request: AccessRequest; onDecided?: () => void }) {
  const [busy, setBusy] = createSignal<"approve" | "reject" | null>(null);
  const meta = () => permissionMeta(props.request.permission);

  const decide = async (action: "approve" | "reject") => {
    setBusy(action);
    try {
      if (action === "approve") {
        const result = await api.approve(props.request.id);
        toast(
          "Access granted",
          `${meta().label} for ${props.request.worker?.name ?? "the worker"}${
            result.resumed_task_id ? " · task resumed automatically" : ""
          }`,
        );
      } else {
        await api.reject(props.request.id);
        toast(
          "Access declined",
          `${meta().label} stays blocked for ${props.request.worker?.name ?? "the worker"}.`,
          "info",
        );
      }
      refresh();
      props.onDecided?.();
    } catch (err) {
      toast(
        "Action failed",
        err instanceof Error ? err.message : "Try again in a moment.",
        "danger",
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div class="approval">
      <div style={{ display: "flex", "align-items": "flex-start", gap: "10px" }}>
        <Avatar name={props.request.worker?.name ?? "DRW"} size="md" />
        <div style={{ "min-width": 0, flex: 1 }}>
          <div style={{ "font-size": "12.5px", "font-weight": 550 }}>
            {props.request.worker?.name ?? "Worker"}{" "}
            <span class="muted" style={{ "font-weight": 400 }}>
              requests
            </span>
          </div>
          <div style={{ display: "flex", gap: "6px", "align-items": "center", "margin-top": "5px", "flex-wrap": "wrap" }}>
            <span class={`chip chip-xs risk-${meta().risk}`}>
              <span class="chip-dot" />
              {meta().label}
            </span>
            <RiskBadge risk={meta().risk} />
          </div>
        </div>
        <span class="activity-time" style={{ display: "inline-flex", gap: "4px", "align-items": "center" }}>
          <Clock size={10} /> {relativeTime(props.request.created_at)}
        </span>
      </div>

      <p class="approval-reason">“{props.request.reason}”</p>

      <Show when={props.request.context}>
        <div class="muted" style={{ "font-size": "10.5px" }}>
          Context · {props.request.context}
        </div>
      </Show>

      <div class="approval-actions">
        <button
          type="button"
          class="btn btn-sm btn-primary"
          disabled={busy() !== null}
          onClick={() => decide("approve")}
        >
          {busy() === "approve" ? <LoaderCircle size={12} class="animate-spin" /> : <Check size={12} />}
          Approve
        </button>
        <button
          type="button"
          class="btn btn-sm"
          disabled={busy() !== null}
          onClick={() => decide("reject")}
        >
          {busy() === "reject" ? <LoaderCircle size={12} class="animate-spin" /> : <X size={12} />}
          Decline
        </button>
        <Show when={props.request.task_id}>
          <a
            href={`/tasks/${props.request.task_id}`}
            class="panel-link"
            style={{ "margin-left": "auto", "font-size": "11px" }}
          >
            View task
          </a>
        </Show>
      </div>
    </div>
  );
}
