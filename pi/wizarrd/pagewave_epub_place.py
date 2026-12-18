"""One-shot host helper. Runs as the library owner, never inside the web service."""
import hashlib
import hmac
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import sys
import time
import uuid

LIMIT = 64 * 1024 * 1024
AUDIO = {'.m4b', '.mp3', '.m4a', '.aac', '.ogg', '.opus', '.flac', '.wav', '.wma', '.mp4'}
DIR = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW


def open_dir(root, relative):
    parts = PurePosixPath(relative).parts
    if not parts or any(x in ('..', '/', '//') or '/' in x or '\\' in x for x in parts):
        raise ValueError('Invalid destination')
    fd = os.open(root, DIR)
    try:
        for part in parts:
            child = os.open(part, DIR, dir_fd=fd)
            os.close(fd)
            fd = child
        return fd
    except BaseException:
        os.close(fd)
        raise


def inspect_folder(folder, expected):
    seen = set()
    for name in os.listdir(folder):
        info = os.stat(name, dir_fd=folder, follow_symlinks=False)
        ext = Path(name).suffix.lower()
        if stat.S_ISLNK(info.st_mode) or ext in {'.epub', '.mobi', '.azw3', '.pdf'}:
            return False
        if ext in AUDIO and stat.S_ISREG(info.st_mode):
            seen.add((name, info.st_size))
    return bool(seen) and seen == {tuple(entry) for entry in expected}


def place(root, stage, token, plan):
    if not re.fullmatch('[0-9a-f]{32}', token) or plan['token'] != token:
        raise ValueError('Invalid staging ticket')
    if abs(time.time() - plan['when']) > 90:
        return 'expired'
    folder = open_dir(root, plan['folder'])
    tmp = '.pagewave-' + uuid.uuid4().hex + '.tmp'
    created = False
    try:
        if not inspect_folder(folder, plan['audio']):
            return 'conflict'
        src = os.open(stage / (token+'.epub'), os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(src, 'rb') as stream:
            info = os.fstat(src)
            if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= LIMIT:
                return 'changed'
            data = stream.read(LIMIT+1)
        if len(data) != info.st_size or hashlib.sha256(data).hexdigest() != plan['sha']:
            return 'changed'
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=folder)
        created = True
        with os.fdopen(fd, 'wb') as output:
            output.write(data)
            output.flush()
            os.fsync(output.fileno())
        if not inspect_folder(folder, plan['audio']):
            return 'conflict'
        # Creating a hard link is atomic and fails if anything already owns the name.
        os.link(tmp, 'Pagewave.epub', src_dir_fd=folder, dst_dir_fd=folder, follow_symlinks=False)
        os.fsync(folder)
        return 'imported'
    finally:
        if created:
            os.unlink(tmp, dir_fd=folder)
        os.close(folder)


def drain(root, stage, secret):
    for item in (stage/'requests').glob('*.request'):
        token = item.stem
        if not re.fullmatch('[0-9a-f]{32}', token):
            continue
        claimed = item.with_suffix('.working')
        try:
            item.rename(claimed)
        except FileNotFoundError:
            continue
        result = 'blocked'
        try:
            if not claimed.is_symlink() and claimed.stat().st_size < 100000:
                mac, raw = claimed.read_bytes().split(b'\n', 1)
                if hmac.compare_digest(hmac.digest(secret, b'place\0'+raw, 'sha256').hex().encode(), mac):
                    result = place(root, stage, token, json.loads(raw))
        except FileExistsError:
            result = 'conflict'
        except (OSError, ValueError, TypeError, KeyError):
            pass
        claimed.unlink()
        out = stage/(token+'.result')
        part = out.with_suffix('.new')
        with part.open('x') as f:
            f.write(result)
        part.replace(out)


if __name__ == '__main__':
    os.umask(0o077)
    secret = bytes.fromhex(Path(sys.argv[3]).read_text().strip())
    if len(secret) != 32:
        raise ValueError('Invalid pairing configuration')
    drain(Path(sys.argv[1]), Path(sys.argv[2]), secret)
