import { A, useLocation } from "@solidjs/router";
import {
  Activity as ActivityIcon,
  Bell,
  ChevronRight,
  LayoutDashboard,
  ListChecks,
  Menu,
  Search,
  ShieldCheck,
  Users,
} from "lucide-solid";
import {
  createEffect,
  createResource,
  ErrorBoundary,
  For,
  onCleanup,
  onMount,
  Show,
  type JSX,
} from "solid-js";

import { api } from "../lib/api";
import type { Stats } from "../lib/types";
import {
  meta,
  mobileNav,
  paletteOpen,
  setHireOpen,
  setMeta,
  setMobileNav,
  setPaletteOpen,
  version,
} from "../lib/store";
import { Avatar } from "./Avatar";
import { CommandPalette } from "./CommandPalette";
import { HireDrawer } from "./HireDrawer";
import { TaskDrawer } from "./TaskDrawer";
import { Toasts } from "./Toasts";

const NAV = [
  { href: "/", label: "Command center", icon: LayoutDashboard, exact: true },
  { href: "/workforce", label: "Workforce", icon: Users },
  { href: "/tasks", label: "Tasks", icon: ListChecks },
  { href: "/requests", label: "Access requests", icon: ShieldCheck, badge: "requests" },
  { href: "/activity", label: "Activity", icon: ActivityIcon },
];

function pageTitle(path: string): string {
  if (path === "/") return "Command center";
  if (path.startsWith("/workforce/")) return "Worker profile";
  if (path === "/workforce") return "Workforce";
  if (path.startsWith("/tasks/")) return "Task run";
  if (path === "/tasks") return "Tasks";
  if (path === "/requests") return "Access requests";
  if (path === "/activity") return "Activity";
  return "Operations";
}

function isActive(path: string, href: string, exact?: boolean) {
  if (exact) return path === href;
  return path === href || path.startsWith(`${href}/`);
}

