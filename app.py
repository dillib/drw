"""
DRW Platform – Internal Prototype Dashboard
"""

import streamlit as st
from models.schemas import DRW, Permission, Task
from services.identity import create_drw, list_drws, get_drw
from services.permissions import (
    list_pending_requests,
    approve_request,
    reject_request,
    get_activity_logs,
    has_permission,
)
from agents.core_agent import run_agent
from datetime import datetime

st.set_page_config(
    page_title="DRW Platform – Drop-in Remote Workers",
    page_icon="🤖",
    layout="wide",
)

# ---------- Sidebar ----------
st.sidebar.title("DRW Platform")
st.sidebar.caption("Internal Prototype v0.1")

page = st.sidebar.radio(
    "Navigation",
    ["Dashboard", "Hire DRW", "Assign Task", "Access Requests", "Activity Log"],
)

# ---------- Dashboard ----------
if page == "Dashboard":
    st.title("DRW Dashboard")
    st.markdown("Overview of your Drop-in Remote Workers")

    drws = list_drws()
    if not drws:
        st.info("No DRWs hired yet. Go to **Hire DRW** to create the first one.")
    else:
        cols = st.columns(4)
        cols[0].metric("Total DRWs", len(drws))
        cols[1].metric("Active", sum(1 for d in drws if d.status.value == "active"))
        cols[2].metric("Tasks Completed", sum(d.total_tasks_completed for d in drws))
        pending = list_pending_requests()
        cols[3].metric("Pending Access Requests", len(pending))

        st.subheader("Active DRWs")
        for drw in drws:
            with st.expander(f"{drw.employee_id} — {drw.name} ({drw.role})"):
                c1, c2 = st.columns(2)
                with c1:
                    st.write(f"**Department:** {drw.department}")
                    st.write(f"**Manager:** {drw.manager or '—'}")
                    st.write(f"**Status:** {drw.status.value}")
                    st.write(f"**Computer:** {drw.computer_id} ({drw.computer_status})")
                with c2:
                    st.write("**Permissions:**")
                    if drw.base_permissions:
                        for p in drw.base_permissions:
                            st.write(f"- {p.value}")
                    else:
                        st.write("None")
                    st.write(f"**Tasks completed:** {drw.total_tasks_completed}")

# ---------- Hire DRW ----------
elif page == "Hire DRW":
    st.title("Hire a new DRW")
    st.markdown("Create a new Drop-in Remote Worker with its own Employee ID and computer.")

    with st.form("hire_form"):
        name = st.text_input("DRW Display Name", placeholder="e.g. Alex Research")
        role = st.text_input("Role / Title", placeholder="e.g. Claims Research Analyst")
        department = st.text_input("Department", value="Operations")
        manager = st.text_input("Manager", placeholder="Your name or team lead")

        st.markdown("**Base Permissions** (select what this DRW should have from day one)")
        perm_options = {p.value: p for p in Permission}
        selected = st.multiselect(
            "Permissions",
            options=list(perm_options.keys()),
            default=["browser", "document_read", "email_read"],
        )

        submitted = st.form_submit_button("Hire DRW", type="primary")

        if submitted:
            if not name or not role:
                st.error("Name and Role are required.")
            else:
                perms = [perm_options[s] for s in selected]
                drw = create_drw(
                    name=name,
                    role=role,
                    department=department,
                    manager=manager,
                    base_permissions=perms,
                )
                st.success(f"Successfully hired **{drw.name}**")
                st.write(f"**Employee ID:** `{drw.employee_id}`")
                st.write(f"**Computer ID:** `{drw.computer_id}`")
                st.write(f"**Status:** {drw.computer_status}")
                st.balloons()

# ---------- Assign Task ----------
elif page == "Assign Task":
    st.title("Assign Task to DRW")

    drws = list_drws()
    if not drws:
        st.warning("Hire at least one DRW first.")
    else:
        drw_options = {f"{d.employee_id} — {d.name} ({d.role})": d for d in drws}
        selected_label = st.selectbox("Select DRW", list(drw_options.keys()))
        drw = drw_options[selected_label]

        st.markdown(f"**Selected:** {drw.employee_id} | Computer: `{drw.computer_id}`")

        title = st.text_input("Task Title", placeholder="e.g. Research recent regulatory changes")
        description = st.text_area(
            "Task Description",
            placeholder="Provide clear instructions. Mention if email, documents, or systems are involved.",
            height=120,
        )

        use_real = st.checkbox("Use real Grok API (requires XAI_API_KEY)", value=False)

        if st.button("Run Task", type="primary"):
            if not title or not description:
                st.error("Title and description are required.")
            else:
                task = Task(
                    drw_id=drw.id,
                    title=title,
                    description=description,
                )

                with st.spinner(f"{drw.name} is working..."):
                    result_task = run_agent(drw, task, use_real_grok=use_real)

                st.subheader("Execution Result")
                st.write(f"**Status:** `{result_task.status}`")
                if result_task.result:
                    st.info(result_task.result)

                st.subheader("Agent Steps")
                for step in result_task.steps:
                    with st.expander(f"Step {step['step']} — {step.get('action', '')}"):
                        st.write(f"**Thought:** {step.get('thought', '')}")
                        st.write(f"**Observation:** {step.get('observation', '')}")
                        st.caption(step.get("timestamp", ""))

# ---------- Access Requests ----------
elif page == "Access Requests":
    st.title("Access Requests")
    st.markdown("DRWs raise formal requests when they need additional permissions — just like human employees.")

    pending = list_pending_requests()
    if not pending:
        st.success("No pending access requests.")
    else:
        for req in pending:
            with st.container(border=True):
                st.markdown(f"**{req.employee_id}** requests `{req.requested_permission.value}`")
                st.write(f"**Reason:** {req.reason}")
                if req.context:
                    st.caption(f"Context: {req.context}")
                st.caption(f"Requested at: {req.created_at}")

                c1, c2, _ = st.columns([1, 1, 4])
                if c1.button("Approve", key=f"approve_{req.id}", type="primary"):
                    approve_request(req.id)
                    st.rerun()
                if c2.button("Reject", key=f"reject_{req.id}"):
                    reject_request(req.id)
                    st.rerun()

# ---------- Activity Log ----------
elif page == "Activity Log":
    st.title("Activity Log")
    st.markdown("Audit trail of DRW actions.")

    logs = get_activity_logs(limit=100)
    if not logs:
        st.info("No activity yet.")
    else:
        for log in logs:
            st.write(
                f"`{log.timestamp}` | **{log.employee_id}** | {log.action} — {log.details}"
            )
