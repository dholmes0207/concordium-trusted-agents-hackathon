import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDeployOutcome } from '../src/outcomes.js';

// The verdict after a deploy, from what the customer's ops API reports (Kubernetes shape and mock shape).
const ops = (status: unknown, lines: string[]) => async (action: string) =>
  action === 'service.status' ? { ok: status !== null, result: status } : { ok: true, result: { lines } };

test('healthy: right version, all replicas ready, clean logs', async () => {
  const v = await checkDeployOutcome(ops({ version: 'v2.2.1', replicas: 2, ready: 2 }, ['INFO pool in_use=4/20 p99=180ms']), 'payments', 'v2.2.1');
  assert.equal(v.healthy, true);
  assert.equal(v.observed.ready, '2/2');
});

test('unhealthy: pool still exhausted after the deploy', async () => {
  const v = await checkDeployOutcome(ops({ version: 'v2.2.1', replicas: 2, ready: 2 }, ['INFO ok', 'ERROR connection pool exhausted (max=20) on /charge']), 'payments', 'v2.2.1');
  assert.equal(v.healthy, false);
  assert.deepEqual(v.checks, { version: true, ready: true, logsClean: false });
  assert.equal(v.observed.errorLines, 1);
});

test('unhealthy: rolled back (other version) or replicas not ready', async () => {
  assert.equal((await checkDeployOutcome(ops({ version: 'v2.2.0', replicas: 2, ready: 2 }, []), 'payments', 'v2.2.1')).checks.version, false);
  assert.equal((await checkDeployOutcome(ops({ version: 'v2.2.1', replicas: 2, ready: 1 }, []), 'payments', 'v2.2.1')).checks.ready, false);
  assert.equal((await checkDeployOutcome(ops({ version: 'v2.2.1', replicas: 1, status: 'running' }, []), 'payments', 'v2.2.1')).healthy, true);
});

test('unreachable service counts as unhealthy (no refund on missing evidence)', async () => {
  const v = await checkDeployOutcome(async () => { throw new Error('down'); }, 'payments', 'v2.2.1');
  assert.equal(v.healthy, false);
  assert.equal(v.observed.ready, 'unreachable');
});
