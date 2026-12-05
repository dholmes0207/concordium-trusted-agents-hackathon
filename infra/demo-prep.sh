#!/bin/sh
# Prepares a clean take for the demo video: customer B's cluster back on the faulty payments release,
# a fresh work order from company A, and no leftover delegation for the sub-agent.
# Then: `pnpm demo:up` (terminal 1), `sh demo/holmes/holmes.sh` (terminal 2), `pnpm sub-agent` (terminal 3).
set -e
here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$here/.." && pwd)
sh "$here/kind/up.sh"
rm -f "$repo/.data/delegations/current-payments-watcher.json"
# The new work order comes with a performance bond from company A (BOND_CCD, default 5; BOND_SLASH_CCD per failed
# deploy, default 0.5), posted in the bond contract named in .data/bond.json.
# APPROVER_NAME="First Last" (as on the approver's identity): only that engineer may approve deploys (ID App or wallet).
if [ -n "${APPROVER_NAME:-}" ]; then
  cd "$repo" && pnpm --filter @mandate-gate/issuer wo issue --hours 8 --sponsor --approver-name "$APPROVER_NAME" --bond "${BOND_CCD:-5}" --slash "${BOND_SLASH_CCD:-0.5}" | grep -E "work order|current|approver|bond|posted"
else
  cd "$repo" && pnpm --filter @mandate-gate/issuer wo issue --hours 8 --sponsor --bond "${BOND_CCD:-5}" --slash "${BOND_SLASH_CCD:-0.5}" | grep -E "work order|current|bond|posted"
fi
echo
echo "Ready. The payments pool runs dry about a minute after the restart above: start recording after that."
