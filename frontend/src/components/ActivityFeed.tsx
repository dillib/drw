import { Cpu, KeyRound, ListChecks, Power, UserPlus } from "lucide-solid";
import { For, Show } from "solid-js";

import { relativeTime } from "../lib/format";
import type { Activity } from "../lib/types";

function kindIcon(kind: string) {
  switch (kind) {
    case "task":
      return <ListChecks size={13} />;
    case "access":
      return <KeyRound size={13} />;
    case "hire":
      return <UserPlus size={13} />;
    case "computer":
      return <Cpu size={13} />;
    case "status":
      return <Power size={13} />;
    default:
      return <ListChecks size={13} />;
  }
}

export function ActivityFeed(props: { items: Activity[]; compact?: boolean }) {
  return (
    <div class="activity">
      <For each={props.items}>
        {(item) => (
          <div class="activity-item">
            <span class={`activity-icon kind-${item.kind}`}>{kindIcon(item.kind)}</span>
            <div style={{ "min-width": 0, flex: 1 }}>
              <div class="activity-title">
                {item.action}
                <Show when={item.employee_id && props.compact}>
                  <span class="mono muted" style={{ "font-size": "10px", "margin-left": "6px" }}>
                    {item.employee_id}
                  </span>
                </Show>
              </div>
              <div class="activity-detail">{item.details}</div>
            </div>
            <span class="activity-time">{relativeTime(item.timestamp)}</span>
          </div>
        )}
      </For>
    </div>
  );
}
