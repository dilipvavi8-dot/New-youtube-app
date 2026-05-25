"""Queue-driven Instagram publisher supporting image + video posts.

Publishes ONLY agent-generated media from content/agent_outputs.

Usage:
  python scripts/publish_post.py                  # publish next pending outbox item
  python scripts/publish_post.py --post-id demo1  # publish specific outbox item
"""
from __future__ import annotations

import argparse
import json
import os
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional

from dotenv import load_dotenv
from instagrapi import Client
from instagrapi.exceptions import BadPassword, ChallengeRequired, PleaseWaitFewMinutes

REPO_ROOT = Path(__file__).resolve().parent.parent
CONTENT_DIR = REPO_ROOT / "content"
OUTBOX_DIR = CONTENT_DIR / "outbox"
PUBLISHED_DIR = CONTENT_DIR / "published"
LOG_DIR = CONTENT_DIR / "logs"
LOG_FILE = LOG_DIR / "events.log"
AGENT_OUTPUTS_DIR = CONTENT_DIR / "agent_outputs"

load_dotenv(REPO_ROOT / ".env")


class PublishError(RuntimeError):
    pass


class OutboxEmptyError(PublishError):
    pass


@dataclass
class PublishResult:
    post_id: str
    media_type: str
    media_pk: str
    media_code: str
    permalink: str
    published_at: str


def _auth_help(error_text: str) -> str:
    lower = error_text.lower()
    if "bad password" in lower or "checkpoint" in lower or "challenge" in lower:
        return (
            "Instagram auth blocked. Open Instagram app/web, verify login challenge, "
            "confirm 'it was me', then retry from the same trusted IP."
        )
    if "please wait" in lower or "few minutes" in lower:
        return "Instagram rate-limited this login. Wait 15-30 minutes and retry."
    if "nameresolutionerror" in lower or "failed to resolve" in lower:
        return "Network/DNS issue reaching Instagram. Verify internet and DNS, then retry."
    return "Verify Instagram credentials and security prompts, then retry."


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _log(message: str) -> None:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    with LOG_FILE.open("a", encoding="utf-8") as f:
        f.write(f"[{_utc_now()}] {message}\n")


