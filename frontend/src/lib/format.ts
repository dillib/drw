const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function relativeTime(value?: string | null): string {
  if (!value) return "—";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "—";
  const seconds = Math.round((then - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return "just now";
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 86400 * 7) return rtf.format(Math.round(seconds / 86400), "day");
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function clockTime(value?: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function dateTime(value?: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function longDate(value?: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function duration(seconds?: number | null): string {
  if (!seconds || seconds < 1) return "—";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  if (minutes < 60) return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

export function elapsed(start?: string | null, end?: string | null): string {
  if (!start) return "—";
  const finish = end ? new Date(end).getTime() : Date.now();
  return duration((finish - new Date(start).getTime()) / 1000);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const GRADIENTS = [
  ["#8b7bff", "#4f46e5"],
  ["#45e0a6", "#0d9488"],
  ["#63b8ff", "#2563eb"],
  ["#ffc561", "#ea8a16"],
  ["#ff7a90", "#db2777"],
  ["#c084fc", "#7e22ce"],
  ["#5eead4", "#0891b2"],
];

export function avatarGradient(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const [from, to] = GRADIENTS[hash % GRADIENTS.length];
  return `linear-gradient(140deg, ${from}, ${to})`;
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function statusLabel(status: string): string {
  switch (status) {
    case "active":
      return "Active";
    case "paused":
      return "Paused";
    case "terminated":
      return "Terminated";
    case "queued":
      return "Queued";
    case "running":
      return "Running";
    case "awaiting_access":
      return "Awaiting access";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "provisioning":
      return "Provisioning";
    case "ready":
      return "Online";
    default:
      return status;
  }
}
