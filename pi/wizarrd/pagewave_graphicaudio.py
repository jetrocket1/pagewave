"""Series tags for newly imported multipart GraphicAudio editions only."""
import json
import re


LABEL = re.compile(r"\b(?:graphic[\s-]*audio|dramati[sz]ed\s+adaptation)\b", re.I)
PART = re.compile(
    r"\b(?:part|pt)\.?\s*#?\s*(?P<part>\d{1,2})(?:\s*(?:of|/)\s*(?P<total>\d{1,2}))?\b"
    r"|(?<![\w./])(?P<number>\d{1,2})\s*(?:of|/)\s*(?P<count>\d{1,2})\b(?![./]\d)", re.I)
VOLUME = re.compile(r"(.+?)\s*[,;:\-–—]\s*(?:book|vol(?:ume)?\.?)\s*#?\s*(\d{1,4})", re.I)
EDGE = " \t-–—,:;."


def clean(text):
    text = LABEL.sub("", text)
    text = re.sub(r"\(\s*\)|\[\s*\]", "", text)
    return " ".join(text.split()).strip(EDGE)


def parent(book, subtitle, part):
    """Keep series and volume from the same catalogue entry, even in a subseries."""
    series = clean(book.get("series") or "")
    seq = book.get("sequence")
    raw = book.get("series_all")
    if isinstance(raw, str) and len(raw) <= 32768:
        try:
            rows = json.loads(raw)
        except (ValueError, RecursionError):
            rows = []
        if isinstance(rows, list):
            for row in rows:
                if not isinstance(row, list) or len(row) != 3 or not isinstance(row[1], str):
                    continue
                name = clean(row[1])
                if name and (not series or series.casefold() == name.casefold()):
                    series, seq = name, row[2] or seq
                    break

    hint = VOLUME.fullmatch(subtitle)
    if hint and (not series or hint[1].casefold() == series.casefold()):
        series = series or hint[1]
        seq = seq or hint[2]
    number = re.fullmatch(r"(\d{1,4})(?:\.(\d{1,2}))?", str(seq or "").strip())
    if not series or not number or (number[2] and int(number[2]) != part):
        return None
    return series, int(number[1])


def grouped(book):
    """Return a metadata-only copy. Never use filenames, track counts or release text."""
    title = book.get("title") or ""
    subtitle = book.get("subtitle") or ""
    labels = (title, subtitle, book.get("series") or "", book.get("publisher") or "")
    if not all(isinstance(s, str) and len(s) < 1024 for s in labels) or not any(map(LABEL.search, labels)):
        return book
    matches = list(PART.finditer(title)) + list(PART.finditer(subtitle))
    if len(matches) != 1:
        return book
    match = matches[0]
    part = int(match["part"] or match["number"])
    total = int(match["total"] or match["count"] or 0)
    if not part or (total and (total < 2 or part > total)):
        return book
    if not total and (match["total"] or match["count"] or part > 9):
        return book
    base = clean(PART.sub("", title))
    if not base or "#" in base:
        return book
    if book.get("series") == f"{base} (GraphicAudio)" and book.get("sequence") == str(part):
        return book  # Already grouped by title, with part as the whole number.
    source = parent(book, clean(PART.sub("", subtitle)), part)
    if source:
        name, volume = source
        # 3.01 ... 3.10 remain distinct in clients that compare floating-point numbers.
        sequence = f"{volume}.{part:02d}" if total >= 10 else f"{volume}.{part}"
    else:
        name, sequence = base, str(part)
    if "#" in name:
        return book
    return dict(book, series=f"{name} (GraphicAudio)", sequence=sequence)
