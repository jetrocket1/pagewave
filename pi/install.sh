#!/bin/sh
# Run as the normal Pi user, from the extracted release.
set -eu
umask 077
cd "$(dirname "$0")"
test "$(id -u)" != 0 || { echo 'Run as your normal Pi user, without sudo.'; exit 1; }
addr=$1
port=46328
name=pagewave-companion.service
config="$HOME/.config/systemd/user"
root="$HOME/.local/share/pagewave-companion"
unit="$config/$name"
if [ -f "$unit" ] && ! grep -q '^# Pagewave Companion managed unit$' "$unit"; then
    echo 'An unrelated service already uses this name. Nothing changed.'
    exit 1
fi
cidr=$(ip -o -4 addr show | awk -v addr="$addr" 'split($4,a,"/") && a[1]==addr {print $4;exit}')
[ -n "$cidr" ] || { echo 'Expected an IPv4 address assigned to this Pi.'; exit 1; }
systemctl --user show-environment >/dev/null
/usr/bin/python3 -B - "$cidr" "$port" <<'PY'
import ipaddress, json, socket, sys, urllib.request
if sys.version_info < (3,9):
    sys.exit("Python 3.9 or newer is required.")
import pagewave
net = ipaddress.ip_interface(sys.argv[1])
if not any(net.network.subnet_of(ipaddress.ip_network(c)) for c in ("10.0.0.0/8","172.16.0.0/12","192.168.0.0/16")):
    sys.exit("Expected a private home LAN.")
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
with opener.open('http://127.0.0.1:13378/status',timeout=6) as res:
    if not json.load(res).get("isInit"):
        sys.exit("Audiobookshelf is not initialised.")
with socket.socket() as sock:
    sock.settimeout(2)
    if not sock.connect_ex((str(net.ip),int(sys.argv[2]))):
        with opener.open("http://%s:%s/health"%(net.ip,sys.argv[2]),timeout=4) as res:
            if not json.load(res).get("pagewave"):
                sys.exit("Port already in use.")
for asset in (*pagewave.FILES, "tv.html"):
    assert (pagewave.ASSETS/asset).stat().st_size > 0
print("Ready to install Pagewave",pagewave.VERSION)
PY
mkdir -p "$config" "$root"
target=$(mktemp -d "$root/12.2.0-XXXXXXXX")
cp -R app companion.js companion.css login.html pagewave.py circle.py circle.js circle.css missing.py extra_source.py missing.js "$target/"
if [ -f "$unit" ]; then cp "$unit" "$target/previous.service"; fi
cat > "$target/service" <<EOF
# Pagewave Companion managed unit
[Unit]
Description=Pagewave Companion for Audiobookshelf
StartLimitIntervalSec=0

[Service]
WorkingDirectory=$target
ExecStart=/usr/bin/python3 -B pagewave.py --bind $cidr --port $port
Restart=on-failure
RestartSec=10
NoNewPrivileges=yes
UMask=0077
LimitCORE=0

[Install]
WantedBy=default.target
EOF
install -m 600 "$target/service" "$unit"
systemctl --user daemon-reload
systemctl --user enable "$name"
systemctl --user restart "$name"
if ! /usr/bin/python3 -B - "$addr" "$port" <<'PY'
import sys, time, json, http.client
for _ in range(10):
    try:
        c=http.client.HTTPConnection(sys.argv[1],int(sys.argv[2]),timeout=2)
        c.request("GET","/health")
        if json.load(c.getresponse()).get("pagewave")=="12.2.0":
            print("Pagewave ready at http://%s:%s/" % tuple(sys.argv[1:]))
            sys.exit(0)
    except Exception:
        pass
    time.sleep(1)
sys.exit("Pagewave did not start.")
PY
then
    if [ -f "$target/previous.service" ]; then
        install -m 600 "$target/previous.service" "$unit"
        systemctl --user daemon-reload
        systemctl --user restart "$name"
    else
        systemctl --user disable --now "$name"
    fi
    exit 1
fi
if [ "$(loginctl show-user "$(id -un)" -p Linger --value)" != yes ]; then
    loginctl --no-ask-password enable-linger "$(id -un)" || {
        echo 'To keep Pagewave running after SSH logout, run on the Pi:'
        echo "sudo loginctl enable-linger $(id -un)"
        exit 2
    }
fi
echo 'Pagewave Companion is enabled at boot.'
