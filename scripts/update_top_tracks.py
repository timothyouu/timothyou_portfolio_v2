#!/usr/bin/env python3
"""Fetch my top 5 Last.fm tracks (last 7 days) and publish them to Vercel Blob.

Last.fm scrobbles your Spotify plays, and its read API needs only an API key
(no OAuth, no Premium). Run daily by .github/workflows/update-top-tracks.yml.
Last.fm failures never upload. An upload timeout can have an uncertain outcome.

Required env vars (GitHub Actions secrets):
    LASTFM_API_KEY   your Last.fm API key
    LASTFM_USER      your Last.fm username
    BLOB_READ_WRITE_TOKEN  a Vercel Blob read-write token

Optional env var:
    TOP_TRACKS_SNAPSHOT_PATH  local path for a dated snapshot after upload

Output: public Blob at music/top-tracks.json
"""
import json
import os
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import requests
from vercel.blob import sync as blob

API_URL = "https://ws.audioscrobbler.com/2.0/"
PERIOD = "7day"
LIMIT = 5
OUTPUT_PATH = "music/top-tracks.json"
CACHE_CONTROL_MAX_AGE = 300


def lastfm_error_detail(data: object) -> str:
    if isinstance(data, dict) and type(data.get("error")) is int:
        return f" (code {data['error']})"
    return ""


def fetch_tracks(api_key: str, user: str) -> list[dict[str, str]] | None:
    resp = requests.get(
        API_URL,
        params={
            "method": "user.gettoptracks",
            "user": user,
            "period": PERIOD,
            "limit": LIMIT,
            "api_key": api_key,
            "format": "json",
        },
        timeout=30,
    )
    resp.raise_for_status()
    data = resp.json()

    if not isinstance(data, dict):
        raise ValueError("Invalid response")
    if "error" in data:
        detail = lastfm_error_detail(data)
        print(f"ERROR: Last.fm API error{detail}; leaving Blob unchanged.", file=sys.stderr)
        return None

    toptracks = data.get("toptracks")
    if not isinstance(toptracks, dict):
        raise ValueError("Invalid toptracks")
    items = toptracks.get("track")
    if not isinstance(items, list) or not items:
        print("ERROR: Last.fm returned no tracks; leaving Blob unchanged.", file=sys.stderr)
        return None

    tracks = [
        {
            "name": t["name"],
            "artist": t["artist"]["name"],
        }
        for t in items[:LIMIT]
    ]

    if any(
        not isinstance(value, str) or not value.strip()
        for track in tracks for value in track.values()
    ):
        raise ValueError("Invalid track data")
    return [{key: value.strip() for key, value in track.items()} for track in tracks]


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
    api_key = os.environ.get("LASTFM_API_KEY")
    user = os.environ.get("LASTFM_USER")
    blob_token = os.environ.get("BLOB_READ_WRITE_TOKEN")
    if not (api_key and user and blob_token):
        print(
            "ERROR: LASTFM_API_KEY, LASTFM_USER, and BLOB_READ_WRITE_TOKEN must all be set.",
            file=sys.stderr,
        )
        return 1

    try:
        tracks = fetch_tracks(api_key, user)
    except requests.HTTPError as error:
        detail = ""
        if error.response is not None:
            detail = f" (HTTP {error.response.status_code})"
            try:
                detail += lastfm_error_detail(error.response.json())
            except ValueError:
                pass
        print(f"ERROR: Last.fm request failed{detail}; leaving Blob unchanged.", file=sys.stderr)
        return 1
    except (ValueError, TypeError, KeyError):
        print("ERROR: Invalid Last.fm response; leaving Blob unchanged.", file=sys.stderr)
        return 1
    except requests.RequestException as error:
        print(f"ERROR: Last.fm request failed ({type(error).__name__}); leaving Blob unchanged.", file=sys.stderr)
        return 1
    if tracks is None:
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
