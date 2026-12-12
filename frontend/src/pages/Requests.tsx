import { A } from "@solidjs/router";
import {
  CheckCircle2,
  Clock,
  Inbox,
  ShieldCheck,
  ShieldQuestion,
  XCircle,
} from "lucide-solid";
import { createMemo, createResource, For, Show } from "solid-js";

import { PageHeader } from "../components/Layout";
import { RequestCard } from "../components/RequestCard";
import { RiskBadge, StatusPill } from "../components/StatusPill";
import { api } from "../lib/api";
import { dateTime, relativeTime } from "../lib/format";
import { permissionMeta, version } from "../lib/store";
import type { AccessRequest } from "../lib/types";

export function RequestsPage() {
  const [requests] = createResource<AccessRequest[], number>(version, () =>
    api.requests(),
  );

  const pending = createMemo(() => (requests() ?? []).filter((req) => req.status === "pending"));
  const decided = createMemo(() => (requests() ?? []).filter((req) => req.status !== "pending"));

  return (
    <>
      <PageHeader
        title="Access requests"
        subtitle="Workers ask before they reach outside their remit. Approve with context, decline with a record."
      />

      <div class="grid gap-3 sm:grid-cols-3 reveal">
        <StatCard
          label="Pending review"
          value={pending().length}
          tone="amber"
          icon={<ShieldQuestion size={14} />}
          body={pending().length ? "Runs are paused until you decide." : "No runs are blocked."}
        />
        <StatCard
          label="Approved"
          value={decided().filter((req) => req.status === "approved").length}
          tone="mint"
          icon={<CheckCircle2 size={14} />}
          body="Capabilities granted with a full audit trail."
        />
        <StatCard
          label="Declined"
          value={decided().filter((req) => req.status === "rejected").length}
          tone="rose"
          icon={<XCircle size={14} />}
          body="Blocked requests stay blocked."
        />
      </div>

      <section class="panel reveal">
        <div class="panel-head">
          <h2 class="panel-title">
            <ShieldCheck size={14} /> Needs a decision
          </h2>
          <span class="panel-sub">{pending().length} pending</span>
        </div>
        <div class="panel-body">
          <Show
            when={pending().length}
            fallback={
              <div class="empty" style={{ padding: "34px 12px" }}>
                <span class="empty-icon"><Inbox size={17} /></span>
                <span>Inbox zero — every worker is inside its remit.</span>
              </div>
            }
          >
            <div class="grid gap-3 xl:grid-cols-2">
              <For each={pending()}>
                {(request) => (
                  <div
                    style={{
                      border: "1px solid var(--line)",
                      "border-radius": "13px",
                      padding: "14px 15px",
                      background: "rgba(255,255,255,.02)",
                    }}
                  >
                    <RequestCard request={request} />
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>
      </section>

      <section class="panel reveal">
        <div class="panel-head">
          <h2 class="panel-title">
            <Clock size={14} /> Decision history
          </h2>
          <span class="panel-sub">{decided().length} decisions</span>
        </div>
        <div class="panel-body" style={{ padding: "8px 20px 16px" }}>
          <Show
            when={decided().length}
            fallback={<div class="empty">No decisions yet.</div>}
          >
            <div class="list">
              <For each={decided()}>
                {(request) => (
                  <div class="list-row" style={{ cursor: "default" }}>
                    <div style={{ "min-width": 0, flex: 1 }}>
                      <div class="list-title">
                        {permissionMeta(request.permission).label}{" "}
                        <span class="muted" style={{ "font-weight": 400 }}>
                          for {request.worker?.name ?? request.employee_id}
                        </span>
                      </div>
                      <div class="list-sub">
                        <span>{request.reviewed_by ?? "Manager"}</span>
                        <span class="sep" />
                        <span>{request.reviewed_at ? dateTime(request.reviewed_at) : relativeTime(request.created_at)}</span>
                        <Show when={request.context}>
                          <span class="sep" />
                          <span class="truncate" style={{ "max-width": "280px" }}>
                            {request.context}
                          </span>
                        </Show>
                      </div>
                    </div>
                    <div class="list-meta">
                      <RiskBadge risk={request.risk} />
                      <span class={`pill pill-${request.status === "approved" ? "completed" : "failed"}`}>
                        <span class="dot" />
                        {request.status === "approved" ? "Approved" : "Declined"}
                      </span>
                      <Show when={request.task_id}>
                        <A href={`/tasks/${request.task_id}`} class="panel-link" style={{ "font-size": "11px" }}>
                          Task
                        </A>
                      </Show>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>
      </section>
    </>
  );
}

function StatCard(props: {
  label: string;
  value: number;
  body: string;
  tone: "amber" | "mint" | "rose";
  icon: any;
}) {
  const color = {
    amber: "var(--amber)",
    mint: "var(--mint)",
    rose: "var(--rose)",
  }[props.tone];
  const bg = {
    amber: "rgba(255,197,97,.09)",
    mint: "rgba(69,224,166,.09)",
    rose: "rgba(255,122,144,.09)",
  }[props.tone];

  return (
    <div class="panel reveal" style={{ padding: "15px 17px" }}>
      <div style={{ display: "flex", "align-items": "center", gap: "9px" }}>
        <span
          style={{
            display: "grid",
            "place-items": "center",
            width: "26px",
            height: "26px",
            "border-radius": "8px",
            color,
            background: bg,
          }}
        >
          {props.icon}
        </span>
        <span class="kpi-label">{props.label}</span>
        <span style={{ "margin-left": "auto", "font-size": "24px", "font-weight": 600, "letter-spacing": "-0.03em" }}>
          {props.value}
        </span>
      </div>
      <div class="muted" style={{ "font-size": "11px", "margin-top": "8px" }}>
        {props.body}
      </div>
    </div>
  );
}
