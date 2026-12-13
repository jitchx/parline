from __future__ import annotations

import hashlib
import json
import os
import re
import time
from pathlib import Path
from typing import Optional

DEFAULT_REPLAY_DIR = Path(__file__).resolve().parent.parent / "data" / "replays"


class ReplayStore:
    """
    Lightweight JSON-backed store for saving and loading market session
    snapshots during after-hours and weekend replay mode.
    """

    def __init__(self, base_dir: Optional[Path | str] = None) -> None:
        self._dir = Path(base_dir) if base_dir is not None else DEFAULT_REPLAY_DIR
        self._dir.mkdir(parents=True, exist_ok=True)

    @staticmethod
    def build_session_key(
        benchmark: str,
        stocks: list[str],
        timeframe: str,
        baseline_mode: str,
    ) -> str:
        """Create a deterministic filename-safe key for a comparison view."""
        normalized_stocks = ",".join(s.strip().upper() for s in stocks if s.strip())
        raw_key = (
            f"{benchmark.strip().upper()}|"
            f"{normalized_stocks}|"
            f"{timeframe.strip().upper()}|"
            f"{baseline_mode.strip().lower()}"
        )
        digest = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()[:12]
        safe_bench = re.sub(r"[^A-Za-z0-9_-]", "_", benchmark.strip().upper())
        return f"{safe_bench}_{timeframe.strip().upper()}_{digest}"

    def _path_for_key(self, session_key: str) -> Path:
        safe_key = re.sub(r"[^A-Za-z0-9_-]", "_", session_key)
        return self._dir / f"{safe_key}.json"

    def save_snapshot(
        self,
        session_key: str,
        snapshot_dict: dict,
        market_status: str = "closed",
    ) -> Path:
        """Atomically persist a ParlineSnapshot dictionary to disk."""
        target = self._path_for_key(session_key)
        tmp_path = target.with_suffix(f".json.{os.getpid()}.tmp")

        payload = {
            "session_key": session_key,
            "saved_at": time.time(),
            "market_status": market_status,
            "snapshot": snapshot_dict,
        }

        with tmp_path.open("w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
            fh.flush()
            os.fsync(fh.fileno())

        os.replace(tmp_path, target)
        return target

    def load_snapshot(
        self,
        session_key: str,
        max_age_sec: Optional[float] = None,
    ) -> Optional[dict]:
        """
        Load a saved session envelope if it exists (and optionally is within
        `max_age_sec`). Returns None if missing or corrupt.
        """
        target = self._path_for_key(session_key)
        if not target.exists():
            return None

        try:
            with target.open("r", encoding="utf-8") as fh:
                data = json.load(fh)
        except (OSError, json.JSONDecodeError):
            return None

        if not isinstance(data, dict) or "snapshot" not in data:
            return None

        if max_age_sec is not None:
            saved_at = float(data.get("saved_at", 0.0))
            if (time.time() - saved_at) > max_age_sec:
                return None

        return data

    def list_sessions(self) -> list[dict]:
        """Return metadata for saved replay snapshots, newest first."""
        items: list[dict] = []
        for path in self._dir.glob("*.json"):
            try:
                with path.open("r", encoding="utf-8") as fh:
                    data = json.load(fh)
                if isinstance(data, dict) and "snapshot" in data:
                    items.append(
                        {
                            "session_key": data.get("session_key", path.stem),
                            "saved_at": data.get("saved_at", path.stat().st_mtime),
                            "market_status": data.get("market_status", "closed"),
                        }
                    )
            except (OSError, json.JSONDecodeError):
                continue

        items.sort(key=lambda x: x["saved_at"], reverse=True)
        return items