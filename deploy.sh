#!/usr/bin/env bash
# Wrapper: see deploy/deploy.sh and docs/03-deploy.md §4.
exec "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/deploy/deploy.sh" "$@"
