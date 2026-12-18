"""Read-only EPUB discovery for Wizarrd 0.15.31. Run from its container on a timer."""
import csv
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import time
import unicodedata
from urllib.parse import quote
from xml.etree import ElementTree as ET

DAY = 86400
ROOT = Path("/data/pagewave-epubs")
PG = "https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv"
SE = "https://standardebooks.org/feeds/atom/new-releases"
SELECT = """SELECT id, abs_item_id, title, author, lang, owned, epub FROM book b
 WHERE owned=1 OR EXISTS (SELECT 1 FROM download d WHERE d.book_id=b.id
 AND d.state IN ('queued','downloading','arrived','verified','review','imported'))
 ORDER BY owned, id DESC"""


def words(value):
    text = unicodedata.normalize("NFKD", (value or "").casefold())
    return re.findall(r"[^\W_]+", "".join(c for c in text if not unicodedata.combining(c)))


def identity(book):
    name = re.sub(r"(?i)\s*[(\[]?(?:dramatized adaptation|dramatised adaptation|graphic\s*audio|unabridged|part \d+ (?:of|/) \d+)\b.*", "", book["title"] or "")
    return words(name), [w for w in words(book["author"]) if len(w) > 1]


def compatible(book, title, author, release=False):
    want, by = identity(book)
    if not want or not by:
        return False
    have = words(title)
    if release:
        if "epub" not in have or set(have) & {"m4b", "mp3", "audiobook", "exe", "collection", "bundle"}:
            return False
        if " " + " ".join(want) + " " not in " " + " ".join(have) + " ":
            return False
    elif want != have and want != words(title.split(":")[0]):
        return False
    return set(by).issubset(words(author))


