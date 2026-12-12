import { useNavigate } from "@solidjs/router";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-solid";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";

import { api } from "../lib/api";
import {
  hireOpen,
  meta,
  permissionMeta,
  refresh,
  setHireOpen,
  setTaskOpen,
  toast,
} from "../lib/store";
import type { PermissionMeta, Worker } from "../lib/types";
import { Avatar } from "./Avatar";

const STEPS = ["Identity", "Access", "Review"];

export function HireDrawer() {
  const navigate = useNavigate();
  const [step, setStep] = createSignal(1);
  const [name, setName] = createSignal("");
  const [role, setRole] = createSignal("");
  const [department, setDepartment] = createSignal("Claims");
  const [manager, setManager] = createSignal("Dilli B");
  const [selected, setSelected] = createSignal<string[]>([
    "browser",
    "document_read",
    "email_read",
  ]);
  const [submitting, setSubmitting] = createSignal(false);
  const [error, setError] = createSignal("");
  const [hired, setHired] = createSignal<Worker | null>(null);
  const [computerReady, setComputerReady] = createSignal(false);
  const [presetKey, setPresetKey] = createSignal<string>("researcher");

  let poll: number | undefined;
  let nameRef: HTMLInputElement | undefined;

  const reset = () => {
    setStep(1);
    setName("");
    setRole("");
    setDepartment("Claims");
    setManager("Dilli B");
    setSelected(["browser", "document_read", "email_read"]);
    setPresetKey("researcher");
    setError("");
    setHired(null);
    setComputerReady(false);
    setSubmitting(false);
    if (poll) window.clearInterval(poll);
    poll = undefined;
  };

  const close = () => {
    setHireOpen(false);
    window.setTimeout(reset, 240);
  };

  createEffect(() => {
    if (hireOpen()) {
      document.body.style.overflow = "hidden";
      window.setTimeout(() => nameRef?.focus(), 180);
    } else {
      document.body.style.overflow = "";
    }
  });

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape" && hireOpen()) close();
  };
  window.addEventListener("keydown", onKey);
  onCleanup(() => {
    window.removeEventListener("keydown", onKey);
    document.body.style.overflow = "";
    if (poll) window.clearInterval(poll);
  });

  const groups = createMemo(() => {
    const map = new Map<string, PermissionMeta[]>();
    for (const permission of meta()?.permissions ?? []) {
      const list = map.get(permission.group) ?? [];
      list.push(permission);
      map.set(permission.group, list);
    }
    return [...map.entries()];
  });

  const hasHighRisk = createMemo(() =>
    selected().some((key) => permissionMeta(key).risk === "high"),
  );

  const toggle = (key: string) => {
    setPresetKey("");
    setSelected((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  };

  const applyPreset = (key: string) => {
    const preset = meta()?.presets.find((entry) => entry.key === key);
    if (!preset) return;
    setPresetKey(key);
    setSelected([...preset.permissions]);
  };

  const canContinue = () => name().trim().length > 0 && role().trim().length > 0;

  const startPolling = (workerId: string) => {
    if (poll) window.clearInterval(poll);
    poll = window.setInterval(async () => {
      try {
        const worker = await api.worker(workerId);
        if (worker.computer.status === "ready") {
          if (poll) window.clearInterval(poll);
          poll = undefined;
          setComputerReady(true);
          setHired(worker);
          refresh();
        }
      } catch {
        /* keep polling until the server answers */
      }
    }, 1100);
  };

  const hire = async () => {
    if (!canContinue()) {
      setStep(1);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const worker = await api.hire({
        name: name().trim(),
        role: role().trim(),
        department: department(),
        manager: manager().trim(),
        permissions: selected(),
      });
      setHired(worker);
      if (worker.computer.status === "ready") setComputerReady(true);
      else startPolling(worker.id);
      refresh();
      toast("Worker hired", `${worker.name} · ${worker.employee_id} is provisioning now.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not hire this worker");
    } finally {
      setSubmitting(false);
    }
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast("Copied", value);
    } catch {
      toast("Copy failed", "Select the value manually", "danger");
    }
  };

  return (
    <Show when={hireOpen()}>
      <div class="backdrop" onClick={close} />
      <aside class="sheet" role="dialog" aria-label="Hire a drop-in remote worker">
        <header class="sheet-head">
          <div>
            <div class="sheet-eyebrow">New hire</div>
            <h2 class="sheet-title">
              {hired() ? `${hired()!.name} is on the payroll` : "Hire a remote worker"}
            </h2>
            <p class="sheet-sub">
              {hired()
                ? "Identity provisioned. Its computer is being prepared."
                : "An employee ID, a dedicated computer and exactly the access it needs."}
            </p>
          </div>
          <button type="button" class="sheet-close" onClick={close} aria-label="Close">
            <X size={15} />
          </button>
        </header>

        <div class="sheet-body">
          <Show
            when={!hired()}
            fallback={
              <div class="reveal">
                <div
                  style={{
                    display: "flex",
                    "flex-direction": "column",
                    "align-items": "center",
                    gap: "10px",
                    padding: "12px 0 22px",
                    "text-align": "center",
                  }}
                >
                  <span
                    style={{
                      display: "grid",
                      "place-items": "center",
                      width: "56px",
                      height: "56px",
                      "border-radius": "18px",
                      background: "linear-gradient(150deg, rgba(69,224,166,.22), rgba(69,224,166,.05))",
                      border: "1px solid rgba(69,224,166,.3)",
                      color: "var(--mint)",
                    }}
                  >
                    <Check size={26} stroke-width={2.4} />
                  </span>
                  <div>
                    <div style={{ "font-size": "15px", "font-weight": 600 }}>
                      {hired()!.name}
                    </div>
                    <div class="muted" style={{ "font-size": "12px" }}>
                      {hired()!.role} · {hired()!.department}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "7px", "flex-wrap": "wrap", "justify-content": "center" }}>
                    <button type="button" class="copy-value" onClick={() => copy(hired()!.employee_id)}>
                      <span class="muted">ID</span> {hired()!.employee_id} <Copy size={11} />
                    </button>
                    <button type="button" class="copy-value" onClick={() => copy(hired()!.computer.id)}>
                      <span class="muted">VM</span> {hired()!.computer.id} <Copy size={11} />
                    </button>
                  </div>
                </div>

                <div class="panel" style={{ "border-radius": "13px" }}>
                  <div class="panel-body" style={{ display: "grid", gap: "11px" }}>
                    <div class="section-label">Provisioning</div>
                    <ProvisionRow done label="Identity created" detail={hired()!.employee_id} />
                    <ProvisionRow
                      done={computerReady()}
                      busy={!computerReady()}
                      label="Dedicated computer"
                      detail={`${hired()!.computer.id} · ${hired()!.computer.os}`}
                    />
                    <ProvisionRow
                      done={computerReady()}
                      busy={!computerReady()}
                      label="Toolchain installed"
                      detail="Browser desktop · email · drive client"
                    />
                    <ProvisionRow
                      done={computerReady()}
                      busy={!computerReady()}
                      label="Ready for first task"
                      detail={
                        computerReady()
                          ? "All checks passed"
                          : "Waiting for the machine to come online"
                      }
                    />
                  </div>
                </div>

                <div class="banner" style={{ "margin-top": "14px" }}>
                  <ShieldCheck size={15} />
                  <span>
                    Base access: {selected().length} capabilities. Anything beyond that is
                    requested formally and needs your approval.
                  </span>
                </div>
              </div>
            }
          >
            <div class="steps-indicator">
              <For each={STEPS}>
                {(label, index) => (
                  <>
                    <div
                      class="step-pip"
                      classList={{
                        active: step() === index() + 1,
                        done: step() > index() + 1,
                      }}
                    >
                      <span class="step-pip-num">
                        {step() > index() + 1 ? <Check size={11} /> : index() + 1}
                      </span>
                      {label}
                    </div>
                    <Show when={index() < STEPS.length - 1}>
                      <span class="step-line" />
                    </Show>
                  </>
                )}
              </For>
            </div>

            <Show when={step() === 1}>
              <div class="reveal" style={{ display: "grid", gap: "15px" }}>
                <div style={{ display: "flex", "align-items": "center", gap: "12px" }}>
                  <Avatar name={name() || "New Worker"} size="lg" />
                  <div>
                    <div style={{ "font-size": "13px", "font-weight": 550 }}>
                      {name() || "New teammate"}
                    </div>
                    <div class="muted" style={{ "font-size": "11.5px" }}>
                      {role() || "Role appears here"}
                    </div>
                  </div>
                </div>

                <label class="field">
                  <span class="field-label">Full name</span>
                  <input
                    ref={nameRef}
                    class="field-input"
                    value={name()}
                    placeholder="e.g. Alex Rivera"
                    onInput={(event) => setName(event.currentTarget.value)}
                  />
                </label>

                <label class="field">
                  <span class="field-label">Role</span>
                  <input
                    class="field-input"
                    value={role()}
                    placeholder="e.g. Claims Research Analyst"
                    onInput={(event) => setRole(event.currentTarget.value)}
                  />
                </label>

                <div style={{ display: "grid", "grid-template-columns": "1fr 1fr", gap: "12px" }}>
                  <label class="field">
                    <span class="field-label">Department</span>
                    <select
                      class="field-input"
                      value={department()}
                      onChange={(event) => setDepartment(event.currentTarget.value)}
                    >
                      <For each={meta()?.departments ?? ["Operations"]}>
                        {(entry) => <option value={entry}>{entry}</option>}
                      </For>
                    </select>
                  </label>
                  <label class="field">
                    <span class="field-label">
                      Manager <span class="field-optional">optional</span>
                    </span>
                    <input
                      class="field-input"
                      value={manager()}
                      onInput={(event) => setManager(event.currentTarget.value)}
                    />
                  </label>
                </div>

                <div class="field-hint">
                  Every worker gets a unique employee ID, an email-compatible identity and a
                  dedicated Ubuntu computer with a browser desktop.
                </div>
              </div>
            </Show>

            <Show when={step() === 2}>
              <div class="reveal" style={{ display: "grid", gap: "16px" }}>
                <div style={{ display: "flex", gap: "8px" }}>
                  <For each={meta()?.presets ?? []}>
                    {(preset) => (
                      <button
                        type="button"
                        class="preset"
                        classList={{ active: presetKey() === preset.key }}
                        onClick={() => applyPreset(preset.key)}
                      >
                        <div class="preset-label">{preset.label}</div>
                        <div class="preset-desc">{preset.description}</div>
                      </button>
                    )}
                  </For>
                </div>

                <For each={groups()}>
                  {([group, permissions]) => (
                    <div style={{ display: "grid", gap: "7px" }}>
                      <div class="section-label">{group}</div>
                      <For each={permissions}>
                        {(permission) => (
                          <button
                            type="button"
                            class={`perm-toggle risk-${permission.risk}`}
                            classList={{ selected: selected().includes(permission.key) }}
                            onClick={() => toggle(permission.key)}
                          >
                            <span class="perm-check">
                              <Show when={selected().includes(permission.key)}>
                                <Check size={11} stroke-width={3} />
                              </Show>
                            </span>
                            <span style={{ flex: 1, "min-width": 0 }}>
                              <span class="perm-label">{permission.label}</span>
                              <span class="perm-desc">{permission.description}</span>
                            </span>
                            <span class="risk-dot" />
                          </button>
                        )}
                      </For>
                    </div>
                  )}
                </For>

                <Show when={hasHighRisk()}>
                  <div class="banner banner-warn">
                    <TriangleAlert size={15} />
                    <span>
                      You're granting high-risk capabilities. Every high-risk action is logged
                      and always needs human approval before it runs.
                    </span>
                  </div>
                </Show>
              </div>
            </Show>

            <Show when={step() === 3}>
              <div class="reveal" style={{ display: "grid", gap: "16px" }}>
                <div class="panel" style={{ "border-radius": "13px" }}>
                  <div class="panel-body" style={{ display: "flex", gap: "13px", "align-items": "center" }}>
                    <Avatar name={name()} size="lg" />
                    <div style={{ "min-width": 0 }}>
                      <div style={{ "font-size": "14px", "font-weight": 600 }}>{name()}</div>
                      <div class="muted" style={{ "font-size": "12px" }}>
                        {role()} · {department()}
                      </div>
                      <div class="muted" style={{ "font-size": "11px", "margin-top": "2px" }}>
                        Reports to {manager() || "—"}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <div class="section-label" style={{ "margin-bottom": "8px" }}>
                    Base access · {selected().length}
                  </div>
                  <div style={{ display: "flex", "flex-wrap": "wrap", gap: "6px" }}>
                    <For each={selected()}>
                      {(key) => (
                        <span class={`chip risk-${permissionMeta(key).risk}`}>
                          <span class="chip-dot" />
                          {permissionMeta(key).label}
                        </span>
                      )}
                    </For>
                  </div>
                </div>

                <div class="panel" style={{ "border-radius": "13px" }}>
                  <div class="panel-body" style={{ display: "grid", gap: "9px" }}>
                    <div style={{ display: "flex", gap: "9px", "align-items": "center" }}>
                      <Cpu size={14} style={{ color: "var(--muted)" }} />
                      <span style={{ "font-size": "12px" }}>Ubuntu 24.04 · 4 vCPU · 16 GB</span>
                    </div>
                    <div style={{ display: "flex", gap: "9px", "align-items": "center" }}>
                      <Sparkles size={14} style={{ color: "var(--muted)" }} />
                      <span class="muted" style={{ "font-size": "11.5px" }}>
                        Computer provisioning takes about three seconds.
                      </span>
                    </div>
                  </div>
                </div>

                <Show when={error()}>
                  <div class="field-error">{error()}</div>
                </Show>
              </div>
            </Show>
          </Show>
        </div>

        <footer class="sheet-foot">
          <Show
            when={!hired()}
            fallback={
              <>
                <button
                  type="button"
                  class="btn btn-primary"
                  onClick={() => {
                    const id = hired()!.id;
                    close();
                    navigate(`/workforce/${id}`);
                  }}
                >
                  Open profile <ChevronRight size={14} />
                </button>
                <button
                  type="button"
                  class="btn"
                  onClick={() => {
                    const id = hired()!.id;
                    close();
                    setTaskOpen(id);
                  }}
                >
                  Assign a task
                </button>
              </>
            }
          >
            <Show when={step() > 1}>
              <button type="button" class="btn btn-ghost" onClick={() => setStep(step() - 1)}>
                <ChevronLeft size={14} /> Back
              </button>
            </Show>
            <span class="muted" style={{ "font-size": "11px", "margin-left": "auto" }}>
              Step {step()} of {STEPS.length}
            </span>
            <Show
              when={step() < 3}
              fallback={
                <button
                  type="button"
                  class="btn btn-primary"
                  disabled={submitting()}
                  onClick={hire}
                >
                  {submitting() ? <LoaderCircle size={14} class="animate-spin" /> : <Sparkles size={14} />}
                  {submitting() ? "Hiring…" : "Hire worker"}
                </button>
              }
            >
              <button
                type="button"
                class="btn btn-primary"
                disabled={!canContinue()}
                onClick={() => setStep(step() + 1)}
              >
                Continue <ChevronRight size={14} />
              </button>
            </Show>
          </Show>
        </footer>
      </aside>
    </Show>
  );
}

function ProvisionRow(props: {
  label: string;
  detail: string;
  done?: boolean;
  busy?: boolean;
}) {
  return (
    <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
      <span
        style={{
          display: "grid",
          "place-items": "center",
          width: "18px",
          height: "18px",
          "border-radius": "6px",
          flex: "none",
          background: props.done
            ? "rgba(69,224,166,.14)"
            : "rgba(255,255,255,.05)",
          border: `1px solid ${props.done ? "rgba(69,224,166,.35)" : "var(--line)"}`,
          color: props.done ? "var(--mint)" : "var(--muted)",
        }}
      >
        <Show
          when={props.done}
          fallback={
            <Show when={props.busy} fallback={<span style={{ width: "5px", height: "5px", "border-radius": "99px", background: "var(--muted)" }} />}>
              <LoaderCircle size={11} class="animate-spin" />
            </Show>
          }
        >
          <Check size={11} stroke-width={3} />
        </Show>
      </span>
      <div style={{ "min-width": 0 }}>
        <div style={{ "font-size": "12px", "font-weight": 500 }}>{props.label}</div>
        <div class="muted" style={{ "font-size": "10.5px", overflow: "hidden", "text-overflow": "ellipsis", "white-space": "nowrap" }}>
          {props.detail}
        </div>
      </div>
    </div>
  );
}
