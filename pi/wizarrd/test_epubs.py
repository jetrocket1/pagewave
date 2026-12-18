import contextlib
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
import pagewave_epubs as ep


class Config:
    LIBS = {"test": {}}
    ABS_URL = "http://abs"
    PROWLARR_URL = "http://prowlarr"
    EBOOK_TORRENT_INDEXER_IDS = [5]
    TORRENT_INDEXER_IDS = [3]
    USENET_INDEXER_IDS = []

    @staticmethod
    def abs_token():
        return "test-abs"

    @staticmethod
    def secret(name):
        return "test-indexer"


class Reply:
    def __init__(self, value):
        self.value = value

    def json(self):
        return self.value

    def raise_for_status(self):
        return self

    def iter_bytes(self):
        yield self.value.encode()


class TestEPUB(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
          CREATE TABLE book(id,abs_item_id,title,author,lang,owned,epub);
          CREATE TABLE download(book_id,state);
          INSERT INTO book VALUES
            (1,'a','Jane Eyre (Unabridged)','Charlotte Brontë','en',1,NULL),
            (2,'b','Pride and Prejudice','Jane Austen','en',1,NULL),
            (3,'','Dune','Frank Herbert','en',0,NULL),
            (4,'','Dune Messiah','Frank Herbert','en',0,NULL),
            (5,'','Children of Dune','Frank Herbert','en',0,NULL);
          INSERT INTO download VALUES(3,'verified'),(4,'downloading'),(4,'queued'),(5,'cancelled');
        """)
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.addCleanup(self.db.close)
        prev = ep.ROOT
        self.addCleanup(setattr, ep, "ROOT", prev)
        ep.ROOT = Path(tmp.name)
        self.searches = []
        self.attached = False

    @contextlib.contextmanager
    def stream(self, method, url):
        self.assertEqual(method, "GET")
        self.assertIn(url, (ep.SE, ep.PG))
        yield Reply('Text#,Type,Issued,Title,Language,Authors,Subjects\n7,Text,2005,Jane Eyre,en,"Bronte, Charlotte",\n'
                    if url == ep.PG else '<feed><entry><title>Jane Eyre</title><author><name>Charlotte Brontë</name></author>'
                    '<id>https://standardebooks.org/ebooks/charlotte-bronte/jane-eyre</id></entry></feed>')

    def get(self, url, headers, params=None):
        if url == "http://abs/api/libraries/test/items":
            self.assertEqual(headers, {"Authorization": "Bearer test-abs"})
            return Reply(dict(total=2, results=[
                dict(id="a", media={"ebookFormat": "epub"} if self.attached else {}),
                dict(id="b", media={"ebookFile": {"metadata": {"filename": "ALREADY.EPUB"}}})]))
        self.assertEqual(headers, {"X-Api-Key": "test-indexer"})
        if url == "http://prowlarr/api/v1/indexer":
            return Reply([dict(id=i, name="Books", enable=i!=6,
                          capabilities=dict(categories=[dict(id=7000, subCategories=[dict(id=7020 if i!=3 else 3030)])]))
                          for i in [3,5,6,7]])
        self.assertEqual(url, "http://prowlarr/api/v1/search")
        self.assertEqual(params["indexerIds"], [5])
        self.assertEqual(params["categories"], [7020])
        self.searches.append(params["query"])
        return Reply([dict(title=s, indexerId=5, downloadUrl="never-forward", guid="never-forward")
                      for s in ("Jane Eyre Charlotte Bronte.epub", "Jane Eyre Charlotte Bronte.mp3", "Jane Eyre Other.epub")])

    def scan(self):
        ep.run(self, self.db, Config)
        data = (ep.ROOT / "results.json").read_text(encoding="utf-8")
        self.assertNotIn("never-forward", data)
        return {r["book"]:r for r in json.loads(data)["rows"]}

    def test_catalogue_searches(self):
        def get(url, params, timeout):
            if url == ep.IA:
                self.assertIn('NOT access-restricted-item:true', params['q'])
                row = dict(title='Jane Eyre', creator='Charlotte Brontë', identifier='open-123',
                           licenseurl='https://creativecommons.org/publicdomain/mark/1.0/', format=['EPUB'])
                return Reply(dict(response=dict(docs=[row, dict(row, licenseurl=''),
                    dict(row, **{'access-restricted-item': True}), dict(row, identifier='../other'),
                    dict(row, format=['PDF'])])))
            self.assertEqual(url, ep.APPLE)
            row = dict(trackName='Jane Eyre', artistName='Charlotte Brontë', kind='ebook',
                       price=4.99, currency='GBP', trackId=123, description="The novel of her life and the road home")
            return Reply(dict(results=[row, dict(row, trackName='Jane Eyre: Study Guide'),
                dict(row, kind='audiobook'), dict(row, artistName='Wrong Author'),
                dict(row, description='Un roman en français'), dict(row, description='')]))

        self.get = get
        books = [dict(title=t,author='Charlotte Brontë') for t in
                 ('01 Jane Eyre (Part 1 of 2) (Dramatized Adaptation)', 'Jane Eyre (2 of 2)')]
        rows = [{},{}]
        self.assertEqual(ep.discover(self,books,rows,[],1), [])
        (ep.ROOT/'catalogues.json').write_text('{"archive":true,"apple":true}')
        self.assertEqual(len(ep.discover(self,books,rows,[],2)), 2)
        hits = rows[0]['catalogue']
        self.assertEqual([h['ref'] for h in hits], ['ia:open-123','apple-gb:123'])
        self.assertEqual(hits[1]['price'], 'Paid · £4.99')
        self.assertEqual(rows[1]['catalogue'], hits)
        self.get = None
        self.assertEqual(len(ep.discover(self,books,rows,[],3)), 2)
        self.assertEqual(rows[0]['catalogue'], hits)

    def test_catalogue_failure_is_not_a_miss(self):
        (ep.ROOT/'catalogues.json').write_text('{"apple":true}')
        issues, rows = [], [{}]
        self.get = None
        ep.discover(self, [dict(title='Novel',author='A Writer')],rows,issues,1)
        self.assertTrue(rows[0]['waiting'])
        self.assertEqual(issues, ['Apple Books UK'])
        self.assertEqual(json.loads((ep.ROOT/'catalogue-cache.json').read_text()), {})

    def test_existing_and_new(self):
        rows = self.scan()
        self.assertEqual(set(rows), {"1","3","4"})
        self.assertEqual(len(rows["1"]["public"]), 2)
        self.assertEqual(len(rows["1"]["index"]), 1)
        self.assertEqual(len(self.searches), 3)
        self.assertFalse(rows["3"]["public"] or rows["3"]["index"])
        self.attached = True
        self.db.execute("insert into download values(5,'queued')")
        self.assertEqual(set(self.scan()), {"3","4","5"})
        self.assertEqual(len(self.searches), 4)

    def test_skip_unavailable_and_already_attached(self):
        self.db.execute("update book set epub=1 where id=4")
        self.assertEqual([r["id"] for r in ep.pending(self.db,{})],[3])

    def test_require_title_author_and_format(self):
        book = {"title":"Morning Star (Part 1 of 2)", "author":"Pierce Brown"}
        self.assertTrue(ep.compatible(book,"Morning Star","Brown, Pierce"))
        for title in ("Pierce Brown Morning Star collection epub", "Morning Star Brown EPUB",
                      "Pierce Brown Morning Star.mp3", "Other Pierce Brown.epub"):
            self.assertFalse(ep.compatible(book, title, title, True))


if __name__ == "__main__":
    unittest.main()
