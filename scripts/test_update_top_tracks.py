import io
import json
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import MagicMock, patch

import update_top_tracks as updater

NOW = datetime(2026, 12, 2, 8, tzinfo=timezone.utc)
CUTOFF = int((NOW - timedelta(days=7)).timestamp())
ENVIRONMENT = {"LISTENBRAINZ_USER": "test", "BLOB_READ_WRITE_TOKEN": "fake"}


def listen(name: object, artist: object, timestamp: int) -> dict[str, object]:
    return {
        "listened_at": timestamp,
        "track_metadata": {"track_name": name, "artist_name": artist},
    }


class RefreshTests(unittest.TestCase):
    def setUp(self) -> None:
        environment = patch.dict("os.environ", ENVIRONMENT)
        clock = patch.object(updater, "datetime", wraps=datetime)
        self.addCleanup(environment.stop)
        self.addCleanup(clock.stop)
        environment.start()
        clock.start().now.side_effect = NOW.astimezone
        get = patch.object(updater.requests, "get")
        put = patch.object(updater.blob, "put_blob")
        self.addCleanup(get.stop)
        self.addCleanup(put.stop)
        self.get: MagicMock = get.start()
        self.put: MagicMock = put.start()

    def set_listens(self, *records: dict[str, object]) -> None:
        self.get.return_value.json.return_value = {"payload": {"listens": list(records)}}

    def test_paginates_and_ranks_recent_tracks(self) -> None:
        first = MagicMock()
        first.json.return_value = {"payload": {"listens": [
            listen("Song B", "B", CUTOFF + 4),
            listen(" Song A ", " María ", CUTOFF + 3),
        ]}}
        second = MagicMock()
        second.json.return_value = {"payload": {"listens": [
            listen("song a", "maría", CUTOFF),
            listen("Old Song", "C", CUTOFF - 1),
        ]}}
        self.get.side_effect = [first, second]
        with patch.object(updater, "PAGE_SIZE", 2):
            self.assertEqual(updater.main(), 0)
        self.assertEqual(self.get.call_args_list[1].kwargs["params"]["max_ts"], CUTOFF + 3)
        self.assertEqual(json.loads(self.put.call_args.args[1]), [
            {"name": "Song A", "artist": "María"},
            {"name": "Song B", "artist": "B"},
        ])
        self.assertTrue(self.put.call_args.kwargs["allow_overwrite"])
        self.assertEqual(self.put.call_args.kwargs["cache_control_max_age"], 300)

    def test_breaks_ties_by_most_recent_listen_and_limits_output(self) -> None:
        self.set_listens(*(listen(f"Song {i}", "Artist", CUTOFF + i) for i in range(7, 0, -1)))
        tracks = updater.fetch_tracks("test/name")
        self.assertTrue(self.get.call_args.args[0].endswith("/test%2Fname/listens"))
        self.assertEqual([track["name"] for track in tracks], [
            "Song 7", "Song 6", "Song 5", "Song 4", "Song 3",
        ])

    def test_writes_dated_snapshot_after_upload(self) -> None:
        self.set_listens(listen("Song", "María", CUTOFF + 1))
        with TemporaryDirectory() as directory:
            path = Path(directory) / "snapshot.json"
            with patch.dict("os.environ", {"TOP_TRACKS_SNAPSHOT_PATH": str(path)}):
                self.assertEqual(updater.main(), 0)
            self.assertEqual(json.loads(path.read_text(encoding="utf-8")), {
                "date": "2026-12-02",
                "tracks": json.loads(self.put.call_args.args[1]),
            })

    def test_failed_upload_preserves_snapshot_and_redacts_error(self) -> None:
        self.set_listens(listen("Song", "Artist", CUTOFF + 1))
        self.put.side_effect = RuntimeError("private-token")
        with TemporaryDirectory() as directory:
            path = Path(directory) / "snapshot.json"
            path.write_text("previous snapshot", encoding="utf-8")
            with (
                patch.dict("os.environ", {"TOP_TRACKS_SNAPSHOT_PATH": str(path)}),
                patch("sys.stderr", new_callable=io.StringIO) as stderr,
            ):
                self.assertEqual(updater.run(), 1)
                self.assertIn("Vercel Blob upload failed", stderr.getvalue())
                self.assertNotIn("private-token", stderr.getvalue())
            self.assertEqual(path.read_text(encoding="utf-8"), "previous snapshot")

    def test_empty_or_invalid_response_never_uploads(self) -> None:
        for payload in (
            None, {}, {"payload": {"listens": []}},
            {"payload": {"listens": [listen("", "Artist", CUTOFF + 1)]}},
            {"payload": {"listens": [listen("Song", None, CUTOFF + 1)]}},
            {"payload": {"listens": [listen("Old Song", "Artist", CUTOFF - 1)]}},
        ):
            with self.subTest(payload=payload):
                self.get.return_value.json.return_value = payload
                self.assertEqual(updater.run(), 1)
                self.put.assert_not_called()

    def test_second_page_http_error_never_publishes_partial_chart(self) -> None:
        first = MagicMock()
        first.json.return_value = {"payload": {"listens": [listen("Song", "Artist", CUTOFF + 1)]}}
        response = updater.requests.Response()
        response.status_code = 503
        self.get.side_effect = [first, updater.requests.HTTPError("sensitive", response=response)]
        with patch.object(updater, "PAGE_SIZE", 1), patch("sys.stderr", new_callable=io.StringIO) as stderr:
            self.assertEqual(updater.run(), 1)
            self.assertIn("ListenBrainz request failed (HTTP 503)", stderr.getvalue())
            self.assertNotIn("sensitive", stderr.getvalue())
        self.put.assert_not_called()


if __name__ == "__main__":
    unittest.main()
