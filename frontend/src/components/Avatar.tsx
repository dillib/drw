import { avatarGradient, initials } from "../lib/format";

export function Avatar(props: {
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
  class?: string;
}) {
  const sizeClass = () =>
    props.size && props.size !== "md" ? ` avatar-${props.size}` : "";
  return (
    <span
      class={`avatar${sizeClass()} ${props.class ?? ""}`}
      style={{ background: avatarGradient(props.name) }}
      aria-hidden="true"
    >
      {initials(props.name)}
    </span>
  );
}
