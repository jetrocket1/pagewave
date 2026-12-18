"""Local fixtures only. No network, client, service or real library required."""
import copy
import io
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import pagewave_epub_review as desk
import pagewave_epubs as search
if os.name == 'posix':
    import pagewave_epub_place as host


def fixture(body='<h1>Chapter One</h1><script>bad()</script><p>Good morning.</p>'):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w') as z:
        z.writestr('mimetype', 'application/epub+zip')
        z.writestr('META-INF/container.xml', '<container><rootfile full-path="book/book.opf"/></container>')
        z.writestr('book/book.opf', '<package><metadata><title>Dawn</title><creator>A Writer</creator>'
                   '<language>en</language></metadata><manifest><item id="one" href="1.xhtml"/></manifest>'
                   '<spine><itemref idref="one"/></spine></package>')
        z.writestr('book/1.xhtml', '<html><body>'+body+'</body></html>')
    return stream.getvalue()


class Review(unittest.TestCase):
    def test_text_only(self):
        self.assertEqual(desk.preview(fixture())['sample'], ['Chapter One Good morning.'])
        for raw in (fixture('<script>bad()</script>'), fixture('<!ENTITY x "test">'), b'bad'):
            with self.assertRaises((desk.Refused, zipfile.BadZipFile)):
                desk.preview(raw)

    def test_pins(self):
        result = dict(source='Books', title='Dawn', size=100)
        raw = dict(indexerId=3, guid='private', title='Dawn', size=100)
        search.pin_hits([result], [raw,raw], {3:'Books'}, 'Dawn')
        self.assertNotIn('locator',result)
        search.pin_hits([result], [raw], {3:'Books'}, 'Dawn')
        self.assertNotIn('private',str(result))
        self.assertEqual(result['locator']['id'],3)


@unittest.skipUnless(os.name=='posix', 'Linux helper')
class Workflow(unittest.TestCase):
    key = b'x'*32

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.lib = root/'library'
        self.book = self.lib/'Writer'/'Dawn'
        self.book.mkdir(parents=True)
        (self.book/'audio.m4b').write_bytes(b'audio')
        stage = root/'desk'
        (stage/'requests').mkdir(parents=True)
        self.enable = root/'review.json'
        self.enable.write_text('{"torrentIds":[]}')
        self.row = dict(book='1',item='abc',title='Dawn',author='A Writer',
                        public=[dict(source='Project Gutenberg',title='Dawn',ref='123')],
                        catalogue=[dict(source='Shop',title='Dawn',ref='456',kind='store')],
                        index=[dict(source='Books',title='Dawn',locator={'id':3},size=123)])
        edits = patch.multiple(desk, ROOT=root, STAGE=stage,
                                   POOL=self, download_public=lambda hit: fixture())
        get_target = patch.object(desk,'target',return_value=dict(folder='Writer/Dawn',audio=[['audio.m4b',5]]))
        get_target.start()
        self.addCleanup(get_target.stop)
        edits.start()
        self.addCleanup(edits.stop)

    def submit(self, f, *args):
        f(*args)

    def request(self, op='epubs', ticket='', choice='', user=4):
        return desk.handle(dict(op=op,book=1,ticket=ticket,choice=choice),user,self.key,
                           dict(rows=[copy.deepcopy(self.row)]))

    def status(self):
        return self.request()['rows'][0]

    def ready(self):
        r = self.status()
        args = ('epubDownload',r['ticket'],r['public'][0]['choice'])
        with self.assertRaises(ValueError):
            self.request(*args,user=7)
        self.request(*args)
        with self.assertRaises(ValueError):
            self.request(*args)
        self.assertEqual(self.status()['review']['state'],'ready')
        return self.status()['ticket']

    def approve(self):
        ticket = self.ready()
        with self.assertRaises(ValueError):
            self.request('epubImport',ticket,'0'*32)
        preview = self.request('epubPreview',ticket)
        self.assertEqual(preview['preview']['title'],'Dawn')
        self.assertFalse(list((desk.STAGE/'requests').iterdir()))
        newer = self.request('epubPreview',ticket)
        with self.assertRaises(ValueError):
            self.request('epubImport',ticket,preview['choice'])
        self.request('epubImport',ticket,newer['choice'])
        self.assertFalse((self.book/'Pagewave.epub').exists())

    def drain(self, key=None):
        host.drain(self.lib,desk.STAGE,key or self.key)
        self.assertEqual((self.book/'audio.m4b').read_bytes(),b'audio')
        return self.status()['review']['state']

    def test_visibility(self):
        r = self.status()
        self.assertNotIn('choice',r['catalogue'][0])
        self.assertNotIn('choice',r['index'][0])
        self.assertNotIn('locator',str(r))
        self.enable.unlink()
        self.assertNotIn('ticket',self.status())

    def test_separate_approvals(self):
        self.approve()
        self.assertEqual(self.drain(),'imported')
        self.assertEqual(desk.preview((self.book/'Pagewave.epub').read_bytes())['title'],'Dawn')

    def test_discard(self):
        ticket = self.ready()
        self.request('epubDiscard',ticket,self.status()['review']['discard'])
        self.assertNotIn('review',self.status())
        self.assertFalse(list(desk.STAGE.glob('*.epub')))
        with self.assertRaises(ValueError):
            self.request('epubPreview',ticket)

    def test_existing(self):
        self.approve()
        original = self.book/'Existing.EPUB'
        original.write_bytes(b'original')
        self.assertEqual(self.drain(),'blocked')
        self.assertEqual(original.read_bytes(),b'original')
        self.assertFalse((self.book/'Pagewave.epub').exists())

    def test_modified(self):
        self.approve()
        next(desk.STAGE.glob('*.epub')).write_bytes(b'changed')
        self.assertEqual(self.drain(),'blocked')

    def test_signature(self):
        self.approve()
        self.assertEqual(self.drain(b'y'*32),'blocked')

    def test_folder_changed(self):
        self.approve()
        (self.book/'extra.mp3').touch()
        self.assertEqual(self.drain(),'blocked')

    def test_link(self):
        self.approve()
        self.book.rename(self.lib/'other')
        self.book.symlink_to(self.lib/'other',target_is_directory=True)
        self.assertEqual(self.drain(),'blocked')
