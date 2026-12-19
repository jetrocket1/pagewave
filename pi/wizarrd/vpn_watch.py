"""Opt-in Pagewave host timer. No listening socket or remote control interface."""
import argparse
import base64
import ipaddress
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlsplit

VPN = 'pagewave-vpn'
JACKETT = 'pagewave-jackett'
CLIENT = 'pagewave-qbit'
PEERS = (JACKETT, 'pagewave-prowlarr', CLIENT)
HOME = Path.home()
ROOT = HOME / '.local/share/pagewave-vpn-watch'
PROFILE = HOME / '.local/share/pagewave-downloads/proton/wireguard/wg0.conf'
STATE = ROOT / 'monitor.json'
BACKUP = ROOT / 'previous.conf'
INTERVAL = 600
HOLD = 3600
SAMPLES = 3
SERVER = r'[A-Z]{2}(?:-[A-Z0-9]{1,6})?#[0-9]{1,6}'


def require(ok):
    if not ok:
        raise RuntimeError('Check the supported VPN configuration')


def run(*cmd, stdin=None, timeout=20):
    p = subprocess.run(cmd, input=stdin, capture_output=True, text=True, timeout=timeout)
    require(p.returncode == 0)
    return p.stdout.strip()


def inspect(name):
    return json.loads(run('docker', 'inspect', name))[0]


def put(path, data):
    require(not path.is_symlink())
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        os.fchmod(f.fileno(), 0o600)
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, path)


def profile():
    require(PROFILE.resolve() == PROFILE and PROFILE.is_file())
    st = PROFILE.stat()
    require(st.st_uid == os.getuid() and not st.st_mode & 0o077)
    return PROFILE.read_bytes()


def peer(data):
    ips = re.findall(rb'(?m)^Endpoint\s*=\s*([0-9.]+):51820[ \t]*\r?$', data)
    keys = re.findall(rb'(?m)^PublicKey\s*=\s*(\S+)[ \t]*\r?$', data)
    require(len(ips) == len(keys) == 1 and data.count(b'[Peer]') == 1)
    return ips[0].decode(), keys[0].decode()


def replace_peer(data, ip, key):
    require(ipaddress.IPv4Address(ip).is_global and len(base64.b64decode(key, validate=True)) == 32)
    changed = re.sub(rb'(?m)^(Endpoint[ \t]*=[ \t]*)[0-9.]+:', lambda m: m[1]+ip.encode()+b':', data)
    changed = re.sub(rb'(?m)^(PublicKey[ \t]*=[ \t]*)\S+', lambda m: m[1]+key.encode(), changed)
    require(peer(changed) == (ip, key))
    return changed


def servers():
    rows = json.loads(run('docker', 'exec', VPN, '/gluetun-entrypoint',
                          'format-servers', '-protonvpn', '-format', 'json'))
    return [r for r in rows if r.get('vpn') == 'wireguard' and r.get('port_forward')
            and r.get('wgpubkey') and not r.get('secure_core') and not r.get('free')
            and re.fullmatch(SERVER, r.get('server_name', ''))]


def identify(data, rows):
    ip, key = peer(data)
    matches = [r for r in rows if key == r['wgpubkey'] and ip in r['ips']]
    require(len(matches) == 1)
    return matches[0]['server_name']


def alternative(data, rows, previous):
    old_ip, old_key = peer(data)
    # Prefer another local region. A DNS response may only select an address
    # already in the installed Proton catalogue with its matching public key.
    candidates = [s for s in rows if s['wgpubkey'] != old_key and
                  s['country'] in ('United Kingdom', 'Netherlands') and old_ip not in s['ips']]
    import random
    random.SystemRandom().shuffle(candidates)
    candidates.sort(key=lambda s: (s['server_name'] == previous,
                                  s['country'] != 'United Kingdom',
                                  any(ip.split('.')[:3] == old_ip.split('.')[:3] for ip in s['ips'])))
    for s in candidates[:5]:
        try:
            ip = socket.gethostbyname(s['hostname'])
        except OSError:
            continue
        if ip in s['ips']:
            return replace_peer(data, ip, s['wgpubkey']), s['server_name']
    raise RuntimeError('No verified alternative')


def layout(require_running=True):
    vpn = inspect(VPN)
    env = dict(v.split('=', 1) for v in vpn['Config']['Env'] if '=' in v)
    require(vpn['Config']['Image'].startswith('qmcgaw/gluetun@sha256:'))
    require(env.get('VPN_SERVICE_PROVIDER') == 'custom' and env.get('VPN_TYPE') == 'wireguard')
    require(env.get('FIREWALL_ENABLED_DISABLING_IT_SHOOTS_YOU_IN_YOUR_FOOT') == 'on')
    require(any(m['Destination'] == '/gluetun' and m['Source'] == str(PROFILE.parent.parent)
                for m in vpn['Mounts']))
    for name in PEERS:
        c = inspect(name)
        require(c['HostConfig']['NetworkMode'] == 'container:' + vpn['Id'])
        if require_running:
            require(c['State']['Running'])
    return vpn


