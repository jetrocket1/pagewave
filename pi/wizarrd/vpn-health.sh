#!/bin/sh
# Run on the Docker host as a user already managing these two containers.
set -eu
test "$#" = 2
state=$(docker inspect --format '{{if not .State.Running}}offline{{else if .State.Health}}{{.State.Health.Status}}{{else}}unknown{{end}}' "$1" 2>/dev/null || echo unknown)
case "$state" in healthy|unhealthy|starting|offline|unknown) ;; *) exit 1 ;; esac
docker exec "$2" python -c '
import os, pathlib, sys
os.umask(0o077)
folder = pathlib.Path("/data/pagewave-search")
folder.mkdir(exist_ok=True)
target = folder / "vpn.tmp"
target.write_text(sys.argv[1])
target.replace(folder / "vpn")
' "$state"
