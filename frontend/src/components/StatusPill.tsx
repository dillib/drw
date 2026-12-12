import { statusLabel } from "../lib/format";

export function StatusPill(props: { status: string }) {
  return (
    <span class={`pill pill-${props.status}`}>
      <span class="dot" />
      {statusLabel(props.status)}
    </span>
  );
}

export function RiskBadge(props: { risk: string }) {
  return <span class={`risk-badge risk-${props.risk}`}>{props.risk}</span>;
}
