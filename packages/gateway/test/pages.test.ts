import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { DASHBOARD_HTML } from '../src/dashboard.js';
import { LOGIN_HTML } from '../src/login-page.js';

// The pages are served as plain strings with inline scripts: make sure every script at least compiles
// (a duplicate declaration once left the whole dashboard blank).
const scripts = (html: string) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

test('the dashboard and sign-in page scripts compile', () => {
  for (const [name, html] of [['dashboard', DASHBOARD_HTML], ['login', LOGIN_HTML]] as const) {
    const list = scripts(html);
    assert.ok(list.length > 0, name);
    for (const js of list) assert.doesNotThrow(() => new Script(js, { filename: name + '.js' }), name);
  }
});

test('the sign-in page only redirects to paths on this gateway', () => {
  assert.match(LOGIN_HTML, /n\.startsWith\('\/'\) && !n\.startsWith\('\/\/'\)/);
});
