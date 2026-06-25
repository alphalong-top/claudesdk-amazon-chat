#!/usr/bin/env python3
"""
_sf_session — Sorftime CLI session & checkpoint management

Provides atomic checkpoint save/load, session metadata tracking,
audit logging, and resume logic for long-running batch operations.

Zero external dependencies. Python 3.9+ stdlib only.
"""

import json
import os
import random
import string
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional


def create_session_id() -> str:
    """Generate a unique session ID: YYYYMMDD_HHMMSS_XXXXXX"""
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    suffix = "".join(random.choices(string.ascii_lowercase + string.digits, k=6))
    return f"{ts}_{suffix}"


def init_session(
    output_dir: Path,
    endpoint: str,
    domain: str,
    params: dict,
    total_items: int,
    profile: Optional[str] = None,
    param_field: Optional[str] = None,
    extra_params: Optional[dict] = None,
) -> str:
    """Initialize a new session directory and checkpoint.

    Creates: output_dir/session_<id>/
      - checkpoint.json (initial state)
      - request_params.json (normalized params copy)
      - audit.jsonl (append-only event log)

    Returns the session_id.
    """
    session_id = create_session_id()
    session_dir = output_dir / f"session_{session_id}"
    session_dir.mkdir(parents=True, exist_ok=True)
    (session_dir / "results").mkdir(exist_ok=True)

    now = datetime.now(timezone.utc).isoformat()

    # Write request params
    req_params = {
        "session_id": session_id,
        "endpoint": endpoint,
        "domain": domain,
        "profile": profile,
        "params": params,
        "param_field": param_field,
        "extra_params": extra_params or {},
        "total_items": total_items,
        "created_at": now,
    }
    _atomic_write(session_dir / "request_params.json", req_params)

    # Write initial checkpoint
    checkpoint = {
        "session_id": session_id,
        "session_dir": str(session_dir.absolute()),
        "endpoint": endpoint,
        "domain": domain,
        "profile": profile,
        "param_field": param_field,
        "extra_params": extra_params or {},
        "started_at": now,
        "last_updated": now,
        "total_items": total_items,
        "current_seq": 0,
        "completed": [],
        "failed": [],
        "pending": [],
        "status": "running",
    }
    _atomic_write(session_dir / "checkpoint.json", checkpoint)

    # Initialize audit log
    _append_audit(session_dir, "session_start", {
        "session_id": session_id,
        "endpoint": endpoint,
        "domain": domain,
        "total_items": total_items,
    })

    return session_id


def load_checkpoint(checkpoint_path: str) -> dict:
    """Load a checkpoint from file. Exits with error if not found or invalid."""
    cp_path = Path(checkpoint_path)
    if not cp_path.exists():
        print(f"[_sf_session] Checkpoint not found: {checkpoint_path}", file=__import__("sys").stderr)
        __import__("sys").exit(1)

    try:
        with open(cp_path) as f:
            cp = json.load(f)
    except (json.JSONDecodeError, OSError) as e:
        print(f"[_sf_session] Checkpoint corrupted: {cp_path}", file=__import__("sys").stderr)
        print(f"[_sf_session] Error: {e}", file=__import__("sys").stderr)
        print(f"[_sf_session] The checkpoint file may have been damaged. Start a new session or restore from backup.", file=__import__("sys").stderr)
        __import__("sys").exit(1)

    required = ["session_id", "endpoint", "domain", "total_items", "pending"]
    missing = [k for k in required if k not in cp]
    if missing:
        print(f"[_sf_session] Invalid checkpoint: missing {missing}", file=__import__("sys").stderr)
        __import__("sys").exit(1)

    return cp


def save_checkpoint(session_dir: Path, checkpoint: dict):
    """Atomically save checkpoint to session_dir/checkpoint.json."""
    checkpoint["last_updated"] = datetime.now(timezone.utc).isoformat()
    _atomic_write(session_dir / "checkpoint.json", checkpoint)


def mark_item(session_dir: Path, checkpoint: dict, item_id: str, status: str,
              seq: int, error: Optional[str] = None, elapsed: Optional[float] = None,
              result_file: Optional[str] = None):
    """Update checkpoint for a single item.

    Moves item_id from pending to completed/failed, updates counters,
    and appends audit event.
    """
    entry = {
        "id": item_id,
        "seq": seq,
        "status": status,
        "ts": datetime.now(timezone.utc).isoformat(),
    }
    if error:
        entry["error"] = error
    if elapsed is not None:
        entry["elapsed_s"] = round(elapsed, 2)
    if result_file:
        entry["file"] = result_file

    if status == "success":
        checkpoint["completed"].append(entry)
    else:
        checkpoint["failed"].append(entry)

    # Remove from pending
    if item_id in checkpoint["pending"]:
        checkpoint["pending"].remove(item_id)

    checkpoint["current_seq"] = seq

    # Save checkpoint
    save_checkpoint(session_dir, checkpoint)

    # Audit
    event = f"item_{status}"
    _append_audit(session_dir, event, entry)


