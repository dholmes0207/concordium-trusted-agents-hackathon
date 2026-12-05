#!/bin/sh
# Builds the bond contract as a verifiable build (Docker; the source archive goes to dist/ and must be published at
# the embedded link) and the test-only registry stand-in into contracts/dist/. Then: (cd mgate-bond && cargo test).
set -e
cd "$(dirname "$0")"
mkdir -p dist
LINK="https://raw.githubusercontent.com/dholmes0207/concordium-trusted-agents-hackathon/main/contracts/dist/mgate-bond-0.1.0.tar"
(cd mgate-bond && cargo concordium build --verifiable --source-link "$LINK" --out ../dist/mgate_bond.wasm.v1 --schema-json-out ../dist)
mv dist/mgate_bond.wasm.v1.tar dist/mgate-bond-0.1.0.tar
(cd mock-registry && cargo concordium build --out ../dist/mock_registry.wasm.v1)