def catalogue(pg, se):
    if pg:
        with pg.open(encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                if row["Type"] == "Text" and row["Text#"].isdigit():
                    yield row["Title"], row["Authors"], row["Language"], "Project Gutenberg", row["Text#"]
    if se:
        for entry in ET.parse(se).findall("{*}entry"):
            url = entry.findtext("{*}id", "")
            slug = url.removeprefix("https://standardebooks.org/ebooks/")
            if re.fullmatch(r"[a-z0-9_-]+(?:/[a-z0-9_-]+){1,5}", slug):
                yield (entry.findtext("{*}title", ""), entry.findtext("{*}author/{*}name", ""),
                       "en", "Standard Ebooks", slug)


def public_matches(books, pg, se):
    targets = {}
    found = {b["id"]: [] for b in books}
    for b in books:
        name, by = identity(b)
        if name and by:
            targets.setdefault(name[0], []).append(b)
    for title, author, langs, source, ref in catalogue(pg, se):
        leading = words(title[:96])
        for b in targets.get(leading[0] if leading else "", []):
            hits = found[b["id"]]
            if b["lang"] and b["lang"] not in words(langs):
                continue
            if len(hits) < 6 and compatible(b, title, author):
                hits.append(dict(title=title[:240], author=author[:150], source=source, ref=ref))
    return found


def has_books(categories):
    return any(c.get("id") == 7020 or has_books(c.get("subCategories") or []) for c in categories)


def sources(rows, allowed):
    return {x["id"]: x["name"][:80] for x in rows if x.get("enable") and x["id"] in allowed
            and has_books((x.get("capabilities") or {}).get("categories") or [])}


def releases(rows, book, ids):
    hits = []
    for row in rows:
        name = row.get("title") or ""
        idx = row.get("indexerId")
        if idx not in ids or not compatible(book, name, name, release=True):
            continue
        # No grab URLs, tracker identifiers, tokens or client commands in the results.
        hit = dict(title=name[:240], source=ids[idx], size=max(0, int(row.get("size") or 0)))
        if hit not in hits:
            hits.append(hit)
        if len(hits) == 5:
            break
    return hits


def pin_hits(hits, raw, ids, query):
    # Bind an approval to exactly one release. Never save raw tracker URLs.
    for h in hits:
        same = [x for x in raw if x.get("indexerId") in ids and x.get("guid")
                and x.get("title") == h["title"] and int(x.get("size") or 0) == h["size"]
                and h["source"].split(" · ")[0] == ids[x["indexerId"]]]
        if len(same) == 1:
            x = same[0]
            h["locator"] = dict(id=x["indexerId"], name=ids[x["indexerId"]], query=query,
                                guid=hashlib.sha256(x["guid"].encode()).hexdigest())
    return hits


def linked(item):
    media = item.get("media") or {}
    file = media.get("ebookFile") or {}
    return (str(media.get("ebookFormat") or file.get("ebookFormat")).lower() == "epub"
            or str((file.get("metadata") or {}).get("filename")).lower().endswith(".epub"))


def inventory(http, config):
    result = {}
    for lib in config.LIBS:
        for page in range(1000):
            url = config.ABS_URL.rstrip("/") + "/api/libraries/" + quote(lib, safe="") + "/items"
            data = http.get(url, params={"limit": 500, "page": page},
                            headers={"Authorization": "Bearer " + config.abs_token()}).raise_for_status().json()
            rows = data["results"]
            for row in rows:
                result[row["id"]] = linked(row)
            if not rows or (page + 1) * 500 >= data["total"]:
                break
    return result


def atomic(path, body):
    temp = path.with_suffix(".tmp")
    temp.write_bytes(body)
    temp.replace(path)


def feed(http, url, name, age, problems):
    path = ROOT / name
    if not path.exists() or time.time() - path.stat().st_mtime >= age:
        try:
            with http.stream("GET", url) as r:
                r.raise_for_status()
                tmp = path.with_suffix(".partial")
                with tmp.open("wb") as f:
                    for block in r.iter_bytes():
                        if f.tell() + len(block) > 48_000_000:
                            raise ValueError()
                        f.write(block)
                if name.endswith(".csv"):
                    with tmp.open(encoding="utf-8-sig") as src:
                        if not src.readline().startswith("Text#,Type,Issued,Title,Language,Authors,"):
                            raise ValueError()
                elif not ET.parse(tmp).findall("{*}entry"):
                    raise ValueError()
                tmp.replace(path)
        except Exception:
            problems.append(name.split(".")[0])
    return path if path.exists() else None


def pending(db, known):
    for b in db.execute(SELECT):
        if b["owned"] and (b["abs_item_id"] not in known or known[b["abs_item_id"]]):
            continue
        if not b["epub"]:
            yield dict(b)


# These external searches are opt-in. Only title and author are used as search terms.
IA = "https://archive.org/advancedsearch.php"
APPLE = "https://itunes.apple.com/search"
CATALOGUES = {"archive": "Internet Archive", "apple": "Apple Books UK"}


def edition(book):
    title = re.split(r"(?i)\s*\((?:(?:part\s+)?\d+\s+of\s+\d+|(?:dramatized|dramatised) adaptation|graphic\s*audio|unabridged)\)", book["title"] or "")[0]
    title = re.sub(r"^0\d+\s+(?=[A-Za-z])", "", title.strip())
    title = re.split(r":\s+", title)[0]
    return title.strip()[:150], (book["author"] or "").strip()[:110]


def edition_matches(query, name, creator):
    title, author = query
    want = words(title)
    by = {w for w in words(author) if len(w) > 1}
    actual = re.split(r":\s+|\s+[(\[]", name)[0]
    if not want or not by or not by.issubset(words(creator)):
        return False
    if re.search(r"\b(summary|workbook|bundle|box set|study guide|graphic novel|abridged|preview|sample)\b", name, re.I):
        return False
    return words(actual) == want or (len(want) >= 3 and all(w.isdigit() for w in want)
                                     and "".join(words(actual)) == "".join(want))


def archive_hits(http, query):
    name, author = query
    surname = [w for w in words(author) if len(w) > 1][-1]
    term = " ".join(words(name))
    q = ('mediatype:texts AND format:"EPUB" AND licenseurl:* AND NOT access-restricted-item:true '
         f'AND title:"{term}" AND creator:"{surname}"')
    params = {"q": q, "rows": 25, "output": "json",
              "fl[]": ["identifier", "title", "creator", "licenseurl", "access-restricted-item", "format"]}
    docs = http.get(IA, params=params, timeout=12).raise_for_status().json()["response"]["docs"]
    hits = []
    for d in docs:
        identifier = d.get("identifier", "")
        licence = d.get("licenseurl", "")
        if isinstance(licence, list):
            licence = licence[0] if licence else ""
        if (not isinstance(licence, str) or not re.fullmatch(
                r"https?://creativecommons\.org/(?:publicdomain/(?:mark|zero)|licenses/by(?:-[a-z]+)*)/\d\.\d/?", licence)
                or not re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9_.-]{0,159}", identifier)
                or str(d.get("access-restricted-item", "")).lower() not in ("", "false", "0")
                or "EPUB" not in (d.get("format") or [])):
            continue
        creator = d.get("creator") or ""
        if isinstance(creator, list):
            creator = ", ".join(creator)
        title = d.get("title") or ""
        if edition_matches(query, title, creator):
            hits.append(dict(source="Internet Archive", title=title[:240], author=creator[:150],
                             ref="ia:"+identifier, kind="epub"))
    return hits[:3]


