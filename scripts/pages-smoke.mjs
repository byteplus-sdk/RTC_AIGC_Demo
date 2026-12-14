import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';

const output = new URL('../web/.iga/', import.meta.url);
assert.equal(JSON.parse(readFileSync(new URL('config.json', output))).framework.slug, 'nextjs');
assert.ok(readdirSync(new URL('static/_next/static/chunks/', output)).length);
assert.ok(!readdirSync(output, { recursive: true }).some(name => /(^|[/\\])\.env($|\.)/.test(name)));

const probe = createServer().listen(0, '127.0.0.1');
await once(probe, 'listening');
const { port } = probe.address();
await new Promise(resolve => probe.close(resolve));
const password = randomUUID();
const appID = '123456789012345678901234';
const child = spawn(process.execPath, ['index.mjs'], {
  cwd: new URL('server/', output), stdio: 'inherit',
  env: {
    HOSTNAME: '127.0.0.1', PORT: String(port), DEMO_ACCESS_PASSWORD: password,
    RTC_APP_ID: appID, RTC_APP_KEY: randomUUID(), BYTEPLUS_ACCESS_KEY_ID: 'test',
    BYTEPLUS_SECRET_ACCESS_KEY: randomUUID(), BYTEPLUS_MODEL_ENDPOINT_ID: 'ep-test',
  },
});

const base = 'http://127.0.0.1:' + port;
const headers = { Authorization: 'Basic ' + Buffer.from('demo:' + password).toString('base64') };
const request = (route, options) => fetch(base + route, { signal: AbortSignal.timeout(5000), ...options });
try {
  for (let i = 0; ; i++) {
    try {
      const response = await request('/');
      assert.equal(response.status, 401);
      break;
    } catch (error) {
      if (error.cause?.code !== 'ECONNREFUSED' || child.exitCode !== null || i >= 100) throw error;
      await wait(100);
    }
  }
  assert.equal((await request('/api/runtimeConfig')).status, 401);
  assert.equal((await request('/', { headers })).status, 200);
  assert.equal((await request('/api/runtimeConfig', {
    headers: { ...headers, Origin: 'https://other.example' },
  })).status, 403);
  const runtime = await request('/api/runtimeConfig', { headers });
  assert.deepEqual(await runtime.json(), { Result: { appId: appID, endpointId: 'ep-test' } });
  const token = await request('/api/generateRtcAccessToken', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json', Origin: 'https://127.0.0.1:' + port },
    body: JSON.stringify({ appID, roomID: 'smoke', userID: 'test' }),
  });
  assert.ok((await token.json()).Result.token);
  console.log('IGA Pages access, runtime configuration and RTC token checks passed.');
} finally {
  child.kill();
}
