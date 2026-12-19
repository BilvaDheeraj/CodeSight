"""Pytest environment setup — forces offline deterministic embeddings and clean test DB."""
from __future__ import annotations

import os
import sys
from pathlib import Path

os.environ.setdefault("CODESIGHT_OFFLINE_EMBEDDINGS", "1")
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_codesight.db")
os.environ.setdefault("DEMO_SEED_ON_STARTUP", "false")

BACKEND_ROOT = Path(__file__).resolve().parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))
