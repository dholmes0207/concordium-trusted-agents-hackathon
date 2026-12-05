// Company A's work-order tool.
//   pnpm wo issue  [--hours 8] [--sponsor] [--approver <credId|did> | --approver-name "First Last"]
//                  [--budget 10 --budget-asset EUDemo | --budget-micro-ccd 10000000] [--delegation-depth 1]
//                                              build a work order for agent 1505, anchor MGATE-WO;
//                                              --approver names the engineer who may approve (salted commitment), by account
//                                              credential (Browser Wallet); --approver-name by first and last name, which the
//                                              proof reveals to the customer's gateway only (works with the Concordium ID App)
//   pnpm wo revoke <wo-file> [--sponsor]       anchor MGATE-WOREV for an issued work order
//   pnpm wo show   <wo-file>                   print the order and its hash
//   pnpm wo provider [--name "Acme Ops"] [--legal-name "Acme Ops Ltd"] [--agents 1505,1558] [--days 365] [--sponsor]
//                                              onboarding: the owner account signs "these agents are operated by
//                                              <name>" and anchors MGATE-PROV from itself; written to .data/providers/
//   pnpm wo bond-deploy                        deploy the performance bond contract (contracts/dist) from gateway-B; address -> .data/bond.json
//   pnpm wo bond-post [<wo-file>] [--ccd 5] [--slash 0.5]
//                                              company A (the agents' owner) bonds the agent for that work order (default current.json)
//   pnpm wo bond-show [<wo-file>]              the bond for that work order and the agent's record across all customers
//   pnpm wo bond-release <bond-id>             release a bond (customer: any time; anyone: after expiry + grace)
//   pnpm wo issue … --bond 5                   also post a 5 CCD bond for the new work order
// Orders are written to .data/work-orders/ (not secret, not committed).
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { BlockHash, signMessage } from '@concordium/web-sdk';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  WorkOrderSchema, workOrderHash, workOrderHashBytes, loadAgentKey, CCD_TESTNET_CAIP2, sendAnchor, loadAccount, approverCommitment, approverName, grpc, type WorkOrder,
  ProviderAttestationSchema, ProviderRecordSchema, providerHash, providerHashBytes, providerSigningMessage,
  BondClient, bondAddressString, BOND_CONTRACT_TESTNET, type BondAddress, type BondState,
  makeBudget, parseAmount,
} from '@mandate-gate/core';


const DIR = resolve(process.env.MGATE_DATA ?? join(import.meta.dirname, '../../../.data/work-orders'));
const AGENT_TOKEN_ID = process.env.MGATE_AGENT_TOKEN_ID ?? '1505';
const AUDIENCE = process.env.MGATE_AUDIENCE ?? 'mgate:customer-b';
const [cmd, rawArg] = process.argv.slice(2);
// pnpm --filter runs us inside packages/issuer: resolve file paths against where the user typed the command.
// A flag in second place (e.g. `bond-post --ccd 5`) means no file was given.
const arg = rawArg && !rawArg.startsWith('--') ? resolve(process.env.INIT_CWD ?? process.cwd(), rawArg) : undefined;
const flag = (n: string) => process.argv.includes(n);
const opt = (n: string, d: string) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };

const BOND_FILE = resolve(DIR, '../bond.json');
const REPO = resolve(import.meta.dirname, '../../..');
function bondAddress(): BondAddress {
  const env = process.env.MGATE_BOND_CONTRACT; // "<index,subindex>"
  if (env) { const m = /^<?(\d+),(\d+)>?$/.exec(env.trim()); if (m) return { index: m[1], subindex: m[2] }; }
  try { return JSON.parse(readFileSync(BOND_FILE, 'utf8')).address; } catch { return BOND_CONTRACT_TESTNET; }
}
const ccd = (micro: bigint) => `${(Number(micro) / 1e6).toLocaleString('en', { maximumFractionDigits: 6 })} CCD`;
const showBond = (b: BondState) => console.log(`bond #${b.id}: ${ccd(b.remaining)} of ${ccd(b.posted)} left, ${ccd(b.slashPerFailure)} per failed action, ` +
  `${b.actions} actions (${b.healthy} healthy, ${b.failed} failed), ${b.status}, expires ${new Date(b.expiresAt).toISOString()}`);
async function postBond(wo: WorkOrder, ccdAmount: number, slash: number) {
  const client = new BondClient(bondAddress());
  const customer = opt('--customer', loadAccount('gateway-B.export').base58);
  console.log(`bonding    : agent #${wo.agent.tokenId} for ${wo.id}, ${ccdAmount} CCD, ${slash} CCD per failed action, customer ${customer.slice(0, 10)}…`);
  const r = await client.post('company-A.export', {
    customer, agentTokenId: wo.agent.tokenId, workOrderHash: workOrderHash(wo), expiresAtMs: wo.expiresAt * 1000,
    slashMicroCcd: BigInt(Math.round(slash * 1e6)),
  }, BigInt(Math.round(ccdAmount * 1e6)));
  showBond(r.bond);
  console.log('posted     :', r.explorer, r.costCcd ? `(fee ${r.costCcd} CCD, ${r.energy} NRG)` : '');
}

