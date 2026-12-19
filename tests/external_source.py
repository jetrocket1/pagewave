"""Public lookup regression tests using only in-memory HTTP fixtures."""
from email.message import Message
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch, MagicMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pi"))
import extra_source as source


class PublicSearch(unittest.TestCase):
    def setUp(self):
        source._cache.clear()
        source._next.clear()
        mock = patch.object(source.http.client, "HTTPSConnection")
        self.conn = mock.start().return_value
        self.addCleanup(mock.stop)
        self.response = MagicMock(status=200, headers=Message())
        self.response.headers["Content-Type"] = "application/json"
        self.conn.getresponse.return_value.__enter__.return_value = self.response

    def test_shelf(self):
        book = dict(title="Author - A Rare Book", isAudio=True, audioCount=1,
                    files=[dict(name="private.m4b", url="private")], audioSize=12345, hash="private")
        self.response.read.return_value = json.dumps(dict(books=[
            book, dict(book, isAudio=False), dict(book, title="A Rare Bookcase"),
            dict(book, title="A Rare Book https://example.org/private")])).encode()
        result = source.search("A RARE book")
        self.assertEqual(result, dict(state="external", rows=[
            dict(title=book["title"], author="", format="M4B", size=12345)]))
        self.assertEqual(source.search("missing")["rows"], [])
        self.conn.request.assert_called_once()
        self.assertEqual(self.conn.request.call_args.args, ("GET", "/api/library"))

    def test_live(self):
        row = dict(title="Audio MP3", choice="private", magnet="private", url="private")
        self.response.read.return_value = json.dumps(dict(results=[row, dict(title="Story.epub")])).encode()
        result = source.search("A & B/#", True)
        self.assertEqual(result["rows"], [dict(title="Audio MP3", format="MP3", author="", size=0)])
        self.assertEqual(self.conn.request.call_args.args, ("GET", "/api/search?q=A%20%26%20B%2F%23"))
        self.assertEqual(source.search("Other", True)["state"], "busy")

    def test_limit(self):
        self.response.status = 429
        self.assertEqual(source.search("Story")["state"], "limited")
        self.assertEqual(source.search("Story", True)["state"], "limited")
        self.conn.request.assert_called_once()

    def test_failures(self):
        self.response.status = 302
        self.assertEqual(source.search("Story")["state"], "unavailable")
        self.conn.request.assert_called_once()
        self.conn.getresponse.side_effect = TimeoutError()
        self.assertEqual(source.search("Story", True)["state"], "timeout")
        with self.assertRaises(ValueError):
            source.search("x"*201)


if __name__ == "__main__":
    unittest.main()
