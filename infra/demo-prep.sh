#!/bin/sh
# Prepares a clean take for the demo video: customer B's cluster back on the faulty payments release,
# a fresh work order from company A, and no leftover delegation for the sub-agent.
# Then: `pnpm demo:up` (terminal 1), `sh demo/holmes/holmes.sh` (terminal 2), `pnpm sub-agent` (terminal 3).
set -e
here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$here/.." && pwd)
sh "$here/kind/up.sh"
rm -f "$repo/.data/delegations/current-payments-watcher.json"
cd "$repo" && pnpm --filter @mandate-gate/issuer wo issue --hours 8 --sponsor | grep -E "work order|current"
echo
echo "Ready. The payments pool runs dry about a minute after the restart above: start recording after that."
