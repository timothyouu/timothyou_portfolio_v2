#!/usr/bin/env python3
"""Rank weekly Last.fm play counts from a public RSS feed and publish to Blob.

LASTFM_USER is the public Last.fm username.
BLOB_READ_WRITE_TOKEN is the Vercel Blob write credential.
TOP_TRACKS_SNAPSHOT_PATH optionally saves a dated snapshot after upload.
"""
import json
import os
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.parse import quote
from xml.etree import ElementTree
from zoneinfo import ZoneInfo

import requests
from vercel.blob import sync as blob

FEED_URL = "https://lfm.xiffy.nl"
LASTFM_NAMESPACE = {"lastfm": "https://www.last.fm/api"}
PERIOD = "7day"
LIMIT = 5
OUTPUT_PATH = "music/top-tracks.json"
CACHE_CONTROL_MAX_AGE = 300
FEED_RETRY_DELAYS = (2, 4)


def request_feed(url: str) -> bytes:
    response = requests.get(url, params={"period": PERIOD}, timeout=30)
    response.raise_for_status()
    return response.content


def fetch_tracks(user: str) -> list[dict[str, str]]:
    url = f"{FEED_URL}/{quote(user, safe='')}/toptracks"
    for delay in FEED_RETRY_DELAYS:
        try:
            content = request_feed(url)
        except requests.Timeout:
            reason = "request timed out"
        except requests.HTTPError as error:
            status = error.response.status_code if error.response is not None else 0
            if status != 429 and not 500 <= status < 600:
                raise
            reason = f"HTTP {status}"
        else:
            return rank_tracks(content, user)

        print(f"WARNING: Last.fm feed {reason}; retrying in {delay}s.", file=sys.stderr)
        time.sleep(delay)

    return rank_tracks(request_feed(url), user)


def rank_tracks(xml: bytes, user: str) -> list[dict[str, str]]:
    channel = ElementTree.fromstring(xml).find("channel")
    if channel is None or channel.findtext("title") != f"{user} - Top tracks [{PERIOD}]":
        raise ValueError("Unexpected Last.fm feed")

    tracks = []
    ranks: set[int] = set()
    for item in channel.findall("item"):
        name = item.findtext("lastfm:track", default="", namespaces=LASTFM_NAMESPACE).strip()
        artist = item.findtext("lastfm:artist", default="", namespaces=LASTFM_NAMESPACE).strip()
        plays = int(item.findtext("lastfm:playcount", default="", namespaces=LASTFM_NAMESPACE))
        rank = int(item.findtext("lastfm:rank", default="", namespaces=LASTFM_NAMESPACE))
        if not name or not artist or plays < 1 or rank < 1 or rank in ranks:
            raise ValueError("Invalid Last.fm track")
        ranks.add(rank)
        tracks.append((plays, rank, {"name": name, "artist": artist}))

    tracks.sort(key=lambda track: (-track[0], track[1]))
    return [track for _, _, track in tracks[:LIMIT]]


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
    user = os.environ.get("LASTFM_USER", "").strip()
    if not user or not os.environ.get("BLOB_READ_WRITE_TOKEN"):
        print("ERROR: LASTFM_USER and BLOB_READ_WRITE_TOKEN must both be set.", file=sys.stderr)
        return 1

    try:
        tracks = fetch_tracks(user)
    except requests.HTTPError as error:
        status = error.response.status_code if error.response is not None else None
        detail = f" (HTTP {status})" if status is not None else ""
        print(f"ERROR: Last.fm feed request failed{detail}; leaving Blob unchanged.", file=sys.stderr)
        return 1
    except (ElementTree.ParseError, ValueError):
        print("ERROR: Invalid Last.fm feed; leaving Blob unchanged.", file=sys.stderr)
        return 1
    except requests.RequestException as error:
        print(
            f"ERROR: Last.fm feed request failed ({type(error).__name__}); leaving Blob unchanged.",
            file=sys.stderr,
        )
        return 1
    if not tracks:
        print("ERROR: Last.fm feed returned no weekly tracks; leaving Blob unchanged.", file=sys.stderr)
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