/** The approver's account credential as it appears in a V&A V1 presentation (credentialSubject.id). */
const credDid = (v: string) => (v.startsWith('did:') ? v : `did:ccd:testnet:cred:${v}`);

function demoOrder(hours: number, commitment?: string, method?: 'account-cred' | 'id-name'): WorkOrder {
  const now = Math.floor(Date.now() / 1000);
  return {
    v: 1,
    id: `wo_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}_${randomBytes(3).toString('hex')}`,
    issuer: { network: CCD_TESTNET_CAIP2, account: loadAccount('company-A.export').base58 },
    audience: AUDIENCE,
    agent: { tokenId: AGENT_TOKEN_ID, keyAddress: loadAgentKey().address },
    scope: { actions: [
      { action: 'logs.read', resources: ['svc:*'], approval: 'none' },
      { action: 'service.status', resources: ['svc:*'], approval: 'none' },
      { action: 'service.restart', resources: ['svc:payments', 'svc:billing'], approval: 'none', maxPerHour: 5 },
      { action: 'service.scale', resources: ['svc:payments'], approval: 'none', maxPerHour: 5 },
      { action: 'deploy.prod', resources: ['svc:payments'], approval: 'required' },
    ] },
    notBefore: now - 60,
    expiresAt: now + hours * 3600,
    // x402 budget: 10 EUDemo (stablecoin PLT) by default; --budget-micro-ccd keeps the older CCD budget.
    budget: opt('--budget-micro-ccd', '')
      ? makeBudget('CCD', opt('--budget-micro-ccd', ''))
      : makeBudget(opt('--budget-asset', 'EUDemo'), parseAmount(opt('--budget', '10'), opt('--budget-asset', 'EUDemo'))),
    // The agent may hand narrower parts of this order to company A's sub-agents (0 = not allowed).
    ...(Number(opt('--delegation-depth', '1')) > 0 ? { delegation: { maxDepth: Number(opt('--delegation-depth', '1')) } } : {}),
    ...(commitment ? { approval: { scheme: 'mgate/approver/v1' as const, approverCommitment: commitment, ...(method === 'id-name' ? { method } : {}) } } : {}),
    nonce: randomBytes(16).toString('hex'),
  };
}

