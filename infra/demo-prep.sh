#!/bin/sh
# Prepares a clean take for the demo video: customer B's cluster back on the faulty payments release,
# a fresh work order from company A, and no leftover delegation for the sub-agent.
# Then: `pnpm demo:up` (terminal 1), `sh demo/holmes/holmes.sh` (terminal 2), `pnpm sub-agent` (terminal 3).
set -e
here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$here/.." && pwd)
sh "$here/kind/up.sh"
rm -f "$repo/.data/delegations/current-payments-watcher.json"
# APPROVER_NAME="First Last" (as on the approver's identity): only that engineer may approve deploys (ID App or wallet).
if [ -n "${APPROVER_NAME:-}" ]; then
  cd "$repo" && pnpm --filter @mandate-gate/issuer wo issue --hours 8 --sponsor --approver-name "$APPROVER_NAME" | grep -E "work order|current|approver"
else
  cd "$repo" && pnpm --filter @mandate-gate/issuer wo issue --hours 8 --sponsor | grep -E "work order|current"
fi
echo
echo "Ready. The payments pool runs dry about a minute after the restart above: start recording after that."