def verify_only_peers():
    ident = inspect(VPN)['Id']
    ids = run('docker', 'ps', '-q').split()
    require(ids)
    services = json.loads(run('docker', 'inspect', *ids))
    linked = {s['Name'].strip('/') for s in services
              if s['HostConfig']['NetworkMode'] == 'container:' + ident}
    require(linked == set(PEERS))


def protected(cfg):
    rules = run('docker', 'exec', VPN, 'iptables', '-S').splitlines()
    require(all('-P '+chain+' DROP' in rules for chain in ('INPUT', 'FORWARD', 'OUTPUT')))
    return (any(peer(cfg)[0] in line for line in rules) and any('tun0' in line for line in rules)
            and 'dev tun0' in run('docker', 'exec', VPN, 'ip', 'route', 'get', '1.1.1.1'))


# Credentials remain inside Wizarrd. Only booleans leave the process.
INSIDE = """
from abw import config
import json, sqlite3, sys
c = sqlite3.connect(config.DB_PATH.resolve().as_uri()+'?mode=ro', uri=True)
c.row_factory = sqlite3.Row
config.reload(c)
if sys.argv[1] == 'idle':
    from abw import torrent
    client = torrent.Qbit()
    rows = client.http.get('/api/v2/torrents/info', timeout=5).raise_for_status().json()
    client.http.close()
    idle = all(t['state'] in ('stoppedUP','stoppedDL','pausedUP','pausedDL')
               and not t['dlspeed'] and not t['upspeed'] for t in rows)
    busy = c.execute("SELECT 1 FROM download WHERE state IN ('queued','downloading','arrived','importing') LIMIT 1").fetchone()
    print(json.dumps(idle and busy is None))
else:
    from abw import pagewave_approvals as a
    rows = a.allowances(force=True)
    print(json.dumps(len(rows)==1 and rows[0].get('source')=='AudioBook Bay via Jackett'
         and rows[0].get('availability')=='ready' and rows[0].get('status')!='unknown'
         and not a.blocked(rows[0])))
"""


def check(action):
    output = run('docker', 'exec', '-i', '-e', 'PAGEWAVE_MAINTENANCE=0', 'pagewave-wizarrd',
                 'python', '-B', '-', action, stdin=INSIDE, timeout=30)
    return json.loads(output) is True


def site_url():
    mounts = inspect(JACKETT)['Mounts']
    path = Path(next(m['Source'] for m in mounts if m['Destination'] == '/config'))
    files = list(path.rglob('audiobookbay.json'))
    require(len(files) == 1 and files[0].resolve().is_relative_to(path))
    data = json.loads(files[0].read_bytes())
    site = urlsplit(next(k['value'] for k in data if k.get('id') == 'sitelink'))
    require(site.scheme == 'https' and site.port in (None, 443) and
            re.fullmatch(r'(?:www\.)?audiobookbay\.[a-z]{2,10}', site.hostname or ''))
    return 'https://' + site.hostname + '/'


def probe(url):
    # No redirects, cookies, searches or proxying through the host.
    p = subprocess.run(['docker','exec',JACKETT,'curl','-q','-4','-sS','--proto','=https',
                        '--connect-timeout','24','--max-time','28','-o','/dev/null',
                        '-w','%{http_code}',url], capture_output=True, text=True, timeout=35)
    if p.returncode == 0:
        return 'ok' if p.stdout.startswith(('2','3')) else 'http'
    if p.stdout == '000' and (p.returncode in (7,28) or
            (p.returncode in (35,56) and 'reset by peer' in p.stderr.lower())):
        return 'network'
    return 'unknown'


def site_sample():
    if not check('allowed'):
        return 'paused'
    result = probe(site_url())
    if result == 'ok':
        return 'ok'
    if result == 'network' and probe('https://protonvpn.com/') == 'ok':
        return 'site'
    return 'inconclusive'


def observe(state, now, site):
    vpn = layout()
    if not vpn['State']['Running']:
        return 'offline'
    health = vpn['State']['Health']['Status']
    if health == 'starting':
        return 'starting'
    if health == 'unhealthy':
        return 'tunnel'
    require(health == 'healthy')
    if not protected(profile()):
        return 'route'
    if not site:
        return 'ok'
    if state.get('kind') == 'site' and state.get('failures',0) >= SAMPLES and now < state.get('nextProbe',0):
        return 'deferred'
    if state.get('kind') == 'site' or now >= state.get('nextProbe', 0):
        state['nextProbe'] = now + INTERVAL
        return site_sample()
    return state.get('siteStatus', 'ok')


