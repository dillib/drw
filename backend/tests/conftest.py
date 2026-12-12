import os
import tempfile
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="drw-tests-"))
os.environ["DRW_DB_URL"] = f"sqlite:///{_TMP / 'test.db'}"
os.environ["DRW_SEED_DEMO"] = "0"
os.environ["DRW_DATA_DIR"] = str(_TMP)
