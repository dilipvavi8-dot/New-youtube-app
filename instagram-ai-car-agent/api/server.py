from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any, Dict, List
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from scripts.publish_post import (
    AGENT_OUTPUTS_DIR,
    OutboxEmptyError,
    PublishError,
    publish_next_from_outbox,
)

CONTENT_DIR = BASE_DIR / "content"
OUTBOX_DIR = CONTENT_DIR / "outbox"
PUBLISHED_DIR = CONTENT_DIR / "published"
LOGS_FILE = CONTENT_DIR / "logs" / "events.log"
DASHBOARD_DIR = BASE_DIR / "dashboard"


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _load_json(path: Path) -> Dict[str, Any]:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def _all_outbox_posts() -> List[Dict[str, Any]]:
    OUTBOX_DIR.mkdir(parents=True, exist_ok=True)
    posts: List[Dict[str, Any]] = []
    for path in sorted(OUTBOX_DIR.glob("*.json")):
        try:
            item = _load_json(path)
            item.setdefault("id", path.stem)
            item.setdefault("status", "pending")
            posts.append(item)
        except Exception:
            continue
    return posts


def _all_published_posts() -> List[Dict[str, Any]]:
    PUBLISHED_DIR.mkdir(parents=True, exist_ok=True)
    posts: List[Dict[str, Any]] = []
    for path in sorted(PUBLISHED_DIR.glob("*.json"), reverse=True):
        try:
            posts.append(_load_json(path))
        except Exception:
            continue
    return posts


def _tail_logs(limit: int = 25) -> List[str]:
    if not LOGS_FILE.exists():
        return ["[SYSTEM] No events yet."]
    with LOGS_FILE.open("r", encoding="utf-8") as f:
        lines = [line.rstrip("\n") for line in f]
    return lines[-limit:] if lines else ["[SYSTEM] No events yet."]




def _latest_agent_outputs() -> Dict[str, str]:
    AGENT_OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
    image_ext={".png",".jpg",".jpeg",".webp"}
    video_ext={".mp4",".mov",".mkv",".webm"}
    images=[]
    videos=[]
    for f in AGENT_OUTPUTS_DIR.iterdir():
        if not f.is_file():
            continue
        ext=f.suffix.lower()
        if ext in image_ext:
            images.append(f)
        if ext in video_ext:
            videos.append(f)

    def pick(files):
        if not files:
            return ""
        return str(sorted(files,key=lambda x:x.stat().st_mtime, reverse=True)[0])

    return {"latest_image": pick(images), "latest_video": pick(videos)}

def _safe_agent_output_path(file_name: str) -> Path:
    candidate = (AGENT_OUTPUTS_DIR / file_name).resolve()
    root = AGENT_OUTPUTS_DIR.resolve()
    if root not in candidate.parents:
        raise ValueError("Invalid file_name path.")
    return candidate


