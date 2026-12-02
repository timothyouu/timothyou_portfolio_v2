import io
import json
import unittest
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import MagicMock, call, patch

import update_top_tracks as updater

ENVIRONMENT = {"LASTFM_USER": "test", "BLOB_READ_WRITE_TOKEN": "fake"}


def rss(*items: str, title: str = "test - Top tracks [7day]") -> bytes:
    return (
        '<rss xmlns:lfm="https://www.last.fm/api"><channel>'
        f'<title>{title}</title>{"".join(items)}</channel></rss>'
    ).encode()


def track(name: str, artist: str, plays: int, rank: int) -> str:
    return (
        f"<item><lfm:track>{name}</lfm:track><lfm:artist>{artist}</lfm:artist>"
        f"<lfm:playcount>{plays}</lfm:playcount><lfm:rank>{rank}</lfm:rank></item>"
    )


class RefreshTests(unittest.TestCase):
    def setUp(self) -> None:
        environment = patch.dict("os.environ", ENVIRONMENT)
        get = patch.object(updater.requests, "get")
        put = patch.object(updater.blob, "put_blob")
        self.addCleanup(environment.stop)
        self.addCleanup(get.stop)
        self.addCleanup(put.stop)
        environment.start()
        self.get: MagicMock = get.start()
        self.put: MagicMock = put.start()
        self.get.return_value.content = rss(track("Song", "María", 1, 1))

    def test_calculates_top_five_by_play_count_and_uses_rank_for_ties(self) -> None:
        self.get.return_value.content = rss(
            track("Sixth", "Artist", 1, 6),
            track("Song B", "Artist", 7, 2),
            track(" Song A &amp; C ", " María ", 7, 1),
            track("Fourth", "Artist", 2, 4),
            track("Third", "Artist", 4, 3),
            track("Fifth", "Artist", 2, 5),
        )
        self.assertEqual(updater.main(), 0)
        self.assertEqual(self.get.call_args.args[0], "https://lfm.xiffy.nl/test/toptracks")
        self.assertEqual(self.get.call_args.kwargs["params"], {"period": "7day"})
        tracks = json.loads(self.put.call_args.args[1])
        self.assertEqual([entry["name"] for entry in tracks], [
            "Song A & C", "Song B", "Third", "Fourth", "Fifth",
        ])
        self.assertEqual(tracks[0]["artist"], "María")
        self.assertTrue(self.put.call_args.kwargs["allow_overwrite"])
        self.assertEqual(self.put.call_args.kwargs["cache_control_max_age"], 300)

    def test_writes_dated_snapshot_after_upload(self) -> None:
        with TemporaryDirectory() as directory:
            snapshot = Path(directory) / "snapshot.json"
            with (
                patch.dict("os.environ", {"TOP_TRACKS_SNAPSHOT_PATH": str(snapshot)}),
                patch.object(updater, "datetime", wraps=datetime) as clock,
            ):
                clock.now.return_value = datetime(2026, 12, 2)
                self.assertEqual(updater.main(), 0)
            self.assertEqual(json.loads(snapshot.read_text(encoding="utf-8")), {
                "date": "2026-12-02",
                "tracks": json.loads(self.put.call_args.args[1]),
            })

    def test_failed_upload_preserves_snapshot_and_redacts_error(self) -> None:
        self.put.side_effect = RuntimeError("private-token")
        with TemporaryDirectory() as directory:
            snapshot = Path(directory) / "snapshot.json"
            snapshot.write_text("previous snapshot", encoding="utf-8")
            with (
                patch.dict("os.environ", {"TOP_TRACKS_SNAPSHOT_PATH": str(snapshot)}),
                patch("sys.stderr", new_callable=io.StringIO) as stderr,
            ):
                self.assertEqual(updater.run(), 1)
                self.assertIn("Vercel Blob upload failed", stderr.getvalue())
                self.assertNotIn("private-token", stderr.getvalue())
            self.assertEqual(snapshot.read_text(encoding="utf-8"), "previous snapshot")

    def test_empty_malformed_or_wrong_feed_never_uploads(self) -> None:
        for body in (rss(), b"<broken", rss(title="someone - Top tracks [1month]"),
                     rss(track("Song", "Artist", 1, 1), track("Other", "Artist", 5, 1)),
                     rss(track("Song", "", 2, 1)), rss(track("Song", "Artist", 0, 1))):
            with self.subTest(body=body):
                self.get.return_value.content = body
                self.assertEqual(updater.main(), 1)
                self.put.assert_not_called()

    def test_feed_retries_timeout_and_rate_limit_before_publishing(self) -> None:
        rate_limit = updater.requests.Response()
        rate_limit.status_code = 429
        self.get.side_effect = [
            updater.requests.Timeout("sensitive"),
            rate_limit,
            self.get.return_value,
        ]
        with (
            patch.object(updater.time, "sleep") as sleep,
            patch("sys.stderr", new_callable=io.StringIO) as stderr,
        ):
            self.assertEqual(updater.main(), 0)
            self.assertEqual(sleep.call_args_list, [call(2), call(4)])
            self.assertIn("request timed out", stderr.getvalue())
            self.assertIn("HTTP 429", stderr.getvalue())
            self.assertNotIn("sensitive", stderr.getvalue())
        self.assertEqual(self.get.call_count, 3)
        self.put.assert_called_once()

    def test_exhausted_feed_retries_preserve_blob_and_snapshot(self) -> None:
        response = updater.requests.Response()
        response.status_code = 503
        self.get.side_effect = updater.requests.HTTPError("sensitive", response=response)
        with TemporaryDirectory() as directory:
            snapshot = Path(directory) / "snapshot.json"
            snapshot.write_text("previous snapshot", encoding="utf-8")
            with (
                patch.dict("os.environ", {"TOP_TRACKS_SNAPSHOT_PATH": str(snapshot)}),
                patch.object(updater.time, "sleep") as sleep,
                patch("sys.stderr", new_callable=io.StringIO) as stderr,
            ):
                self.assertEqual(updater.run(), 1)
                self.assertEqual(sleep.call_args_list, [call(2), call(4)])
                self.assertIn("Last.fm feed request failed (HTTP 503)", stderr.getvalue())
                self.assertNotIn("sensitive", stderr.getvalue())
            self.assertEqual(snapshot.read_text(encoding="utf-8"), "previous snapshot")
        self.assertEqual(self.get.call_count, 3)
        self.put.assert_not_called()

    def test_permanent_http_error_is_not_retried(self) -> None:
        response = updater.requests.Response()
        response.status_code = 403
        self.get.return_value = response
        with patch.object(updater.time, "sleep") as sleep:
            self.assertEqual(updater.main(), 1)
        sleep.assert_not_called()
        self.get.assert_called_once()
        self.put.assert_not_called()

    def test_unexpected_error_is_redacted(self) -> None:
        with (
            patch.object(updater, "main", side_effect=RuntimeError("private-token")),
            patch("sys.stderr", new_callable=io.StringIO) as stderr,
        ):
            self.assertEqual(updater.run(), 1)
            self.assertNotIn("private-token", stderr.getvalue())


if __name__ == "__main__":
    unittest.main()
