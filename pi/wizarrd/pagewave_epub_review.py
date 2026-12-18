"""Two independent approvals. Only server-resolved editions and destinations."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path, PurePosixPath
from urllib.parse import urljoin, urlsplit, quote, unquote
import hashlib
import hmac
import io
import json
import os
import re
import secrets
import sqlite3
import stat
import threading
import time
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path('/data/pagewave-epubs')
STAGE = ROOT/'desk'
LIMIT = 64 * 1024 * 1024
LOCK = threading.RLock()
POOL = ThreadPoolExecutor(max_workers=2, thread_name_prefix='epub-review')
PENDING = set()


class Refused(Exception):
    pass


def persist(path, raw):
    tmp = path.with_name(secrets.token_hex(16)+'.partial')
    with tmp.open('xb') as f:
        os.fchmod(f.fileno(), 0o600)
        f.write(raw)
        f.flush()
        os.fsync(f.fileno())
    tmp.replace(path)


def preview(data):
    if not 0 < len(data) <= LIMIT:
        raise Refused('Choose an EPUB under 64 MiB.')
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = z.namelist()
        if (len(names) > 10000 or len(set(names)) != len(names)
                or sum(i.file_size for i in z.infolist()) > 256*1024**2
                or any(i.flag_bits & 1 or '..' in PurePosixPath(i.filename).parts
                       or i.filename.startswith('/') or '\\' in i.filename for i in z.infolist())
                or z.getinfo('mimetype').file_size > 100
                or z.read('mimetype').strip() != b'application/epub+zip'):
            raise Refused('This is not a supported, unencrypted EPUB.')
        budget = 32*1024**2

        def xml(name):
            nonlocal budget
            entry = z.getinfo(name)
            budget -= entry.file_size
            if budget < 0 or entry.file_size > 6*1024**2:
                raise Refused('EPUB text exceeds the preview limit.')
            raw = z.read(entry)
            if b'\0' in raw or re.search(br'<!ENTITY', raw, re.I):
                raise Refused('Unsupported XML in the EPUB.')
            return ET.fromstring(raw)

        container = xml('META-INF/container.xml')
        opf = container.find('.//{*}rootfile').attrib['full-path']
        package = xml(opf)
        meta = package.find('{*}metadata')
        items = {e.get('id'): e for e in package.findall('{*}manifest/{*}item')}
        sections, sample, words = [], [], 0
        spine = package.findall('{*}spine/{*}itemref')
        if len(spine) > 1200:
            raise Refused('Too many reading sections.')
        for ref in spine:
            item = items[ref.get('idref')]
            src = urlsplit(urljoin('https://epub.invalid/'+opf, item.get('href')))
            if src.netloc != 'epub.invalid' or src.scheme != 'https':
                raise Refused('External reading sections are unsupported.')
            doc = xml(unquote(src.path.lstrip('/')))
            body = doc.find('.//{*}body')
            if body is None:
                continue
            for parent in list(body.iter()):
                for child in list(parent):
                    if child.tag.split('}')[-1] in ('script','style','noscript','iframe','object','svg','audio','video','nav','template'):
                        parent.remove(child)
            text = ' '.join(' '.join(body.itertext()).split())
            if not text:
                continue
            heading = next((' '.join(el.itertext()).strip() for el in body.iter()
                            if el.tag.split('}')[-1] in ('h1','h2','h3')), '')
            sections.append((heading or doc.findtext('.//{*}title') or 'Section '+str(len(sections)+1))[:120])
            words += len(text.split())
            if len(sample) < 8:
                sample.append(text[:1200])
        if not words:
            raise Refused('No readable text. Choose an unencrypted text EPUB.')
        return dict(title=meta.findtext('{*}title','')[:240], author=meta.findtext('{*}creator','')[:180],
                    language=meta.findtext('{*}language','')[:40], sections=sections[:100],
                    count=len(sections), words=words, sample=sample, size=len(data))


def public_url(hit, http):
    ref = hit.get('ref', '')
    if hit.get('source') == 'Project Gutenberg' and re.fullmatch('[0-9]{1,8}', ref):
        return f'https://www.gutenberg.org/cache/epub/{ref}/pg{ref}.epub'
    if hit.get('source') == 'Standard Ebooks' and re.fullmatch(r'[a-z0-9_-]+(?:/[a-z0-9_-]+){1,5}', ref):
        return 'https://standardebooks.org/ebooks/'+ref+'/downloads/'+ref.replace('/','_')+'.epub'
    if hit.get('source') == 'Internet Archive' and re.fullmatch(r'ia:[A-Za-z0-9_-][A-Za-z0-9_.-]{0,159}', ref):
        identifier = ref[3:]
        m = http.get('https://archive.org/metadata/'+identifier).raise_for_status().json()
        attrs = m['metadata']
        if (str(attrs.get('access-restricted-item','')).lower() not in ('','false','0')
                or not re.fullmatch(r'https?://creativecommons\.org/(?:publicdomain/(?:mark|zero)|licenses/by(?:-[a-z]+)*)/\d\.\d/?',
                                    str(attrs.get('licenseurl','')))):
            raise Refused('Check the current access and licence on the source page.')
        files = [f['name'] for f in m['files'] if not f.get('private') and
                 f['name'].lower().endswith('.epub') and '/' not in f['name']]
        if len(files) == 1:
            return 'https://archive.org/download/'+identifier+'/'+quote(files[0], safe='')
    raise Refused('No single approved EPUB file found for this listing.')


def download_public(hit):
    import httpx
    with httpx.Client(timeout=25, trust_env=False) as http:
        url = public_url(hit, http)
        for _ in range(5):
            parts = urlsplit(url)
            host = parts.hostname or ''
            if (parts.scheme != 'https' or parts.port not in (None,443) or parts.username
                    or not (host in ('www.gutenberg.org','standardebooks.org','archive.org')
                            or host.endswith('.archive.org'))):
                break
            with http.stream('GET', url) as r:
                if r.is_redirect:
                    url = urljoin(url, r.headers['location'])
                    continue
                r.raise_for_status()
                body = bytearray()
                for chunk in r.iter_bytes(65536):
                    body.extend(chunk)
                    if len(body) > LIMIT:
                        raise Refused('Download exceeds 64 MiB.')
                return bytes(body)
    raise Refused('The source redirected outside the supported catalogue.')


def target(row):
    from . import config
    import httpx
    with sqlite3.connect('file:/data/abw.db?mode=ro', uri=True) as db:
        current = db.execute('SELECT abs_item_id,title,author FROM book WHERE id=? AND owned=1 AND NOT coalesce(epub,0)',
                             (row['book'],)).fetchone()
    if not current or (current[0],current[1][:240],(current[2] or '')[:150]) != (row['item'],row['title'],row['author']):
        raise Refused('Library metadata changed. Refresh the EPUB report.')
    data = httpx.get(config.ABS_URL.rstrip('/')+'/api/items/'+quote(row['item'],safe=''),
                     headers={'Authorization':'Bearer '+config.abs_token()}, timeout=6).raise_for_status().json()
    media = data['media']
    if (data['id'] != row['item'] or data['libraryId'] not in config.LIBS or data.get('isFile')
            or media.get('ebookFile') or media.get('ebookFormat')):
        raise Refused('The audiobook is unavailable, has an ebook or needs its own folder.')
    folder = PurePosixPath(data['path'])
    relative = folder.relative_to('/audiobooks')
    files = [f['metadata'] for f in media['audioFiles']]
    if (not files or not relative.parts or '..' in relative.parts or
            any(PurePosixPath(f['path']).parent != folder for f in files)):
        raise Refused('This audiobook needs a dedicated folder with its audio files.')
    return dict(folder=str(relative), audio=sorted([[f['filename'],int(f['size'])] for f in files]))


def queue_index(hit, marker):
    from . import torrent, config
    import httpx
    locator = hit['locator']
    idx = locator['id']
    permitted = json.loads((ROOT/'review.json').read_text())['torrentIds']
    if idx not in permitted or config.QBIT_CATEGORY != 'pagewave' or config.QBIT_SAVE_ROOT != '/torrent-complete':
        raise Refused('Check the approved ebook indexer and Pagewave download folder.')
    api = config.PROWLARR_URL.rstrip('/')+'/api/v1/'
    with httpx.Client(timeout=65, headers={'X-Api-Key':config.secret('PROWLARR_API_KEY')}) as http:
        sources = http.get(api+'indexer').raise_for_status().json()
        if not any(s['id']==idx and s.get('enable') and s.get('protocol')=='torrent'
                   and s['name']==locator['name'] for s in sources):
            raise Refused('This ebook indexer is no longer enabled.')
        params = {'query':locator['query'], 'indexerIds':[idx], 'categories':[7020]}
        rows = http.get(api+'search',params=params).raise_for_status().json()
    matches = [r for r in rows if r.get('indexerId')==idx and r.get('title')==hit['title']
               and int(r.get('size') or 0)==hit['size'] and r.get('guid')
               and hashlib.sha256(r['guid'].encode()).hexdigest()==locator['guid']]
    if len(matches)!=1 or not 0 < hit['size'] <= LIMIT:
        raise Refused('Listing changed or exceeds 64 MiB. Check the edition again.')
    raw = matches[0]
    torrent.remember(raw)
    item = torrent.fetch(raw['guid'])
    key = torrent.info_hash(item)
    if not key or ('magnet' in item and any(c.isspace() for c in item['magnet'])):
        raise Refused('Cannot verify this transfer.')
    with torrent.Qbit() as q:
        if q.by_hash(key):
            raise Refused('This transfer is already in the client. No duplicate was added.')
        q.add(item,marker)
    return key


def completed(job):
    from . import torrent
    marker = 'pw-epub-'+job['token']
    root = Path('/torrent-complete')/marker
    with torrent.Qbit() as q:
        t = q.by_tag(marker)
        if not t and time.time()-job['created'] < 60:
            return None
        if not t or (t.get('hash'), t.get('category'), t.get('tags'), t.get('save_path','').rstrip('/')) != (
                job['hash'],'pagewave',marker,str(root)):
            raise Refused('The dedicated Pagewave transfer could not be verified.')
        if t.get('state') in ('error','missingFiles'):
            raise Refused('The download client reported an error. Check the transfer.')
        job['progress'] = min(1,max(0,float(t.get('progress',0))))
        if job['progress'] < 1 or t.get('state','').startswith('checking'):
            return None
    if root.is_symlink() or not root.is_dir():
        raise Refused('Staging folder unavailable.')
    files = []
    for path in root.rglob('*'):
        if path.is_symlink() or path.resolve().is_relative_to(root) is False:
            raise Refused('Unexpected file link in download.')
        if path.suffix.lower()=='.epub' and path.is_file():
            files.append(path)
    if len(files)!=1:
        raise Refused('Expected exactly one EPUB. No files imported.')
    with os.fdopen(os.open(files[0],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK),'rb') as f:
        if not stat.S_ISREG(os.fstat(f.fileno()).st_mode):
            raise Refused('Unsupported file type.')
        return f.read(LIMIT+1)


def digest(key, *values):
    body = json.dumps(values, sort_keys=True, separators=(',',':')).encode()
    return hmac.digest(key,body,'sha256').hex()[:32]


def load_job(user, row):
    path = STAGE/f"{int(user)}-{int(row['book'])}.json"
    job = json.loads(path.read_text()) if path.exists() else {}
    return path, job


def write_job(path, job):
    persist(path, json.dumps(job,ensure_ascii=False).encode())


def worker(path, job, row, hit, key):
    try:
        if job['state']=='importing':
            plan = target(row)
            if plan != job['target']:
                raise Refused('The audiobook folder changed. Nothing imported.')
            plan.update(when=time.time(),token=job['token'],sha=job['sha'])
            body = json.dumps(plan).encode()
            request = hmac.digest(key,b'place\0'+body,'sha256').hex().encode()+b'\n'+body
            persist(STAGE/'requests'/(job['token']+'.request'),request)
            job.update(state='placing',submitted=time.time())
            return
        if job['state']=='fetching':
            job['target'] = target(row)
            if hit.get('locator'):
                job['hash'] = queue_index(hit,'pw-epub-'+job['token'])
                job.update(state='downloading',progress=0)
                return
            data = download_public(hit)
        else:
            data = completed(job)
            if data is None:
                return
        info = preview(data)
        persist(STAGE/(job['token']+'.epub'),data)
        job.update(state='ready',sha=hashlib.sha256(data).hexdigest(),preview=info)
    except Refused as exc:
        job.update(state='blocked',message=str(exc))
    except Exception:
        job.update(state='blocked',message='Could not verify the source, connection or EPUB. Check the transfer before retrying.')
    finally:
        with LOCK:
            try:
                write_job(path,job)
            finally:
                PENDING.discard(path)


def schedule(path, job, row, hit, key):
    if path in PENDING or len(PENDING)>=8:
        return False
    PENDING.add(path)
    write_job(path,job)
    POOL.submit(worker,path,dict(job),row,hit,key)
    return True


def reconcile(path, job, row, key):
    if path in PENDING:
        return
    state = job.get('state')
    if state == 'downloading':
        schedule(path,job,row,None,key)
    elif state in ('placing','importing'):
        result = STAGE/(job['token']+'.result')
        if result.exists():
            outcome = result.read_text().strip()
            if outcome=='imported':
                job.update(state='imported',message='EPUB added. Waiting for Audiobookshelf to scan the folder.')
                (STAGE/(job['token']+'.epub')).unlink(missing_ok=True)
            else:
                job.update(state='blocked',message={
                    'conflict':'An ebook already exists or the audio files changed. Nothing replaced.',
                    'changed':'The staged file changed. Import refused.',
                    'expired':'The import request expired. Check the Pi helper.'
                }.get(outcome,'Check the audiobook folder and Pi permissions.'))
            write_job(path,job)
            result.unlink(missing_ok=True)
        elif time.time()-job.get('submitted',job['created'])>120:
            job.update(state='blocked',message='Import unconfirmed. Check the library before trying again.')
            write_job(path,job)
    elif state=='fetching':
        job.update(state='blocked',message='Setup restarted. Check the transfer before trying again.')
        write_job(path,job)


def handle(msg, user, key, report):
    """Called only after the existing pairing signature, account and nonce checks."""
    op = msg['op']
    enabled = (ROOT/'review.json').is_file()
    permitted = json.loads((ROOT/'review.json').read_text())['torrentIds'] if enabled else []
    report['review'] = enabled
    with LOCK:
        for row in report['rows']:
            row.pop('digest',None)
            book = int(row['book'])
            if op!='epubs' and book != int(msg['book']):
                continue
            if not row['item'] or not enabled:
                for h in row['index']:
                    h.pop('locator',None)
                continue
            path, job = load_job(user,row)
            identity = [user,book,row['item'],row['title'],row['author']]
            if job and job.get('identity')!=identity:
                row['review'] = dict(state='changed',message='Library identity changed. Check the Pi staging area.')
                continue
            if op=='epubs':
                reconcile(path,job,row,key)
            ticket = digest(key,identity,job.get('token',''),job.get('state',''))
            row['ticket'] = ticket
            choices = {}
            for h in row['public']+row['index']+row.get('catalogue',[]):
                candidate = dict(h)
                loc = h.pop('locator',None)
                if h.get('kind')=='store' or job.get('state') not in (None,'cleared'):
                    continue
                if loc:
                    if loc['id'] not in permitted or not 0<h['size']<=LIMIT:
                        continue
                elif not h.get('ref') or h.get('source') not in ('Standard Ebooks','Project Gutenberg','Internet Archive'):
                    continue
                h['choice'] = digest(key,ticket,'fetch',candidate)
                choices[h['choice']] = candidate
            if op=='epubs':
                if job.get('state') not in (None,'cleared'):
                    row['review'] = {k:job[k] for k in ('state','title','source','progress','message') if k in job}
                    if job['state'] in ('blocked','ready'):
                        row['review']['discard'] = digest(key,ticket,'discard')
                continue
            if msg.get('ticket') != ticket or path in PENDING:
                raise ValueError()
            choice = msg.get('choice')
            if op=='epubDownload' and choice in choices:
                hit = choices[choice]
                job = dict(identity=identity,state='fetching',token=secrets.token_hex(16),
                           created=time.time(),title=hit['title'],source=hit['source'])
                if schedule(path,job,row,hit,key):
                    return dict(state='fetching')
                return dict(state='busy')
            if op=='epubDiscard' and job.get('state') in ('blocked','ready') and choice==digest(key,ticket,'discard'):
                (STAGE/(job['token']+'.epub')).unlink(missing_ok=True)
                write_job(path,dict(identity=identity,state='cleared',token=secrets.token_hex(16)))
                return dict(state='cleared')
            if job.get('state')!='ready':
                raise ValueError()
            if op=='epubPreview':
                job['approval'] = secrets.token_hex(16)
                job['expires'] = time.time()+900
                write_job(path,job)
                return dict(state='preview',choice=job['approval'],preview=job['preview'])
            if (op=='epubImport' and job.get('approval') and choice==job['approval']
                    and job['expires']>time.time()):
                job.update(state='importing',submitted=time.time())
                if schedule(path,job,row,None,key):
                    return dict(state='importing')
                return dict(state='busy')
            raise ValueError()
    if op!='epubs':
        raise ValueError()
    for row in report['rows']:
        for hit in row['index']:
            hit.pop('locator',None)
    return report
