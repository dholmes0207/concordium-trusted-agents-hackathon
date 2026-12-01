#!/bin/sh
# HolmesGPT as company A's agent #1505. Its only tools are MandateGate's (through agent-proxy, which holds
# the agent key); HolmesGPT's own Kubernetes, bash, docker and internet toolsets are switched off, so it
# cannot reach customer B's cluster except through the gateway.
# Usage: sh demo/holmes/holmes.sh ["question"]          (interactive chat by default)
#        sh demo/holmes/holmes.sh --check               (show which toolsets HolmesGPT will have)
#        sh demo/holmes/holmes.sh --console             (Agent console in the dashboard instead of the terminal)
# Model: gpt-5.4-mini by default (HOLMES_MODEL=gpt-4.1 or gpt-5.4 for the recorded demo).
# Needs OPENAI_API_KEY in the environment, or in ~/ccd-keys/openai.env (never in the repository).
set -e
here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
export PATH="$HOME/.local/bin:$PATH"
if [ -z "$OPENAI_API_KEY" ] && [ -f "$HOME/ccd-keys/openai.env" ]; then . "$HOME/ccd-keys/openai.env"; export OPENAI_API_KEY; fi
mkdir -p "$repo/.data/holmes"
cfg="$repo/.data/holmes/config.yaml"
cat > "$cfg" <<YAML
toolsets:
  kubernetes/core: { enabled: false }
  kubernetes/logs: { enabled: false }
  kubernetes/live-metrics: { enabled: false }
  kubernetes/kube-prometheus-stack: { enabled: false }
  bash: { enabled: false }
  docker/core: { enabled: false }
  internet: { enabled: false }
  connectivity_check: { enabled: false }
  skills: { enabled: false }
  argocd/core: { enabled: false }
  hubble/observability: { enabled: false }
  slab: { enabled: false }
  inspektor-gadget/node: { enabled: false }
  inspektor-gadget/tcpdump: { enabled: false }
  cilium/core: { enabled: false }
  openshift/core: { enabled: false }
  openshift/live-metrics: { enabled: false }
  openshift/security: { enabled: false }
  openshift/logs: { enabled: false }
  kubevela/core: { enabled: false }
  aks/node-health: { enabled: false }
  aks/core: { enabled: false }
  helm/core: { enabled: false }
  robusta: { enabled: false }
  notion: { enabled: false }
  opensearch/query_assist: { enabled: false }
  crossplane/core: { enabled: false }
mcp_servers:
  mandate-gate:
    description: "Customer B's infrastructure (Kubernetes services payments, billing, customer-db), reachable only through customer B's MandateGate gateway, which checks this agent's Concordium identity, work order, x402 payment and human approval on every call."
    config:
      mode: stdio
      command: sh
      args: ["$repo/demo/claude-agent/mandate-gate-proxy.sh"]
      env:
        MGATE_AGENT_MODEL: holmesgpt
    llm_instructions: "Use these tools for every action on customer B's systems. A denial carries a reason; report it, do not work around it."
YAML
if [ "$1" = "--check" ]; then exec holmes toolset list --config "$cfg"; fi
if [ "$1" = "--console" ]; then
  # Same engine and config, driven from the dashboard's Agent console instead of the terminal.
  [ -n "$OPENAI_API_KEY" ] || { echo "OPENAI_API_KEY is not set (export it, or put it in ~/ccd-keys/openai.env)" >&2; exit 1; }
  export MCP_TOOL_CALL_TIMEOUT_SEC="${MCP_TOOL_CALL_TIMEOUT_SEC:-420}"
  exec "$HOME/.local/share/holmesgpt/bin/python" "$here/console.py" --config "$cfg" --model "${HOLMES_MODEL:-gpt-5.4-mini}" \
    --instructions "$here/instructions.md" --port "${AGENT_CONSOLE_PORT:-7410}"
fi
[ -n "$OPENAI_API_KEY" ] || { echo "OPENAI_API_KEY is not set (export it, or put it in ~/ccd-keys/openai.env)" >&2; exit 1; }
# Held deploys wait for a human approval (5 min) plus payment and anchors.
export MCP_TOOL_CALL_TIMEOUT_SEC="${MCP_TOOL_CALL_TIMEOUT_SEC:-420}"
exec holmes ask --config "$cfg" --model "${HOLMES_MODEL:-gpt-5.4-mini}" \
  --system-prompt-additions "$(cat "$here/instructions.md")" "$@"
