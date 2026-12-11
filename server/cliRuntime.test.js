const assert = require('node:assert/strict');
const { Writable } = require('node:stream');
const test = require('node:test');
const { loadConfig } = require('./config');
const { createCliRuntime } = require('./cliRuntime');

const env = { RTC_APP_ID: 'example', BYTEPLUS_RTC_CLI_PATH: '/cli', BYTEPLUS_RTC_PROJECT_DIR: '/project' };

test('CLI sessions use the selected project, CLI and stdin contract', async () => {
  const calls = [];
  const replies = [{ ready: true, issues: [] }, { token: 'fixture' }, { status: 'running' }, { status: 'stopped' }];
  function execFileImpl(file, args, options, callback) {
    assert.equal(file, env.BYTEPLUS_RTC_CLI_PATH);
    assert.equal(options.cwd, env.BYTEPLUS_RTC_PROJECT_DIR);
    let input = '';
    return { stdin: new Writable({
      write(chunk, _, next) { input += chunk; next(); },
      final(next) {
        calls.push({ args, body: input && JSON.parse(input) });
        callback(null, JSON.stringify({ ok: true, data: replies.shift() }));
        next();
      },
    }) };
  }
  const runtime = createCliRuntime(loadConfig(env), { env, execFileImpl });
  const start = { AppId: 'example', RoomId: 'room', TaskId: 'task', Config: {} };
  const stop = { AppId: 'example', RoomId: 'room', TaskId: 'task' };
  assert.deepEqual(await runtime.check('StartVoiceChat', start), { ready: true, issues: [] });
  assert.equal(await runtime.issueToken({ roomID: 'room', userID: 'user' }), 'fixture');
  assert.equal((await runtime.invoke('StartVoiceChat', start)).Result, 'ok');
  assert.equal((await runtime.invoke('StopVoiceChat', stop)).Result, 'ok');
  const command = (args, body) => ({ args: ['--format=json', ...args], body });
  assert.deepEqual(calls, [
    command(['agent', 'check', '--runtime-request-stdin'], start),
    command(['token', 'issue', '--room-id', 'room', '--user-id', 'user'], ''),
    command(['agent', 'start', '--runtime-request-stdin'], start),
    command(['agent', 'stop', '--runtime-request-stdin'], stop),
  ]);
});

test('CLI startup and Realtime preflight report missing settings', async () => {
  assert.throws(() => loadConfig({ ...env, BYTEPLUS_RTC_PROJECT_DIR: '' }), /BYTEPLUS_RTC_PROJECT_DIR/);
  const runtime = createCliRuntime(loadConfig(env), { env, execFileImpl: configurationCLI({ configured: false }) });
  assert.equal((await runtime.check('StartVoiceChatWithRealtimeAPI', {})).ready, false);
  await assert.rejects(runtime.prepare('StartVoiceChatWithRealtimeAPI', {}), /OPENAI_API_KEY/);
});

test('Realtime uses the selected CLI and sends server credentials through stdin', async () => {
  const actions = ['StartVoiceChatWithRealtimeAPI', 'StopVoiceChatWithRealtimeAPI'];
  const runtimeEnv = { ...env, OPENAI_API_KEY: 'fixture' };
  for (const action of actions) {
    const start = action === actions[0];
    const body = { AppId: 'example', RoomId: 'room', TaskId: 'task', ...(start && { LLMConfig: {} }) };
    const runtime = createCliRuntime(loadConfig(runtimeEnv), {
      env: runtimeEnv,
      execFileImpl(file, args, options, callback) {
        assert.equal(file, env.BYTEPLUS_RTC_CLI_PATH);
        if (args[1] === 'config') return configurationCLI({ configured: false })(file, args, options, callback);
        assert.deepEqual(args, ['--format=json', 'openapi', 'invoke', '--action', action, '--version', '2025-05-01', '--body', '@-']);
        let input = '';
        return { stdin: new Writable({
          write(chunk, _, next) { input += chunk; next(); },
          final(next) {
            assert.deepEqual(JSON.parse(input), body);
            callback(null, JSON.stringify({ ok: true, data: { body: { Result: 'ok' } } }));
            next();
          },
        }) };
      },
    });
    if (start) assert.deepEqual(await runtime.check(action, body), { ready: true, issues: [] });
    await runtime.prepare(action, body);
    assert.equal(body.LLMConfig?.Token, start ? 'fixture' : undefined);
    assert.equal((await runtime.invoke(action, body)).Result, 'ok');
  }
});

