import { createSignal } from "solid-js";

import type { Meta, PermissionMeta } from "./types";

export type ToastTone = "success" | "info" | "danger";

export interface ToastData {
  id: number;
  title: string;
  body?: string;
  tone: ToastTone;
}

const [version, setVersion] = createSignal(0);
export { version };

export const refresh = () => setVersion((value) => value + 1);

const [toasts, setToasts] = createSignal<ToastData[]>([]);
export { toasts };

let toastId = 0;

export function toast(title: string, body?: string, tone: ToastTone = "success") {
  const id = ++toastId;
  setToasts((list) => [...list, { id, title, body, tone }]);
  window.setTimeout(() => dismissToast(id), 5600);
}

export function dismissToast(id: number) {
  setToasts((list) => list.filter((item) => item.id !== id));
}

export const [hireOpen, setHireOpen] = createSignal(false);
export const [taskOpen, setTaskOpen] = createSignal<string | null>(null);
export const [taskDraft, setTaskDraft] = createSignal<{
  title: string;
  description: string;
} | null>(null);
export const [paletteOpen, setPaletteOpen] = createSignal(false);
export const [mobileNav, setMobileNav] = createSignal(false);

const [meta, setMeta] = createSignal<Meta | null>(null);
export { meta, setMeta };

export function permissionMeta(key: string): PermissionMeta {
  return (
    meta()?.permissions.find((item) => item.key === key) ?? {
      key,
      label: key.replace(/_/g, " "),
      group: "Other",
      risk: "low",
      description: "",
    }
  );
}
