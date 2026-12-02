# DRW Prototype – Drop-in Remote Workers Platform (v0.1)

Internal prototype for hiring and managing AI "Drop-in Remote Workers".

## Core Concepts Implemented

- Each DRW has a unique **Employee ID**
- Each DRW has a simulated **dedicated computer**
- Role-based **base permissions**
- Ability for DRW to **raise Access Requests**
- Task assignment and simple agent execution loop (Grok-ready)
- Internal dashboard for managers

## Quick Start

```bash
cd drw-prototype
python -m venv .venv
source .venv/bin/activate   # or .venv\Scripts\activate on Windows
pip install -r requirements.txt
streamlit run app.py
```

## Project Structure

```
drw-prototype/
├── app.py                 # Main Streamlit dashboard
├── agents/
│   └── core_agent.py      # Agent loop (Grok-ready)
├── models/
│   └── schemas.py         # Data models
├── services/
│   ├── identity.py        # Employee ID + computer provisioning
│   ├── permissions.py     # Permission checks & access requests
│   └── task_runner.py     # Task execution
├── data/                  # Simple JSON storage (prototype only)
└── requirements.txt
```

## Next Steps After Prototype

1. Plug in real Grok API key
2. Replace simulated computer with Browserbase / WorkSpaces
3. Add real email / Slack identity provisioning
4. Add meeting bot integration
5. Move to FastAPI + proper database
