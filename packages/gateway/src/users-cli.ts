/**
 * `pnpm users …` — manage dashboard accounts from the gateway machine (works while the gateway is stopped;
 * restart it afterwards so it reads the file again).
 *
 *   pnpm users list
 *   pnpm users add <username> --role <owner|approver|developer|auditor|viewer> [--name "Full Name"]
 *   pnpm users reset <username>
 *   pnpm users demo        one account per role for a demo; passwords go to <dataDir>/demo-accounts.txt (mode 600)
 *
 * New and reset passwords are written to a file with mode 600, never printed, and must be changed at first sign-in.
 */
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { AccessControl, ROLES, type Role } from './access.js';

const args = process.argv.slice(2);
const flag = (n: string) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const cfgFile = resolve(flag('config') ?? process.env.GATEWAY_CONFIG ?? process.env.MGATE_CONFIG ?? 'gateway.config.live.json');
const cfg = JSON.parse(readFileSync(cfgFile, 'utf8')) as { dataDir: string; access?: { enabled: boolean } };
const dataDir = resolve(dirname(cfgFile), cfg.dataDir);
const ac = new AccessControl({ enabled: true, ...(cfg.access ?? {}) }, dataDir);
const out = join(dataDir, 'new-passwords.txt');
const note = (line: string) => {
  appendFileSync(out, line + '\n', { mode: 0o600 });
};

const [cmd, name] = args;
if (cmd === 'list') {
  for (const u of ac.list()) console.log(`${u.username.padEnd(16)} ${u.role.padEnd(10)} ${u.disabled ? 'disabled' : 'active  '} ${u.name}${u.lastLoginAt ? ' · last sign-in ' + u.lastLoginAt : ''}`);
  if (!ac.list().length) console.log('no accounts yet (the gateway creates "admin" at its first start with access on)');
} else if (cmd === 'add' && name) {
  const role = (flag('role') ?? 'viewer') as Role;
  if (!ROLES.includes(role)) { console.error('role must be one of ' + ROLES.join(', ')); process.exit(1); }
  const r = ac.addUser({ username: name, name: flag('name') ?? name, role }, 'cli');
  note(`${new Date().toISOString()} ${r.user.username} (${role}): ${r.password}`);
  console.log(`added ${r.user.username} as ${role}; one-time password written to ${out}`);
} else if (cmd === 'reset' && name) {
  const u = ac.list().find((x) => x.username === name);
  if (!u) { console.error('no such user'); process.exit(1); }
  const owner = ac.list().find((x) => x.role === 'owner') ?? u;
  const r = ac.updateUser(u.id, { resetPassword: true }, { ...owner, passwordHash: '' });
  note(`${new Date().toISOString()} ${u.username} (reset): ${r.password}`);
  console.log(`new one-time password for ${u.username} written to ${out}`);
} else if (cmd === 'demo') {
  const people: Array<[string, string, Role]> = [
    ['owner', 'Lan Nguyen (Owner)', 'owner'], ['approver', 'Alex Tran (Approver)', 'approver'], ['developer', 'Minh Le (Developer)', 'developer'],
    ['auditor', 'Hoa Pham (Auditor)', 'auditor'], ['newcomer', 'Bao Vo (Viewer)', 'viewer'],
  ];
  const file = join(dataDir, 'demo-accounts.txt');
  const lines = ['MandateGate demo accounts (local, mode 600). For demos only: delete them before real use (pnpm users list).', ''];
  for (const [u, n, role] of people) {
    if (ac.list().some((x) => x.username === u)) { lines.push(`${u.padEnd(10)} ${role.padEnd(10)} (exists, unchanged)`); continue; }
    // Demo accounts skip the forced first change, so roles can be switched quickly in a demo. Not for real teams.
    const r = ac.addUser({ username: u, name: n, role }, 'cli', undefined, false);
    lines.push(`${u.padEnd(10)} ${role.padEnd(10)} ${r.password}`);
  }
  writeFileSync(file, lines.join('\n') + '\n', { mode: 0o600 });
  console.log(`demo accounts ready; usernames and one-time passwords in ${file}`);
} else {
  console.log('usage: pnpm users list | add <username> --role <role> [--name "Name"] | reset <username> | demo');
  if (existsSync(join(dataDir, 'users.json'))) console.log(`accounts file: ${join(dataDir, 'users.json')}`);
  process.exit(cmd ? 1 : 0);
}