def finalize_session(session_dir: Path, checkpoint: dict, summary: dict):
    """Mark session as completed and write final artifacts.

    Writes session.json (final metadata) and sf_batch_summary.json
    (backward-compatible with old sf-batch output format).
    """
    now = datetime.now(timezone.utc).isoformat()

    # Update checkpoint status
    checkpoint["status"] = "completed"
    checkpoint["completed_at"] = now
    save_checkpoint(session_dir, checkpoint)

    # Write session.json
    session_meta = {
        "session_id": checkpoint["session_id"],
        "endpoint": checkpoint["endpoint"],
        "domain": checkpoint["domain"],
        "profile": checkpoint.get("profile"),
        "request_params": {
            "param_field": checkpoint.get("param_field"),
            "extra_params": checkpoint.get("extra_params", {}),
        },
        "timing": {
            "started_at": checkpoint["started_at"],
            "completed_at": now,
        },
        "results": {
            "total": checkpoint["total_items"],
            "success": len(checkpoint["completed"]),
            "failed": len(checkpoint["failed"]),
        },
        "outputs": {
            "checkpoint": "checkpoint.json",
            "results_dir": "results/",
            "audit_log": "audit.jsonl",
        },
    }
    _atomic_write(session_dir / "session.json", session_meta)

    # Write backward-compatible summary
    batch_summary = {
        "endpoint": checkpoint["endpoint"],
        "domain": checkpoint["domain"],
        "total": checkpoint["total_items"],
        "success": len(checkpoint["completed"]),
        "failed": len(checkpoint["failed"]),
        "failed_ids": [f["id"] for f in checkpoint["failed"]],
        "output_dir": str(session_dir.absolute()),
        "session_id": checkpoint["session_id"],
    }
    _atomic_write(session_dir / "sf_batch_summary.json", batch_summary)

    # Write failed_ids.txt
    failed_ids = [f["id"] for f in checkpoint["failed"]]
    if failed_ids:
        (session_dir / "failed_ids.txt").write_text("\n".join(failed_ids))

    # Final audit
    _append_audit(session_dir, "session_end", summary)

    return session_dir


def find_resumable_sessions(output_dir: str, endpoint: Optional[str] = None) -> list[dict]:
    """Scan output_dir for sessions that can be resumed (status=running, has pending items)."""
    base = Path(output_dir)
    if not base.exists():
        return []

    sessions = []
    for entry in sorted(base.iterdir(), reverse=True):
        if not entry.is_dir() or not entry.name.startswith("session_"):
            continue
        cp_file = entry / "checkpoint.json"
        if not cp_file.exists():
            continue
        try:
            cp = json.loads(cp_file.read_text())
        except (json.JSONDecodeError, OSError):
            continue

        if cp.get("status") != "running":
            continue
        if endpoint and cp.get("endpoint") != endpoint:
            continue
        if not cp.get("pending"):
            continue

        sessions.append({
            "session_id": cp["session_id"],
            "endpoint": cp["endpoint"],
            "domain": cp["domain"],
            "completed": len(cp.get("completed", [])),
            "failed": len(cp.get("failed", [])),
            "pending": len(cp.get("pending", [])),
            "total": cp["total_items"],
            "checkpoint_path": str(cp_file),
            "started_at": cp.get("started_at"),
        })

    return sessions


# ── Internal helpers ───────────────────────────────────────────────

def _atomic_write(filepath: Path, data):
    """Write JSON atomically: write to unique temp file, then rename.

    Uses PID + timestamp in temp filename to prevent race conditions
    when multiple processes/threads write to the same checkpoint.
    """
    import os as _os
    import time as _time
    unique_id = f"{_os.getpid()}_{int(_time.monotonic() * 1000000)}"
    tmp = filepath.with_suffix(f"{filepath.suffix}.tmp.{unique_id}")
    with open(tmp, "w") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    try:
        _os.replace(tmp, filepath)
    except OSError:
        # If rename fails (e.g., tmp was removed by another process),
        # the data is already written; another writer won
        if tmp.exists():
            tmp.unlink()


def _append_audit(session_dir: Path, event_type: str, data: dict):
    """Append a JSON line to audit.jsonl."""
    entry = {
        "ts": datetime.now(timezone.utc).isoformat(),
        "event": event_type,
        "data": data,
    }
    audit_file = session_dir / "audit.jsonl"
    with open(audit_file, "a") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")
