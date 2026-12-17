#!/bin/sh
# Gets the latest code and runs it. If the build fails, the old version keeps running.
set -eu
cd "$(dirname "$0")"

git pull --ff-only
docker compose build --pull
docker compose up --detach --wait --remove-orphans
docker image prune --force
