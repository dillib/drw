import { Route, Router } from "@solidjs/router";
import type { Component } from "solid-js";

import { Shell } from "./components/Shell";
import { ActivityPage } from "./pages/Activity";
import { OverviewPage } from "./pages/Overview";
import { RequestsPage } from "./pages/Requests";
import { TaskRunPage } from "./pages/TaskRun";
import { TasksPage } from "./pages/Tasks";
import { WorkerProfilePage } from "./pages/WorkerProfile";
import { WorkforcePage } from "./pages/Workforce";

const NotFound: Component = () => (
  <div class="panel">
    <div class="empty" style={{ padding: "80px 20px" }}>
      <span class="empty-icon">404</span>
      <span>That page doesn't exist.</span>
      <a href="/" class="btn btn-sm">
        Back to command center
      </a>
    </div>
  </div>
);

export default function App() {
  return (
    <Router root={Shell}>
      <Route path="/" component={OverviewPage} />
      <Route path="/workforce" component={WorkforcePage} />
      <Route path="/workforce/:id" component={WorkerProfilePage} />
      <Route path="/tasks" component={TasksPage} />
      <Route path="/tasks/:id" component={TaskRunPage} />
      <Route path="/requests" component={RequestsPage} />
      <Route path="/activity" component={ActivityPage} />
      <Route path="*" component={NotFound} />
    </Router>
  );
}
