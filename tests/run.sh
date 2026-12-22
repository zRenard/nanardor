#!/usr/bin/env bash
# Lance les tests dans un environnement jetable, distinct de celui du développement :
# la base locale et ses votes ne sont jamais touchés.
set -euo pipefail
cd "$(dirname "$0")/.."
export WEB_PORT=8190 FAKE_DISCORD_PORT=8191
compose=(podman compose -p nanardi-vote-test)
trap '"${compose[@]}" down -v >/dev/null 2>&1' EXIT
"${compose[@]}" up -d --build >/dev/null
for _ in $(seq 60); do
    [ "$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$WEB_PORT/")" = 200 ] && break
    sleep 2
done
BASE_URL="http://localhost:$WEB_PORT" node --test tests/e2e.mjs
