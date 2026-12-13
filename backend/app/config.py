import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.getenv("DRW_DATA_DIR", BASE_DIR / "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / "drw.db"
DB_URL = os.getenv("DRW_DB_URL", f"sqlite:///{DB_PATH}")
FRONTEND_DIST = Path(
    os.getenv("DRW_FRONTEND_DIST", BASE_DIR.parent / "frontend" / "dist")
)
LANDING_PATH = Path(
    os.getenv("DRW_LANDING", BASE_DIR.parent / "landing" / "index.html")
)
SEED_DEMO = os.getenv("DRW_SEED_DEMO", "1") == "1"
