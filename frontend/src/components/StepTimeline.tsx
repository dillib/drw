import { For, Show } from "solid-js";

import { clockTime } from "../lib/format";
import type { Step } from "../lib/types";

export function StepTimeline(props: { steps: Step[]; running?: boolean }) {
  return (
    <ol class="steps">
      <For each={props.steps}>
        {(step, index) => (
          <li
            class="step reveal"
            classList={{
              done: step.status === "completed",
              warn: step.status === "needs_permission",
              live: props.running && index() === props.steps.length - 1,
            }}
          >
            <span class="step-node">
              <span class="step-dot" />
            </span>
            <div class="step-card">
              <div class="step-head">
                <span class="step-label">{step.label ?? step.action}</span>
                <span class="step-time">
                  {clockTime(step.timestamp)}
                  {step.duration_ms ? ` · ${(step.duration_ms / 1000).toFixed(1)}s` : ""}
                </span>
              </div>
              <p class="step-thought">{step.thought}</p>
              <Show when={step.observation}>
                <p class="step-obs">{step.observation}</p>
              </Show>
              <Show when={step.status === "needs_permission"}>
                <div class="step-alert">
                  <span style={{ "font-weight": 600 }}>Paused for approval</span>
                  <span>{step.reason}</span>
                </div>
              </Show>
            </div>
          </li>
        )}
      </For>
      <Show when={props.running}>
        <li class="step live">
          <span class="step-node">
            <span class="step-dot" />
          </span>
          <div class="step-live-card">
            <span class="thinking-dots">
              <span />
              <span />
              <span />
            </span>
            Working — reasoning about the next step
          </div>
        </li>
      </Show>
    </ol>
  );
}