class Handler(BaseHTTPRequestHandler):
    def _send_file(self, file_path: Path, content_type: str) -> None:
        if not file_path.exists():
            self.send_error(404, "File not found")
            return
        data = file_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _send_json(self, payload: Dict[str, Any], status: int = 200) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path

        if path in {"/", "/dashboard", "/dashboard/"}:
            return self._send_file(DASHBOARD_DIR / "index.html", "text/html; charset=utf-8")
        if path == "/dashboard/script.js":
            return self._send_file(DASHBOARD_DIR / "script.js", "application/javascript; charset=utf-8")
        if path == "/dashboard/style.css":
            return self._send_file(DASHBOARD_DIR / "style.css", "text/css; charset=utf-8")
        if path == "/dashboard/sample_post.png":
            return self._send_file(DASHBOARD_DIR / "sample_post.png", "image/png")

        if path == "/api/health":
            return self._send_json({"status": "ok", "timestamp": _utc_now()})

        if path == "/api/media/view":
            from urllib.parse import parse_qs
            query_params = parse_qs(urlparse(self.path).query)
            file_name = query_params.get("file_name", [""])[0]
            if not file_name:
                return self._send_json({"error": "file_name query parameter is required"}, status=400)
            try:
                target = _safe_agent_output_path(file_name)
                if not target.exists():
                    return self._send_json({"error": "File not found"}, status=404)
                
                # Determine Content-Type
                ext = target.suffix.lower()
                mime = "application/octet-stream"
                if ext in {".png"}:
                    mime = "image/png"
                elif ext in {".jpg", ".jpeg"}:
                    mime = "image/jpeg"
                elif ext in {".webp"}:
                    mime = "image/webp"
                elif ext in {".gif"}:
                    mime = "image/gif"
                elif ext in {".mp4"}:
                    mime = "video/mp4"
                elif ext in {".mov"}:
                    mime = "video/quicktime"
                elif ext in {".webm"}:
                    mime = "video/webm"
                
                return self._send_file(target, mime)
            except Exception as e:
                return self._send_json({"error": str(e)}, status=400)

        if path == "/api/dashboard/stats":
            outbox = _all_outbox_posts()
            published = _all_published_posts()
            pending = sum(1 for p in outbox if p.get("status") == "pending")
            failed = sum(1 for p in outbox if p.get("status") == "failed")
            return self._send_json(
                {
                    "pending_posts": pending,
                    "failed_posts": failed,
                    "published_posts": len(published),
                    "system_active": True,
                    "last_updated": _utc_now(),
                }
            )

        if path == "/api/dashboard/logs":
            return self._send_json({"logs": _tail_logs()})

        if path == "/api/posts/recent":
            return self._send_json({"posts": _all_published_posts()[:5]})

        if path == "/api/posts/outbox":
            return self._send_json({"posts": _all_outbox_posts()})

        if path == "/api/agents/status":
            latest = _latest_agent_outputs()
            outbox = _all_outbox_posts()
            selected = ""
            for item in outbox:
                if item.get("status", "pending") == "pending":
                    selected = str(item.get("media_path", ""))
                    break
            return self._send_json({
                "latest_image": latest["latest_image"],
                "latest_video": latest["latest_video"],
                "selected_pending_media": selected,
            })

        return self._send_json({"error": "Not found"}, status=404)

    def do_POST(self):
        path = urlparse(self.path).path
        content_length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(content_length) if content_length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            return self._send_json({"error": "Invalid JSON"}, status=400)

        if path == "/api/publish":
            try:
                result = publish_next_from_outbox(post_id=body.get("post_id"))
                return self._send_json({"ok": True, "result": result}, status=200)
            except OutboxEmptyError as exc:
                return self._send_json({"ok": False, "error": str(exc)}, status=404)
            except PublishError as exc:
                return self._send_json({"ok": False, "error": str(exc)}, status=400)

        if path == "/api/agents/ingest":
            file_name = str(body.get("file_name", "")).strip()
            media_type = str(body.get("media_type", "")).strip().lower()
            if not file_name or media_type not in {"image", "video"}:
                return self._send_json(
                    {"ok": False, "error": "file_name and media_type(image|video) are required."},
                    status=400,
                )
            try:
                target = _safe_agent_output_path(file_name)
            except ValueError as exc:
                return self._send_json({"ok": False, "error": str(exc)}, status=400)
            if not target.exists():
                return self._send_json(
                    {"ok": False, "error": f"Agent output file not found: {target}"},
                    status=404,
                )
            return self._send_json(
                {
                    "ok": True,
                    "media_type": media_type,
                    "path": str(target),
                    "message": "Agent output registered and ready for publish binding.",
                },
                status=200,
            )

        return self._send_json({"error": "Not found"}, status=404)


def run(host: str = "127.0.0.1", port: int = 8000) -> None:
    server = HTTPServer((host, port), Handler)
    print(f"API running at http://{host}:{port}")
    server.serve_forever()


if __name__ == "__main__":
    run()
