import type { PermissionMeta } from "../lib/types";
import { permissionMeta } from "../lib/store";

export function PermissionChip(props: {
  permission: string;
  meta?: PermissionMeta;
  removable?: boolean;
  onRemove?: () => void;
}) {
  const meta = () => props.meta ?? permissionMeta(props.permission);
  return (
    <span class={`chip risk-${meta().risk}`} title={meta().description}>
      <span class="chip-dot" />
      {meta().label}
      {props.removable ? (
        <button
          type="button"
          class="chip-remove"
          aria-label={`Revoke ${meta().label}`}
          onClick={(event) => {
            event.stopPropagation();
            props.onRemove?.();
          }}
        >
          ×
        </button>
      ) : null}
    </span>
  );
}
