// @vitest-environment node
import { once } from 'node:events';
import { createServer } from 'node:http';
import { vi } from 'vitest';
import handler, { config } from '../../pages/api/[[...path]]';

test('Next.js forwards the API path, action and unparsed body to the companion', async () => {
  expect(config.api.bodyParser).toBe(false);
  vi.stubEnv('BYTEPLUS_RTC_CLI_PATH', '');
  vi.stubEnv('RTC_APP_ID', 'test-app');
  vi.stubEnv('RTC_APP_KEY', 'test-key');
  vi.stubEnv('BYTEPLUS_ACCESS_KEY_ID', 'test-access');
  vi.stubEnv('BYTEPLUS_SECRET_ACCESS_KEY', 'test-secret');
  const server = createServer(handler);
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const runtime = await fetch(`${origin}/api/runtimeConfig`);
    expect(await runtime.json()).toEqual({ Result: { appId: 'test-app' } });
    const token = await fetch(`${origin}/api/generateRtcAccessToken?action=token`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ appID: 'test-app', roomID: 'room', userID: 'user' }),
    });
    expect(await token.json()).toMatchObject({
      ResponseMetadata: { Action: 'token' },
      Result: { token: expect.any(String) },
    });
    const blocked = await fetch(`${origin}/api/runtimeConfig`, { headers: { Origin: 'https://other.example' } });
    expect(blocked.status).toBe(403);
  } finally {
    server.close();
    vi.unstubAllEnvs();
  }
});
