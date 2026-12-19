"""Single-command launcher for CodeSight (FastAPI backend + Vite React frontend)."""
from __future__ import annotations

import os
import shutil
import signal
import subprocess
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"


def _backend_python() -> str:
    win_py = BACKEND_DIR / ".venv" / "Scripts" / "python.exe"
    posix_py = BACKEND_DIR / ".venv" / "bin" / "python"
    if win_py.exists():
        return str(win_py)
    if posix_py.exists():
        return str(posix_py)
    return sys.executable


def _stream(prefix: str, pipe) -> None:
    if pipe is None:
        return
    for line in iter(pipe.readline, ""):
        print(f"[{prefix}] {line}", end="", flush=True)


def _kill_tree(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/PID", str(proc.pid), "/T", "/F"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    else:
        proc.terminate()


def main() -> int:
    npm_exe = shutil.which("npm.cmd" if os.name == "nt" else "npm") or "npm"

    if not (FRONTEND_DIR / "node_modules").exists():
        print("[setup] Installing frontend dependencies...", flush=True)
        subprocess.run([npm_exe, "install"], cwd=FRONTEND_DIR, check=True)

    env = os.environ.copy()
    # Fast local boot by default; pass CODESIGHT_OFFLINE_EMBEDDINGS=0 to load HuggingFace MiniLM.
    env.setdefault("CODESIGHT_OFFLINE_EMBEDDINGS", "1")

    py_exe = _backend_python()
    backend_cmd = [
        py_exe,
        "-m",
        "uvicorn",
        "app.main:app",
        "--host",
        "0.0.0.0",
        "--port",
        "8000",
        "--reload",
    ]
    frontend_cmd = [npm_exe, "run", "dev", "--", "--host", "0.0.0.0"]

    print(
        "[codesight] Starting API (http://localhost:8000) and Dashboard (http://localhost:5173)...",
        flush=True,
    )
    api_proc = subprocess.Popen(
        backend_cmd,
        cwd=BACKEND_DIR,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
    )
    web_proc = subprocess.Popen(
        frontend_cmd,
        cwd=FRONTEND_DIR,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
    )

    threading.Thread(target=_stream, args=("api", api_proc.stdout), daemon=True).start()
    threading.Thread(target=_stream, args=("web", web_proc.stdout), daemon=True).start()

    def _shutdown(*_args):
        _kill_tree(web_proc)
        _kill_tree(api_proc)

    signal.signal(signal.SIGINT, _shutdown)
    signal.signal(signal.SIGTERM, _shutdown)

    try:
        while api_proc.poll() is None and web_proc.poll() is None:
            try:
                api_proc.wait(timeout=0.5)
            except subprocess.TimeoutExpired:
                continue
    except KeyboardInterrupt:
        _shutdown()
    finally:
        _shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
