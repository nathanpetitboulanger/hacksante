#!/usr/bin/env bash
# Wrapper: see deploy/deploy.sh and docs/deploy.md.
exec "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/deploy/deploy.sh" "$@"