def _load_json(path: Path) -> Dict[str, Any]:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def _save_json(path: Path, data: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


def _resolve_media_path(raw_path: str) -> Path:
    path = Path(raw_path)
    if not path.is_absolute():
        path = REPO_ROOT / raw_path
    return path


def _pick_outbox_item(post_id: Optional[str]) -> tuple[Path, Dict[str, Any]]:
    OUTBOX_DIR.mkdir(parents=True, exist_ok=True)

    if post_id:
        file_path = OUTBOX_DIR / f"{post_id}.json"
        if not file_path.exists():
            raise PublishError(f"Outbox post_id '{post_id}' not found.")
        data = _load_json(file_path)
        data.setdefault("id", post_id)
        return file_path, data

    files = sorted(OUTBOX_DIR.glob("*.json"))
    for file_path in files:
        data = _load_json(file_path)
        if data.get("status", "pending") == "pending":
            data.setdefault("id", file_path.stem)
            return file_path, data

    raise OutboxEmptyError("No pending posts in outbox.")


def _latest_agent_media(media_type: str) -> Optional[Path]:
    AGENT_OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
    candidates = []
    img_ext = {".png", ".jpg", ".jpeg", ".webp"}
    vid_ext = {".mp4", ".mov", ".mkv", ".webm"}

    for p in AGENT_OUTPUTS_DIR.iterdir():
        if not p.is_file():
            continue
        if media_type == "image" and p.suffix.lower() in img_ext:
            candidates.append(p)
        if media_type == "video" and p.suffix.lower() in vid_ext:
            candidates.append(p)

    if not candidates:
        return None
    return sorted(candidates, key=lambda x: x.stat().st_mtime, reverse=True)[0]


def _bind_agent_media(post: Dict[str, Any], outbox_path: Path) -> None:
    media_type = str(post.get("media_type", "")).lower().strip()
    if media_type not in {"image", "video"}:
        raise PublishError("media_type must be either 'image' or 'video'.")

    source = str(post.get("source", "agent")).lower().strip()
    if source != "agent":
        raise PublishError("Publishing is restricted to AI agent outputs only. Set source='agent'.")

    media_path_raw = str(post.get("media_path", "")).strip()
    media_path = _resolve_media_path(media_path_raw) if media_path_raw else None

    if media_path is None or not media_path.exists() or AGENT_OUTPUTS_DIR not in media_path.parents:
        latest = _latest_agent_media(media_type)
        if latest is None:
            raise PublishError(
                f"No agent-generated {media_type} found in {AGENT_OUTPUTS_DIR}. "
                "Run AI generation agents first."
            )
        post["media_path"] = str(latest)
        post["agent_output_bound_at"] = _utc_now()
        _save_json(outbox_path, post)
        _log(f"[AGENT] Bound post_id={post.get('id')} to generated media {latest}")


def _validate_post(data: Dict[str, Any]) -> None:
    required = ["id", "media_type", "caption"]
    missing = [key for key in required if not data.get(key)]
    if missing:
        raise PublishError(f"Missing required fields in outbox post: {', '.join(missing)}")

    media_type = str(data["media_type"]).lower().strip()
    if media_type not in {"image", "video"}:
        raise PublishError("media_type must be either 'image' or 'video'.")

    media_path = _resolve_media_path(str(data.get("media_path", "")))
    if not media_path.exists():
        raise PublishError(f"Media file does not exist: {media_path}")

    if AGENT_OUTPUTS_DIR not in media_path.parents:
        raise PublishError(
            f"Media path must be inside agent outputs directory: {AGENT_OUTPUTS_DIR}. "
            f"Found: {media_path}"
        )


def _instagram_login(max_attempts: int = 3, base_backoff_sec: int = 2) -> Client:
    username = os.getenv("INSTAGRAM_USERNAME", "").strip()
    password = os.getenv("INSTAGRAM_PASSWORD", "").strip()

    if not username or not password:
        raise PublishError("INSTAGRAM_USERNAME and INSTAGRAM_PASSWORD must be set in .env")

    client = Client()
    _log(f"[AUTH] Starting login for {username}")
    last_error: Optional[Exception] = None

    for attempt in range(1, max_attempts + 1):
        try:
            logged_in = client.login(username, password)
            if not logged_in:
                raise PublishError("Instagram login failed without exception.")
            _log(f"[AUTH] Login success on attempt={attempt}")
            return client
        except (BadPassword, ChallengeRequired) as exc:
            _log(f"[AUTH] Login blocked on attempt={attempt}: {exc}")
            help_text = _auth_help(str(exc))
            raise PublishError(f"Instagram login failed: bad password/checkpoint. {help_text}") from exc
        except PleaseWaitFewMinutes as exc:
            last_error = exc
            _log(f"[AUTH] Rate limited on attempt={attempt}: {exc}")
        except Exception as exc:
            last_error = exc
            _log(f"[AUTH] Login exception on attempt={attempt}: {exc}")

        if attempt < max_attempts:
            delay = base_backoff_sec * (2 ** (attempt - 1))
            _log(f"[AUTH] Backoff sleeping {delay}s before retry")
            time.sleep(delay)

    if last_error is None:
        raise PublishError("Instagram login failed without exception.")
    raise PublishError(f"Instagram login failed after retries: {last_error}. {_auth_help(str(last_error))}") from last_error


def _publish_media(client: Client, post: Dict[str, Any]):
    media_type = str(post["media_type"]).lower().strip()
    media_path = _resolve_media_path(str(post["media_path"]))
    caption = str(post["caption"])

    _log(f"[PUBLISH] Upload start post_id={post['id']} media_type={media_type} path={media_path}")

    if media_type == "image":
        return client.photo_upload(str(media_path), caption)

    return client.video_upload(str(media_path), caption)


def publish_next_from_outbox(post_id: Optional[str] = None) -> Dict[str, Any]:
    outbox_path, post = _pick_outbox_item(post_id)
    _bind_agent_media(post, outbox_path)
    _validate_post(post)

    post["status"] = "uploading"
    post["last_attempt_at"] = _utc_now()
    _save_json(outbox_path, post)

    try:
        client = _instagram_login()
    except Exception as exc:
        post["status"] = "failed"
        post["error"] = str(exc)
        post["failed_at"] = _utc_now()
        _save_json(outbox_path, post)
        _log(f"[PUBLISH] Failed post_id={post['id']} during login error={exc}")
        raise

    try:
        media = _publish_media(client, post)
    except Exception as exc:
        post["status"] = "failed"
        post["error"] = str(exc)
        post["failed_at"] = _utc_now()
        _save_json(outbox_path, post)
        _log(f"[PUBLISH] Failed post_id={post['id']} error={exc}")
        raise PublishError(f"Publish failed for post_id={post['id']}: {exc}") from exc

    result = PublishResult(
        post_id=str(post["id"]),
        media_type=str(post["media_type"]),
        media_pk=str(media.pk),
        media_code=str(media.code),
        permalink=f"https://www.instagram.com/p/{media.code}/",
        published_at=_utc_now(),
    )

    post["status"] = "published"
    post["published_at"] = result.published_at
    post["instagram_media_pk"] = result.media_pk
    post["instagram_code"] = result.media_code
    post["permalink"] = result.permalink
    _save_json(outbox_path, post)

    published_path = PUBLISHED_DIR / f"{post['id']}.json"
    _save_json(published_path, post)

    _log(f"[SUCCESS] post_id={post['id']} permalink={result.permalink}")
    return {
        "post_id": result.post_id,
        "media_type": result.media_type,
        "media_pk": result.media_pk,
        "media_code": result.media_code,
        "permalink": result.permalink,
        "published_at": result.published_at,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Publish Instagram media from outbox")
    parser.add_argument("--post-id", dest="post_id", default=None, help="Specific outbox item id")
    args = parser.parse_args()

    result = publish_next_from_outbox(post_id=args.post_id)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
