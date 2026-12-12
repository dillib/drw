import { AlertTriangle, Check, Info, X } from "lucide-solid";
import { For, Show } from "solid-js";

import { dismissToast, toasts } from "../lib/store";

export function Toasts() {
  return (
    <div class="toasts" aria-live="polite">
      <For each={toasts()}>
        {(item) => (
          <div class={`toast toast-${item.tone}`}>
            <span class="toast-icon">
              <Show when={item.tone === "success"} fallback={item.tone === "danger" ? <AlertTriangle size={14} /> : <Info size={14} />}>
                <Check size={14} stroke-width={2.5} />
              </Show>
            </span>
            <div class="min-w-0 flex-1">
              <div class="toast-title">{item.title}</div>
              <Show when={item.body}>
                <div class="toast-body">{item.body}</div>
              </Show>
            </div>
            <button
              type="button"
              class="chip-remove"
              aria-label="Dismiss"
              onClick={() => dismissToast(item.id)}
            >
              <X size={12} />
            </button>
          </div>
        )}
      </For>
    </div>
  );
}
