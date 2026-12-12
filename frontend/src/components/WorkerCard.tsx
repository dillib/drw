import { A } from "@solidjs/router";
import { ArrowUpRight, Cpu } from "lucide-solid";
import { For, Show } from "solid-js";

import { permissionMeta } from "../lib/store";
import type { Worker } from "../lib/types";
import { Avatar } from "./Avatar";
import { StatusPill } from "./StatusPill";

export function WorkerCard(props: { worker: Worker; delay?: number }) {
  return (
    <A
      href={`/workforce/${props.worker.id}`}
      class="panel worker-card reveal"
      style={{ "animation-delay": `${props.delay ?? 0}ms` }}
    >
      <div style={{ display: "flex", "align-items": "flex-start", gap: "11px" }}>
        <Avatar name={props.worker.name} size="lg" />
        <div style={{ "min-width": 0, flex: 1 }}>
          <div class="worker-name">
            {props.worker.name}
            <Show when={props.worker.status !== "active"}>
              <span class={`risk-dot risk-${props.worker.status === "paused" ? "medium" : "high"}`} />
            </Show>
          </div>
          <div class="worker-role">{props.worker.role}</div>
        </div>
        <ArrowUpRight size={15} class="card-arrow" />
      </div>

      <div class="worker-meta">
        <span class="mono">{props.worker.employee_id}</span>
        <span class="sep" />
        <span>{props.worker.department}</span>
        <Show when={props.worker.manager}>
          <span class="sep" />
          <span class="truncate">{props.worker.manager}</span>
        </Show>
      </div>

      <div class="worker-perms">
        <For each={props.worker.permissions.slice(0, 3)}>
          {(permission) => (
            <span class={`chip chip-xs risk-${permissionMeta(permission).risk}`}>
              <span class="chip-dot" />
              {permissionMeta(permission).label}
            </span>
          )}
        </For>
        <Show when={props.worker.permissions.length > 3}>
          <span class="chip chip-xs">+{props.worker.permissions.length - 3}</span>
        </Show>
      </div>

      <div class="worker-foot">
        <span class={`comp comp-${props.worker.computer.status}`}>
          <Cpu size={12} />
          {props.worker.computer.status === "ready" ? "Online" : "Provisioning"}
        </span>
        <span>
          {props.worker.total_tasks_completed} task
          {props.worker.total_tasks_completed === 1 ? "" : "s"} done
        </span>
        <StatusPill status={props.worker.status} />
      </div>
    </A>
  );
}