if (cmd === 'issue') {
  const approver = opt('--approver', ''), approverFull = opt('--approver-name', '');
  if (approver && approverFull) { console.error('use either --approver or --approver-name'); process.exit(1); }
  const named = !!(approver || approverFull);
  const salt = named ? randomBytes(16).toString('hex') : '';
  let commitment: string | undefined;
  if (approver) commitment = approverCommitment([{ type: 'account-cred', value: credDid(approver) }], salt);
  if (approverFull) {
    const parts = approverFull.trim().split(/\s+/);
    if (parts.length < 2) { console.error('--approver-name needs first and last name, as on the identity'); process.exit(1); }
    commitment = approverCommitment([{ type: 'id-name', value: approverName(parts[0], parts.slice(1).join(' ')) }], salt);
  }
  const wo = WorkOrderSchema.parse(demoOrder(Number(opt('--hours', '8')), commitment, approverFull ? 'id-name' : approver ? 'account-cred' : undefined));
  mkdirSync(DIR, { recursive: true });
  const file = join(DIR, `${wo.id}.json`);
  writeFileSync(file, JSON.stringify(wo, null, 2));
  if (salt) {
    // The salt opens the commitment: company A gives it to the named engineer (approval link #salt=…).
    writeFileSync(join(DIR, `${wo.id}.approver-salt`), salt + '\n', { mode: 0o600 });
    console.log('approver   : commitment in work order, salt in', join(DIR, `${wo.id}.approver-salt`));
    console.log('             give the engineer this approver code (enter it on the approval page):', salt);
  }
  console.log('work order :', file);
  console.log('hash       :', workOrderHash(wo));
  const r = await sendAnchor({ type: 'MGATE-WO', version: 1, hash: workOrderHashBytes(wo) }, 'company-A.export', flag('--sponsor') ? 'gateway-B.export' : undefined);
  console.log('anchored   :', JSON.stringify(r, null, 2));
  // current.json is what the demo agent and gateway use; the height tells the gateway where to start reading.
  const height = (await grpc().getBlockInfo(BlockHash.fromHexString(r.block))).blockHeight.toString();
  copyFileSync(file, join(DIR, 'current.json'));
  writeFileSync(join(DIR, 'current.meta.json'), JSON.stringify({ file, hash: workOrderHash(wo), anchorTx: r.txHash, anchorHeight: height }, null, 2));
  console.log('current    :', join(DIR, 'current.json'), `(anchored at height ${height})`);
  if (flag('--bond')) await postBond(wo, Number(opt('--bond', '5')), Number(opt('--slash', '0.5')));
} else if (cmd === 'revoke' && arg) {
  const wo = WorkOrderSchema.parse(JSON.parse(readFileSync(arg, 'utf8')));
  console.log('revoking   :', wo.id, workOrderHash(wo));
  const r = await sendAnchor({ type: 'MGATE-WOREV', version: 1, hash: workOrderHashBytes(wo) }, 'company-A.export', flag('--sponsor') ? 'gateway-B.export' : undefined);
  console.log('anchored   :', JSON.stringify(r, null, 2));
} else if (cmd === 'provider') {
  const owner = loadAccount('company-A.export');
  const now = Math.floor(Date.now() / 1000);
  const legal = opt('--legal-name', '');
  const att = ProviderAttestationSchema.parse({
    v: 1, kind: 'provider', id: `pv_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}_${randomBytes(3).toString('hex')}`,
    provider: { name: opt('--name', 'Acme Ops'), ...(legal ? { legalName: legal } : {}) },
    owner: { network: CCD_TESTNET_CAIP2, account: owner.base58 },
    agents: opt('--agents', '1505,1558').split(',').map((t) => ({ registry: '<12802,0>', tokenId: t.trim() })),
    issuedAt: now, expiresAt: now + Number(opt('--days', '365')) * 86400, nonce: randomBytes(16).toString('hex'),
  });
  const hash = providerHash(att);
  // 1) the owner account signs the statement (Concordium account message signature)
  const sig = await signMessage(owner.address, providerSigningMessage(hash), owner.signer);
  // 2) and anchors its hash from itself: the sender of MGATE-PROV is the owner account
  const r = await sendAnchor({ type: 'MGATE-PROV', version: 1, hash: providerHashBytes(att) }, 'company-A.export', flag('--sponsor') ? 'gateway-B.export' : undefined);
  const rec = ProviderRecordSchema.parse({ attestation: att, hash, ownerSignature: JSON.parse(JSON.stringify(sig)), anchor: { txHash: r.txHash, block: r.block } });
  const pdir = resolve(DIR, '../providers');
  mkdirSync(pdir, { recursive: true });
  const file = join(pdir, `${att.id}.json`);
  writeFileSync(file, JSON.stringify(rec, null, 2));
  copyFileSync(file, join(pdir, 'current.json'));
  console.log('provider   :', att.provider.name, `(agents ${att.agents.map((a) => '#' + a.tokenId).join(', ')}, owner ${owner.base58})`);
  console.log('hash       :', hash);
  console.log('record     :', file, '(also current.json)');
  console.log('anchored   :', JSON.stringify(r, null, 2));
} else if (cmd === 'bond-deploy') {
  const wasm = join(REPO, 'contracts/dist/mgate_bond.wasm.v1');
  console.log('deploying  :', wasm, 'from gateway-B, bound to the Agent Registry <12802,0>, grace 3600 s');
  const r = await BondClient.deploy(wasm, 'gateway-B.export', { index: 12802, subindex: 0 }, Number(opt('--grace', '3600')));
  writeFileSync(BOND_FILE, JSON.stringify({ ...r, deployedAt: new Date().toISOString() }, null, 2));
  console.log('module     :', r.moduleRef, `https://ccdexplorer.io/testnet/transaction/${r.deployTx}`);
  console.log('instance   :', bondAddressString(r.address), `https://ccdexplorer.io/testnet/transaction/${r.initTx}`);
  console.log('saved      :', BOND_FILE);
} else if (cmd === 'bond-post') {
  const wo = WorkOrderSchema.parse(JSON.parse(readFileSync(arg ?? join(DIR, 'current.json'), 'utf8')));
  await postBond(wo, Number(opt('--ccd', '5')), Number(opt('--slash', '0.5')));
} else if (cmd === 'bond-show') {
  const wo = WorkOrderSchema.parse(JSON.parse(readFileSync(arg ?? join(DIR, 'current.json'), 'utf8')));
  const client = new BondClient(bondAddress());
  const b = await client.find(opt('--customer', loadAccount('gateway-B.export').base58), wo.agent.tokenId, workOrderHash(wo));
  if (b) showBond(b); else console.log('no bond for', wo.id);
  const rec = await client.agent(wo.agent.tokenId);
  console.log(`agent #${wo.agent.tokenId} across all customers: ${rec.bonds} bonds with ${rec.customers} customers, ${rec.actions} actions ` +
    `(${rec.healthy} healthy, ${rec.failed} failed), ${ccd(rec.bonded)} bonded, ${ccd(rec.slashed)} paid to customers`);
} else if (cmd === 'bond-release' && rawArg) {
  const r = await new BondClient(bondAddress()).release(flag('--as-provider') ? 'company-A.export' : 'gateway-B.export', Number(rawArg));
  console.log('released   :', r.explorer);
} else if (cmd === 'show' && arg) {
  const wo = WorkOrderSchema.parse(JSON.parse(readFileSync(arg, 'utf8')));
  console.log(JSON.stringify(wo, null, 2)); console.log('hash:', workOrderHash(wo));
} else {
  console.error('usage: pnpm wo issue [--hours 8] [--sponsor] [--approver <credId>] | revoke <file> [--sponsor] | show <file> | provider [--name N] [--legal-name L] [--agents 1505,1558] [--sponsor]');
  process.exit(1);
}
