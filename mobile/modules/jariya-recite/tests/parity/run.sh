#!/usr/bin/env bash
# Compiles ios/Core with this folder's main.swift in a Linux Swift container and runs the parity test.
# label=disable lets the container read the bind mount under SELinux without relabelling the repo.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
podman run --rm --security-opt label=disable -v "$REPO":/w -w /w docker.io/library/swift:6.1 \
  sh -c 'swiftc -O ios/Core/*.swift tests/parity/main.swift -o /tmp/p && /tmp/p'