function configurationCLI(data) {
  return (file, args, options, callback) => {
    assert.equal(file, env.BYTEPLUS_RTC_CLI_PATH);
    assert.equal(options.cwd, env.BYTEPLUS_RTC_PROJECT_DIR);
    assert.deepEqual(args, ['--format=json', 'config', 'show', '--runtime']);
    return { stdin: new Writable({ write(_, __, next) { next(); }, final(next) { callback(null, JSON.stringify({ ok: true, data })); next(); } }) };
  };
}

test('runtime configuration preserves legacy, partial and saved requests with an authoritative AppId', async () => {
  const readiness = { code: 'byteplus-rtc.config.missing_field', field: 'onboarding.llm.model', message: 'Choose a model.' };
  for (const data of [
    { configured: false },
    { configured: true, configuration: { mode: 'voice-chat' }, ready: false, readiness, missing_env: ['MODEL_KEY'] },
    { configured: true, configuration: { mode: 'voice-chat', role: 'Guide' }, request: { AppId: 'saved-app', Config: { LLMConfig: { Provider: 'OpenAI', ModelName: 'model' } } }, ready: true },
  ]) {
    const runtime = createCliRuntime(loadConfig(env), { env, execFileImpl: configurationCLI(data) });
    assert.deepEqual(await runtime.runtimeConfig(), {
      appId: data.request?.AppId || env.RTC_APP_ID, configured: data.configured,
      configuration: data.configuration ?? null, request: data.request ?? null, ready: Boolean(data.ready),
      readiness: data.readiness ?? null, missing_env: data.missing_env || [], missing_credentials: [],
    });
  }
  const data = { configured: true, request: { AppId: 'saved-app' }, ready: true };
  const runtime = createCliRuntime({ cliPath: '/cli', projectDir: '/project' }, { env: {}, execFileImpl: configurationCLI(data) });
  assert.equal((await runtime.runtimeConfig()).appId, 'saved-app');
});

test('saved Realtime uses CLI credential readiness and keeps its request credentials server-owned', async () => {
  for (const ready of [true, false]) {
    const data = { configured: true, configuration: { mode: 'realtime' }, ready,
      request: ready ? { AppId: 'saved-app', LLMConfig: { Provider: 'openai', Voice: 'alloy' } } : null,
      readiness: ready ? null : { field: 'onboarding.realtime.credentials.APIKey', message: 'Configure the key.' }, missing_env: ready ? [] : ['REALTIME_KEY'] };
    const runtime = createCliRuntime(loadConfig(env), { env, execFileImpl: configurationCLI(data) });
    const body = { LLMConfig: { Provider: 'openai', Voice: 'alloy' } };
    const result = await runtime.check('StartVoiceChatWithRealtimeAPI', body);
    assert.equal(result.ready, ready);
    if (ready) await runtime.prepare('StartVoiceChatWithRealtimeAPI', body);
    else {
      assert.match(result.issues[0].message, /onboarding.realtime.credentials.APIKey.*REALTIME_KEY.*Skill/);
      await assert.rejects(runtime.prepare('StartVoiceChatWithRealtimeAPI', body), /Configure the key/);
    }
    assert.deepEqual(body, { LLMConfig: { Provider: 'openai', Voice: 'alloy' } });
  }
});
