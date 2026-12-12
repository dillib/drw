"""Permission catalogue: the capabilities a DRW can hold, with risk grades."""

PERMISSIONS: list[dict] = [
    {
        "key": "browser",
        "label": "Browser",
        "group": "Research",
        "risk": "low",
        "description": "Browse public websites and read pages on its dedicated computer.",
    },
    {
        "key": "document_read",
        "label": "Read documents",
        "group": "Documents",
        "risk": "low",
        "description": "Open and search shared drives, contracts and policy documents.",
    },
    {
        "key": "document_write",
        "label": "Write documents",
        "group": "Documents",
        "risk": "medium",
        "description": "Create and edit files, spreadsheets and decks in shared drives.",
    },
    {
        "key": "email_read",
        "label": "Read email",
        "group": "Communication",
        "risk": "medium",
        "description": "Read the shared inbox and thread history.",
    },
    {
        "key": "email_send",
        "label": "Send email",
        "group": "Communication",
        "risk": "medium",
        "description": "Draft and send email on behalf of the team.",
    },
    {
        "key": "slack_read",
        "label": "Read Slack",
        "group": "Communication",
        "risk": "low",
        "description": "Read channels and threads the worker is invited to.",
    },
    {
        "key": "slack_write",
        "label": "Post to Slack",
        "group": "Communication",
        "risk": "medium",
        "description": "Post messages and updates in shared channels.",
    },
    {
        "key": "code_exec",
        "label": "Run code",
        "group": "Engineering",
        "risk": "medium",
        "description": "Execute scripts and queries in the worker's sandboxed environment.",
    },
    {
        "key": "internal_systems",
        "label": "Internal systems",
        "group": "Systems",
        "risk": "high",
        "description": "Read and write records in claims, billing and CRM backends.",
    },
    {
        "key": "high_risk",
        "label": "High-risk actions",
        "group": "Systems",
        "risk": "high",
        "description": "Payments, deletions and irreversible operations. Always human-reviewed.",
    },
]

PERMISSION_MAP = {p["key"]: p for p in PERMISSIONS}

RISK_ORDER = {"low": 0, "medium": 1, "high": 2}

PRESETS: list[dict] = [
    {
        "key": "researcher",
        "label": "Researcher",
        "description": "Reads the web and documents, drafts findings.",
        "permissions": ["browser", "document_read", "email_read"],
    },
    {
        "key": "operator",
        "label": "Operator",
        "description": "Handles inbox, documents and internal records.",
        "permissions": ["browser", "document_read", "email_read", "email_send", "document_write"],
    },
    {
        "key": "engineer",
        "label": "Engineer",
        "description": "Runs code against internal data safely.",
        "permissions": ["browser", "document_read", "code_exec", "internal_systems"],
    },
]

DEPARTMENTS = [
    "Claims",
    "Underwriting",
    "Support",
    "Platform",
    "Legal",
    "Finance",
    "Operations",
    "People",
]


def normalize_permissions(keys: list[str]) -> list[str]:
    seen: list[str] = []
    for key in keys:
        if key in PERMISSION_MAP and key not in seen:
            seen.append(key)
    return seen


def permission_risk(keys: list[str]) -> str:
    risk = "low"
    for key in keys:
        level = PERMISSION_MAP.get(key, {}).get("risk", "low")
        if RISK_ORDER[level] > RISK_ORDER[risk]:
            risk = level
    return risk
