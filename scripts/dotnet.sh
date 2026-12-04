#!/usr/bin/env bash
# Run any dotnet command in the .NET 8 SDK container, as the current user,
# with a shared NuGet cache. The repo root is mounted at the same path as on
# the host, and the container starts in the current directory.
#
#   scripts/dotnet.sh build app/backend/CareBridge.sln
#   scripts/dotnet.sh -p 5101:5101 run --project app/backend/CareBridgeApi --urls http://0.0.0.0:5101
#
# Options (before the dotnet arguments):
#   -p host:container   publish a port (repeatable)
#   -e KEY=VALUE        pass an environment variable (repeatable)
#   --name NAME         container name (handy to `docker stop NAME` later)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMAGE="${DOTNET_SDK_IMAGE:-mcr.microsoft.com/dotnet/sdk:8.0}"
NUGET_CACHE="${RELAIS_NUGET_CACHE:-$HOME/.cache/relais-nuget}"

extra=()
while [ $# -gt 0 ]; do
  case "$1" in
    -p) extra+=(-p "$2"); shift 2 ;;
    -e) extra+=(-e "$2"); shift 2 ;;
    --name) extra+=(--name "$2"); shift 2 ;;
    --) shift; break ;;
    *) break ;;
  esac
done
[ $# -gt 0 ] || { sed -n '2,12p' "$0"; exit 2; }

case "$PWD/" in
  "$ROOT"/*) workdir="$PWD" ;;
  *) workdir="$ROOT" ;;
esac

tty=()
if [ -t 0 ]; then tty+=(-i); fi
if [ -t 1 ]; then tty+=(-t); fi

uid="$(id -u)"; gid="$(id -g)"
mkdir -p "$NUGET_CACHE"
# The .NET CLI's named mutexes fail for a UID that has no /etc/passwd entry,
# so give the container a minimal passwd/group that knows the current user.
ident="${RELAIS_DOTNET_IDENT:-$HOME/.cache/relais-dotnet-ident}"
mkdir -p "$ident"
printf 'root:x:0:0:root:/root:/bin/sh\nrelais:x:%s:%s:relais:/tmp:/bin/sh\n' "$uid" "$gid" > "$ident/passwd"
printf 'root:x:0:\nrelais:x:%s:\n' "$gid" > "$ident/group"

exec docker run --rm "${tty[@]+"${tty[@]}"}" \
  --user "$uid:$gid" \
  -v "$ident/passwd:/etc/passwd:ro" -v "$ident/group:/etc/group:ro" \
  -e HOME=/tmp -e DOTNET_CLI_HOME=/tmp -e NUGET_PACKAGES=/nuget \
  -e DOTNET_NOLOGO=1 -e DOTNET_CLI_TELEMETRY_OPTOUT=1 -e DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1 \
  "${extra[@]+"${extra[@]}"}" \
  -v "$NUGET_CACHE:/nuget" \
  -v "$ROOT:$ROOT" \
  -w "$workdir" \
  "$IMAGE" dotnet "$@"