def english_blurb(description):
    # Apple has no language field for ebooks. Reject uncertain editions instead
    # of relying on an English title alone. Do not store the description.
    terms = words(re.sub(r"<[^>]+>", " ", description or ""))
    markers = set("the and of on from with by she her they he was has have who his their this but that when will to for into is".split())
    clues = [word for word in terms if word in markers]
    return len(set(clues)) >= 3 and len(clues) >= len(terms) * 0.055


def apple_hits(http, query):
    params = {"term": " ".join(query), "media": "ebook", "entity": "ebook", "country": "gb", "limit": 25}
    rows = http.get(APPLE, params=params, timeout=12).raise_for_status().json()["results"]
    return apple_editions(rows, query)


def apple_editions(rows, query):
    hits = []
    for d in rows:
        name, author = d.get("trackName") or "", d.get("artistName") or ""
        ref = str(d.get("trackId"))
        if (d.get("kind") != "ebook" or not re.fullmatch(r"\d{1,16}", ref)
                or not english_blurb(d.get("description")) or not edition_matches(query, name, author)):
            continue
        price = d.get("price")
        label = "Check price"
        if isinstance(price, (float, int)) and d.get("currency") == "GBP" and 0 <= price < 10000:
            label = f"Paid · £{price:.2f}" if price else "Free in store"
        hits.append(dict(source="Apple Books UK", title=name[:240], author=author[:150],
                         ref="apple-gb:"+ref, kind="store", price=label))
    return hits[:3]


def discover(http, books, rows, problems, now):
    settings = ROOT / "catalogues.json"
    if not settings.is_file():
        return []
    enabled = json.loads(settings.read_text(encoding="utf-8"))
    providers = [key for key in CATALOGUES if enabled.get(key) is True]
    path = ROOT / "catalogue-cache.json"
    cache = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    last = {}
    failed = set()
    used = set()
    budget = 6
    for b, row in zip(books, rows):
        query = edition(b)
        if not all(query) or not any(len(w)>1 for w in words(query[1])):
            continue
        row["catalogue"] = []
        for key in providers:
            stamp = hashlib.sha256(json.dumps([key, query]).encode()).hexdigest()
            used.add(stamp)
            saved = cache.get(stamp, {})
            if not saved and key not in failed and budget:
                wait = (3.5 if key == "apple" else 1.0) - (time.monotonic()-last.get(key, -10))
                if wait > 0:
                    time.sleep(wait)
                last[key] = time.monotonic()
                budget -= 1
                try:
                    hits = (apple_hits if key == "apple" else archive_hits)(http, query)
                except Exception:
                    failed.add(key)
                    problems.append(CATALOGUES[key])
                else:
                    saved = cache[stamp] = dict(hits=hits, checked=now)
            if not saved:
                row["waiting"] = True
            else:
                row["catalogue"].extend(saved["hits"])
    atomic(path, json.dumps({k: cache[k] for k in used if k in cache}).encode())
    return [CATALOGUES[key] for key in providers]


