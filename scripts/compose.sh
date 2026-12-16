#!/bin/sh
# Runs a Compose command with whichever of Podman or Docker is running.
for engine in podman docker; do
  if "$engine" info >/dev/null 2>&1; then
    exec "$engine" compose "$@"
  fi
done
echo "Neither Podman nor Docker is running. Start one of them and try again." >&2
exit 1