def decision(state, result, now):
    """Require three independent samples and cap even failed attempts."""
    previous = state.get('sampled', 0)
    if result in ('ok', 'paused', 'inconclusive'):
        state['siteStatus'] = result
    if result not in ('site', 'tunnel'):
        state.update(kind='', failures=0, sampled=now)
        return result
    if result != state.get('kind') or not 0 <= now-previous <= 300:
        state.update(kind=result, failures=0)
    elif now-previous < 45:
        return 'confirming'
    state.update(sampled=now, failures=min(SAMPLES, state['failures']+1))
    if state['failures'] < SAMPLES:
        return 'confirming'
    attempts = [t for t in state.get('attempts', []) if now-t < 86400]
    if len(attempts) >= 2 or any(now-t < HOLD for t in attempts):
        return 'hold'
    return 'switch'


PUBLISH = """
import json, os, pathlib, sys, tempfile
os.umask(0o077)
folder = pathlib.Path('/data/pagewave-search')
folder.mkdir(exist_ok=True)
with tempfile.NamedTemporaryFile(dir=folder, delete=False, mode='w') as f:
    json.dump(json.load(sys.stdin), f)
os.replace(f.name, folder/'monitor.json')
"""


def publish(state, status):
    state.update(status=status, updated=int(time.time()))
    put(STATE, json.dumps(state).encode())
    report = {k:state[k] for k in ('server', 'updated', 'status', 'last', 'from', 'at', 'site',
                                   'kind', 'failures') if k in state}
    run('docker','exec','-i','pagewave-wizarrd','python','-B','-c',PUBLISH,stdin=json.dumps(report))


def stop_peers():
    run('docker','stop','--time','25',*PEERS,timeout=100)
    require(all(not inspect(n)['State']['Running'] for n in PEERS))


def connect(cfg, site):
    stop_peers()
    put(PROFILE, cfg)
    run('docker','restart','--time','20',VPN,timeout=50)
    for _ in range(35):
        if inspect(VPN)['State']['Health']['Status'] == 'healthy':
            require(protected(cfg) and profile() == cfg)
            break
        time.sleep(2)
    else:
        raise RuntimeError('Unhealthy tunnel')
    # Bring up only the probe client until the candidate has been verified.
    run('docker','start',JACKETT)
    require(inspect(JACKETT)['HostConfig']['NetworkMode'] == 'container:'+inspect(VPN)['Id'])
    if site is not None:
        require(probe('https://protonvpn.com/') == 'ok')
    if site:
        require(probe(site_url()) == 'ok')
    require(protected(cfg))
    run('docker','start','pagewave-prowlarr',CLIENT)
    layout()
    for _ in range(10):
        try:
            check('idle')  # Connectivity only. New work must never trigger rollback.
            return
        except Exception:
            time.sleep(2)
    # Clients might still be starting. Never pull down a verified route because
    # a client is not yet accepting requests.


def restore(state):
    backup = BACKUP.read_bytes()
    require(peer(backup)[0] == state['oldEndpoint'] and not BACKUP.is_symlink())
    connect(backup, None)
    state.update(server=state['from'], last='restored', pending=False, failures=0, kind='')
    publish(state,'restored')


def switch(state, now):
    if not check('idle'):
        publish(state,'busy')
        return
    old = profile()
    peers = servers()
    current = identify(old, peers)
    new, target = alternative(old, peers, state.get('from'))
    layout()
    verify_only_peers()
    site = state['kind'] == 'site'
    if site and (not protected(old) or not check('allowed')):
        publish(state,'paused')
        return
    if not site and inspect(VPN)['State']['Health']['Status'] != 'unhealthy':
        state.update(kind='', failures=0)
        publish(state,'ok')
        return
    if not check('idle'):
        publish(state,'busy')
        return
    require(profile() == old)
    put(BACKUP, old)
    require(BACKUP.read_bytes() == old)
    state.update(pending=True, oldEndpoint=peer(old)[0], candidate=peer(new)[0], at=now)
    state['from'] = current
    state['attempts'] = [t for t in state.get('attempts', []) if now-t < 86400]+[now]
    state.pop('last', None)
    publish(state,'switching')
    # Advertise the hold before the final check to close the window for a
    # concurrent Pagewave approval. Do not interrupt a newly started transfer.
    try:
        idle = check('idle')
    except Exception:
        state['pending'] = False
        raise
    if not idle:
        state['pending'] = False
        state['attempts'].pop()
        publish(state,'busy')
        return
    try:
        connect(new, site)
    except Exception:
        restore(state)
        return
    state.update(pending=False, server=target, last='switched', kind='', failures=0,
                 siteStatus='ok', nextProbe=now+INTERVAL)
    publish(state,'ok')


