import type { JSX } from "solid-js";

export function PageHeader(props: {
  title: string;
  subtitle?: string;
  actions?: JSX.Element;
}) {
  return (
    <div class="page-header reveal">
      <div>
        <h1 class="page-title">{props.title}</h1>
        {props.subtitle ? <p class="page-sub">{props.subtitle}</p> : null}
      </div>
      {props.actions ? <div class="page-actions">{props.actions}</div> : null}
    </div>
  );
}

export function Panel(props: {
  title?: string;
  icon?: JSX.Element;
  action?: JSX.Element;
  subtitle?: string;
  class?: string;
  bodyClass?: string;
  children: JSX.Element;
}) {
  return (
    <section class={`panel ${props.class ?? ""}`}>
      {props.title ? (
        <div class="panel-head">
          <div>
            <h2 class="panel-title">
              {props.icon}
              {props.title}
            </h2>
            {props.subtitle ? <p class="panel-sub mt-1">{props.subtitle}</p> : null}
          </div>
          {props.action}
        </div>
      ) : null}
      <div class={`panel-body ${props.bodyClass ?? ""}`}>{props.children}</div>
    </section>
  );
}

export function Empty(props: { icon?: JSX.Element; title: string; body?: string }) {
  return (
    <div class="empty">
      {props.icon ? <span class="empty-icon">{props.icon}</span> : null}
      <span class="font-medium text-[var(--text-dim)]">{props.title}</span>
      {props.body ? <span>{props.body}</span> : null}
    </div>
  );
}