def run(http, db, config):
    known = inventory(http, config)
    books = list(pending(db, known))
    problems = []
    pg = feed(http, PG, "Gutenberg.csv", 7 * DAY, problems)
    se = feed(http, SE, "Standard.xml", DAY, problems)
    ids = {}
    allowed = set(config.EBOOK_TORRENT_INDEXER_IDS + config.TORRENT_INDEXER_IDS + config.USENET_INDEXER_IDS)
    api = config.PROWLARR_URL.rstrip("/") + "/api/v1/"
    headers = {"X-Api-Key": config.secret("PROWLARR_API_KEY")}
    if allowed and config.PROWLARR_URL and headers["X-Api-Key"]:
        try:
            ids = sources(http.get(api + "indexer", headers=headers).raise_for_status().json(), allowed)
        except Exception:
            problems.append("Prowlarr")
    cache = ROOT / "results.json"
    old = json.loads(cache.read_text(encoding="utf-8")) if cache.exists() else {}
    if "Prowlarr" in problems:
        # Keep previously reviewed sources until the server can confirm its settings.
        ids = {int(k): v for k, v in old.get("providers", {}).items()}
    feeds = [p.stat().st_mtime if p else 0 for p in (pg, se)]
    prior = {r["book"]: r for r in old.get("rows", [])}
    now = int(time.time())
    batches = 3
    result = []
    todo = []
    for b in books:
        key = str(b["id"])
        prev = prior.get(key, {})
        digest = hashlib.sha256(json.dumps([b["title"], b["author"], b["lang"], sorted(ids.items())]).encode()).hexdigest()
        if prev.get("digest") != digest:
            prev = {}
        if any("locator" not in hit for hit in prev.get("index", [])) and not prev.get("pinChecked"):
            prev["searched"] = 0
        row = dict(book=key, pinChecked=prev.get("pinChecked", False), item=b["abs_item_id"] or "", title=(b["title"] or "")[:240],
                   author=(b["author"] or "")[:150], digest=digest, public=prev.get("public", []),
                   index=prev.get("index", []), searched=prev.get("searched", 0))
        if not prev or feeds != old.get("feeds"):
            todo.append(b)
        if ids and not row["searched"] and all(identity(b)):
            if batches and "Prowlarr" not in problems:
                batches -= 1
                try:
                    params = {"query": " ".join(sum(identity(b), []))[:180], "categories": [7020], "indexerIds": sorted(ids)}
                    raw = http.get(api+"search", headers=headers, params=params).raise_for_status().json()
                    row.update(index=pin_hits(releases(raw, b, ids), raw, ids, params["query"]), searched=now, pinChecked=True)
                except Exception:
                    problems.append("Prowlarr")
            row["waiting"] = not row["searched"]
        result.append(row)
    if todo:
        found = public_matches(todo, pg, se)
        for row in result:
            if int(row["book"]) in found:
                row["public"] = found[int(row["book"])]
    catalogues = discover(http, books, result, problems, now)
    report = dict(state="epubs", checked=now, catalogues=catalogues, attached=sum(known.values()), indexers=list(ids.values()),
                  problems=sorted(set(problems)), rows=result, providers=ids, feeds=feeds)
    atomic(cache, json.dumps(report, ensure_ascii=False).encode())
    print("EPUB checks:", len(result), "attached:", report["attached"], "matches:",
          sum(bool(r["public"] or r["index"] or r.get("catalogue")) for r in result), "indexers:", len(ids), "issues:", report["problems"])


if __name__ == "__main__":
    import httpx
    from abw import config
    os.umask(0o077)
    ROOT.mkdir(exist_ok=True)
    conn = sqlite3.connect("file:/data/abw.db?mode=ro", uri=True, timeout=10)
    conn.row_factory = sqlite3.Row
    config.reload(conn)
    with httpx.Client(timeout=30, trust_env=False, headers={"User-Agent": "Pagewave/7.25 EPUB catalogue"}) as client:
        run(client, conn, config)