def tick(site, dry=False):
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    state['site'] = site
    if dry:
        cfg = profile()
        peers = servers()
        current = identify(cfg, peers)
        _, other = alternative(cfg, peers, None)
        verify_only_peers()
        result = observe({}, int(time.time()), site)
        print('Current', current, 'verified alternative', other, 'status', result, 'idle', check('idle'))
        require(result in ('ok','paused','inconclusive'))
        return
    try:
        if state.get('pending'):
            # Never restart clients automatically if an interrupted change left
            # an uncertain profile or resumed other work.
            layout(require_running=False)
            require(peer(profile())[0] in (state['oldEndpoint'],state['candidate']))
            if inspect(CLIENT)['State']['Running'] and not check('idle'):
                publish(state,'busy')
                return
            if state.get('rollbackTried'):
                publish(state,'manual')
                return
            state['rollbackTried'] = True
            publish(state,'switching')
            restore(state)
            return
        now = int(time.time())
        if not state.get('server') or now-state.get('identified',0) >= 3600:
            if inspect(VPN)['State']['Running']:
                state['server'] = identify(profile(), servers())
                state['identified'] = now
        result = observe(state, now, site)
        if result == 'deferred':
            publish(state,state.get('status','hold'))
            return
        action = decision(state, result, now)
        if action == 'switch':
            state.pop('rollbackTried', None)
            switch(state, now)
        else:
            publish(state,action)
    except Exception:
        state.update(failures=0, kind='')
        publish(state,'manual' if state.get('pending') else 'unknown')
        raise


def install(site):
    # Only install as the signed-in owner. No SSH keys or Docker socket are
    # passed into the service containers.
    tick(site, True)
    unit = HOME/'.config/systemd/user'
    unit.mkdir(parents=True, exist_ok=True)
    service, timer = (unit/('pagewave-vpn-watch.'+suffix) for suffix in ('service','timer'))
    marker = '# Managed by Pagewave VPN monitoring\n'
    for path in (service, timer):
        require(not path.is_symlink() and (not path.exists() or path.read_text().startswith(marker)))
    command = '/usr/bin/python3 -B %h/.local/share/pagewave-vpn-watch/vpn_watch.py'
    if site:
        command += ' --site'
    content = marker + """[Unit]
Description=Pagewave VPN health and recovery

[Service]
Type=oneshot
UMask=0077
NoNewPrivileges=yes
TimeoutStartSec=15min
ExecStart="""+command+'\n'
    schedule = marker + """[Unit]
Description=Check Pagewave VPN once a minute

[Timer]
OnActiveSec=15s
OnUnitInactiveSec=60s
AccuracySec=3s

[Install]
WantedBy=timers.target
"""
    files = {ROOT/'vpn_watch.py':Path(__file__).read_bytes(),service:content.encode(),timer:schedule.encode()}
    prior = {p:p.read_bytes() if p.exists() else None for p in files}
    active = subprocess.run(['systemctl','--user','is-active','--quiet',timer.name]).returncode == 0
    try:
        for path, data in files.items():
            put(path,data)
        run('systemctl','--user','daemon-reload')
        run('systemctl','--user','enable','--now',timer.name)
        run('systemctl','--user','is-active',timer.name)
    except Exception:
        if not active:
            subprocess.run(['systemctl','--user','disable','--now',timer.name],capture_output=True)
        for path, data in prior.items():
            if data is not None:
                put(path,data)
            elif path.exists() and path.read_bytes()==files[path]:
                path.unlink()
        run('systemctl','--user','daemon-reload')
        raise
    print('VPN monitoring installed. Check Search health after the first minute.')


if __name__ == '__main__':
    import fcntl
    parser = argparse.ArgumentParser()
    parser.add_argument('--site',action='store_true',help='Check the configured Jackett site via its tunnel')
    options = parser.add_mutually_exclusive_group()
    options.add_argument('--install',action='store_true',help='Enable the user timer after checks')
    options.add_argument('--check',action='store_true',help='Read-only checks, no failover')
    args = parser.parse_args()
    os.umask(0o077)
    require(os.getuid()!=0)
    ROOT.mkdir(mode=0o700,parents=True,exist_ok=True)
    require(ROOT.resolve()==ROOT and ROOT.stat().st_uid==os.getuid() and not ROOT.stat().st_mode & 0o077)
    with (ROOT/'monitor.lock').open('a') as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            if args.install:
                install(args.site)
            else:
                tick(args.site,args.check)
        except Exception as exc:
            print('VPN monitoring check failed:',type(exc).__name__,file=sys.stderr)
            sys.exit(1)
