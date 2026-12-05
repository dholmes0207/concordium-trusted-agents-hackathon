/**
 * Outcome check and agent stake ("skin in the game").
 *
 * The x402 payment an agent makes for a privileged action is treated as a stake. Some time after the action
 * ran, the gateway checks the result on the customer's own systems through the same ops API:
 *  - the service runs the version that was deployed,
 *  - all replicas are ready (Kubernetes) or the service is running (mock),
 *  - its latest log lines show no errors.
 * The verdict is written to the audit log (and anchored with it). If the action was healthy, the stake goes back
 * to the agent's wallet (a transfer from the gateway's account, memo "MGATE stake refund <request>"); if not,
 * the customer keeps it. This gives the provider a reason to let its agent act carefully, and every customer a
 * verifiable record of how an agent's actions turned out.
 */
export interface OutcomesConfig {
  /** Seconds to wait after the action before checking (default 30). */
  checkAfterSeconds?: number;
  /** Actions that get an outcome check (default ["deploy.prod"]). */
  actions?: string[];
  /** Return the stake to the agent's wallet when the outcome is healthy (default false). */
  refundStake?: boolean;
  /** How many of the latest log lines must be free of errors (default 5). */
  logLines?: number;
}

export interface OutcomeChecks { version: boolean; ready: boolean; logsClean: boolean }
export interface OutcomeVerdict { healthy: boolean; checks: OutcomeChecks; observed: { version: string | null; ready: string; errorLines: number } }

type OpsCall = (action: string, params: Record<string, unknown>) => Promise<{ ok: boolean; result?: any; error?: string }>;

const ERROR_LINE = /\b(ERROR|FATAL|panic)\b|pool exhausted/i;

/** Checks the result of a deploy through the ops API. Never throws: an unreachable service is unhealthy. */
export async function checkDeployOutcome(ops: OpsCall, service: string, version: string, logLines = 5): Promise<OutcomeVerdict> {
  let st: any = null, logs: string[] = [];
  try { const r = await ops('service.status', { service }); if (r.ok) st = r.result; } catch { /* unreachable */ }
  try {
    const r = await ops('logs.read', { service, lines: Math.max(logLines, 50) });
    if (r.ok) {
      const all: string[] = (r.result?.lines ?? []).map(String);
      // Only what the service logged since this deploy counts: errors from before it are not its fault.
      let since = -1;
      for (let i = all.length - 1; i >= 0; i--) if (/deploy/i.test(all[i]) && all[i].includes(version)) { since = i; break; }
      logs = (since >= 0 ? all.slice(since) : all).slice(-logLines);
    }
  } catch { /* unreachable */ }
  const observedVersion = st?.version ? String(st.version) : null;
  const readyOk = st ? (typeof st.ready === 'number' ? st.ready >= (st.replicas ?? 1) && st.ready > 0 : st.status === 'running') : false;
  const errorLines = logs.filter((l) => ERROR_LINE.test(l)).length;
  const checks: OutcomeChecks = { version: observedVersion === version, ready: readyOk, logsClean: st !== null && errorLines === 0 };
  return {
    healthy: checks.version && checks.ready && checks.logsClean, checks,
    observed: { version: observedVersion, ready: st ? (typeof st.ready === 'number' ? `${st.ready}/${st.replicas}` : String(st.status)) : 'unreachable', errorLines },
  };
}

/** Sends the stake back; returns the transfer's transaction hash. */
/** Sends the agent's stake back: `amount` in the smallest unit of `asset` (CCD or a PLT such as EUDemo). */
export type StakeRefunder = (to: string, amount: bigint, asset: string, memo: string) => Promise<{ txHash: string }>;
