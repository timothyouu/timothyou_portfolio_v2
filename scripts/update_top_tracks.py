#!/usr/bin/env python3
"""Rank public ListenBrainz listens from the past seven days and publish to Blob.

LISTENBRAINZ_USER is the public MusicBrainz username.
BLOB_READ_WRITE_TOKEN is the Vercel Blob write credential.
TOP_TRACKS_SNAPSHOT_PATH optionally saves a dated snapshot after upload.
"""
import json
import os
import sys
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote
from zoneinfo import ZoneInfo

import requests
from vercel.blob import sync as blob

API_URL = "https://api.listenbrainz.org/1/user"
PAGE_SIZE = 100
LIMIT = 5
OUTPUT_PATH = "music/top-tracks.json"
CACHE_CONTROL_MAX_AGE = 300


def fetch_tracks(user: str) -> list[dict[str, str]]:
    now = datetime.now(timezone.utc)
    cutoff = int((now - timedelta(days=7)).timestamp())
    before = int(now.timestamp()) + 1
    url = f"{API_URL}/{quote(user, safe='')}/listens"
    counts: Counter[tuple[str, str]] = Counter()
    labels: dict[tuple[str, str], tuple[str, str]] = {}

    while before > cutoff:
        response = requests.get(
            url, params={"max_ts": before, "count": PAGE_SIZE}, timeout=30,
        )
        response.raise_for_status()
        listens = response.json()["payload"]["listens"]
        if not isinstance(listens, list):
            raise ValueError("Invalid listens")

        oldest = before
        for listen in listens:
            timestamp = listen["listened_at"]
            if type(timestamp) is not int or timestamp > oldest or timestamp >= before:
                raise ValueError("Unexpected listen timestamp")
            oldest = timestamp
            if timestamp < cutoff:
                break

            metadata = listen["track_metadata"]
            name = metadata["track_name"]
            artist = metadata["artist_name"]
            if not isinstance(name, str) or not isinstance(artist, str):
                raise ValueError("Invalid track metadata")
            name, artist = name.strip(), artist.strip()
            if not name or not artist:
                raise ValueError("Missing track or artist")

            key = (name.casefold(), artist.casefold())
            counts[key] += 1
            labels.setdefault(key, (name, artist))

        if len(listens) < PAGE_SIZE or oldest <= cutoff:
            break
        before = oldest

    # The API returns newest first, so equally played tracks sort by most recent listen.
    return [
        {"name": labels[key][0], "artist": labels[key][1]}
        for key, _ in counts.most_common(LIMIT)
    ]


def write_snapshot(path: str, tracks: list[dict[str, str]]) -> None:
    snapshot = {
        "date": datetime.now(ZoneInfo("America/Los_Angeles")).date().isoformat(),
        "tracks": tracks,
    }
    Path(path).write_text(
        json.dumps(snapshot, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


def main() -> int:
    user = os.environ.get("LISTENBRAINZ_USER", "").strip()
    if not user or not os.environ.get("BLOB_READ_WRITE_TOKEN"):
        print("ERROR: LISTENBRAINZ_USER and BLOB_READ_WRITE_TOKEN must both be set.", file=sys.stderr)
        return 1

    try:
        tracks = fetch_tracks(user)
    except requests.HTTPError as error:
        status = error.response.status_code if error.response is not None else None
        detail = f" (HTTP {status})" if status is not None else ""
        print(f"ERROR: ListenBrainz request failed{detail}; leaving Blob unchanged.", file=sys.stderr)
        return 1
    except (ValueError, TypeError, KeyError):
        print("ERROR: Invalid ListenBrainz response; leaving Blob unchanged.", file=sys.stderr)
        return 1
    except requests.RequestException as error:
        print(
            f"ERROR: ListenBrainz request failed ({type(error).__name__}); leaving Blob unchanged.",
            file=sys.stderr,
        )
        return 1
    if not tracks:
        print("ERROR: No ListenBrainz tracks in the last seven days; leaving Blob unchanged.", file=sys.stderr)
        return 1

    payload = json.dumps(tracks, indent=2, ensure_ascii=False).encode("utf-8")
    try:
        uploaded = blob.put_blob(
            OUTPUT_PATH,
            payload,
            access="public",
            content_type="application/json; charset=utf-8",
            allow_overwrite=True,
            cache_control_max_age=CACHE_CONTROL_MAX_AGE,
        )
    except Exception as error:
        # The SDK's exception text can carry sensitive request details.
        status = getattr(error, "status_code", None)
        detail = f", HTTP {status}" if type(status) is int else ""
        print(
            f"ERROR: Vercel Blob upload failed ({type(error).__name__}{detail}). "
            "Verify the stored object before retrying.",
            file=sys.stderr,
        )
        return 1

    snapshot_path = os.environ.get("TOP_TRACKS_SNAPSHOT_PATH")
    if snapshot_path:
        try:
            write_snapshot(snapshot_path, tracks)
        except (OSError, KeyError):
            print("ERROR: Blob uploaded, but the snapshot could not be written.", file=sys.stderr)
            return 1

    print(f"Published {len(tracks)} tracks to {uploaded.url}")
    for t in tracks:
        print(f"  - {t['name']} - {t['artist']}")
    return 0


def run() -> int:
    try:
        return main()
    except Exception:
        print("ERROR: Music refresh failed. If upload began, verify the stored object before retrying.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(run())