export function Shell(props: { children?: JSX.Element }) {
  const location = useLocation();
  const [stats] = createResource<Stats | null, number>(version, () =>
    api.stats().catch(() => null),
  );
  let boundaryReset: (() => void) | undefined;

  createEffect(() => {
    location.pathname;
    setMobileNav(false);
    window.scrollTo({ top: 0 });
    if (boundaryReset) {
      const reset = boundaryReset;
      boundaryReset = undefined;
      reset();
    }
  });

  onMount(async () => {
    if (!meta()) {
      try {
        setMeta(await api.meta());
      } catch {
        /* the console still renders without the catalogue */
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(!paletteOpen());
      }
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  const pending = () => stats()?.pending_requests ?? 0;
  const running = () => (stats()?.running_tasks ?? 0) + (stats()?.awaiting_tasks ?? 0);

  return (
    <div class="shell">
      <Show when={mobileNav()}>
        <div
          class="backdrop"
          style={{ "z-index": 35 }}
          onClick={() => setMobileNav(false)}
        />
      </Show>

      <aside class="sidebar" classList={{ "sidebar-open": mobileNav() }}>
        <div class="sidebar-head">
          <A href="/" class="brand">
            <span class="brand-mark">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M7 5h5.5a7 7 0 0 1 0 14H7V5Z"
                  stroke="currentColor"
                  stroke-width="2.4"
                  stroke-linejoin="round"
                />
                <path d="M11 9.5h4a2.5 2.5 0 0 1 0 5h-4" stroke="currentColor" stroke-width="1.8" />
              </svg>
            </span>
            <span class="brand-text">
              <strong>DRW</strong>
              <span>Operations</span>
            </span>
          </A>
        </div>

        <div class="workspace">
          <span class="workspace-dot" />
          <div class="min-w-0 flex-1">
            <div class="workspace-name">Claims &amp; Ops</div>
            <div class="workspace-sub">
              {stats()?.workforce ?? "—"} workers · demo workspace
            </div>
          </div>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" style={{ color: "var(--muted)" }}>
            <path d="m7 15 5 5 5-5M7 9l5-5 5 5" />
          </svg>
        </div>

        <nav class="nav">
          <div class="nav-label">Operate</div>
          <For each={NAV}>
            {(item) => (
              <A
                href={item.href}
                class="nav-link"
                classList={{
                  active: isActive(location.pathname, item.href, item.exact),
                }}
              >
                <item.icon size={16} stroke-width={1.9} />
                <span>{item.label}</span>
                <Show when={item.badge === "requests" && pending() > 0}>
                  <span class="nav-badge">{pending()}</span>
                </Show>
                <Show when={item.href === "/tasks" && running() > 0}>
                  <span class="nav-badge live">{running()} live</span>
                </Show>
              </A>
            )}
          </For>
          <div class="nav-label">Quick actions</div>
          <button class="nav-link" type="button" onClick={() => setHireOpen(true)}>
            <Users size={16} stroke-width={1.9} />
            <span>Hire a worker</span>
          </button>
          <button class="nav-link" type="button" onClick={() => setPaletteOpen(true)}>
            <Search size={16} stroke-width={1.9} />
            <span>Search console</span>
            <span class="kbd" style={{ "margin-left": "auto" }}>⌘K</span>
          </button>
        </nav>

        <div class="sidebar-foot">
          <div class="capacity">
            <div class="capacity-head">
              <span>Computers online</span>
              <span class="mono" style={{ color: "var(--text-dim)" }}>
                {stats()?.computers_ready ?? 0}/{stats()?.workforce ?? 0}
              </span>
            </div>
            <div class="capacity-bar">
              <div
                class="capacity-fill"
                style={{
                  width: `${Math.round(((stats()?.computers_ready ?? 0) / Math.max(stats()?.workforce ?? 1, 1)) * 100)}%`,
                }}
              />
            </div>
          </div>
          <div class="user-chip">
            <Avatar name="Dilli B" size="sm" />
            <div class="min-w-0 flex-1">
              <div class="user-chip-name">Dilli B</div>
              <div class="user-chip-role">Operations director</div>
            </div>
            <Bell size={14} style={{ color: "var(--muted)" }} />
          </div>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <button
            class="btn btn-icon mobile-only"
            type="button"
            aria-label="Open navigation"
            onClick={() => setMobileNav(true)}
          >
            <Menu size={17} />
          </button>
          <div class="crumb">
            <span class="crumb-root">Operations</span>
            <ChevronRight size={13} />
            <span class="crumb-page">{pageTitle(location.pathname)}</span>
          </div>
          <div class="topbar-actions">
            <button class="search-trigger" type="button" onClick={() => setPaletteOpen(true)}>
              <Search size={14} />
              <span>Search console</span>
              <span class="kbd">⌘K</span>
            </button>
            <div class="status-chip">
              <span class="dot dot-live" />
              All systems nominal
            </div>
            <A href="/requests" class="btn btn-icon" aria-label="Pending approvals">
              <Bell size={16} />
              <Show when={pending() > 0}>
                <span
                  style={{
                    position: "absolute",
                    "margin-left": "14px",
                    "margin-top": "-14px",
                    width: "7px",
                    height: "7px",
                    "border-radius": "99px",
                    background: "var(--amber)",
                    "box-shadow": "0 0 8px var(--amber)",
                  }}
                />
              </Show>
            </A>
            <Avatar name="Dilli B" size="sm" />
          </div>
        </header>

        <main class="page">
          <ErrorBoundary
            fallback={(error, reset) => {
              boundaryReset = reset;
              return (
                <div class="panel">
                  <div class="empty" style={{ padding: "64px 20px" }}>
                    <span class="empty-icon">!</span>
                    <span class="font-medium text-[var(--text-dim)]">
                      Something went wrong in this view.
                    </span>
                    <span class="mono muted" style={{ "font-size": "10.5px" }}>
                      {String(error?.message ?? error)}
                    </span>
                    <button type="button" class="btn btn-sm" onClick={() => reset()}>
                      Try again
                    </button>
                  </div>
                </div>
              );
            }}
          >
            {props.children}
          </ErrorBoundary>
        </main>
      </div>

      <CommandPalette />
      <HireDrawer />
      <TaskDrawer />
      <Toasts />
    </div>
  );
}
