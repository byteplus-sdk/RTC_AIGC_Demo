const { execFile } = require('node:child_process');

const { validateProviderConfig } = require('./providerConfig');
const { injectSensitiveInfo } = require('./sensitive');

function createCliRuntime(config, { env, signal, execFileImpl = execFile }) {
  function run(args, body) {
    signal?.throwIfAborted();
    const input = body === undefined ? undefined : JSON.stringify(body);
    return new Promise((resolve, reject) => {
      const options = { cwd: config.projectDir, env, signal, timeout: 30000, killSignal: 'SIGKILL', windowsHide: true };
      const child = execFileImpl(config.cliPath, ['--format=json', ...args], options, (error, stdout) => {
        let result;
        try {
          result = JSON.parse(stdout);
        } catch {
          reject(new Error(`CLI ${args[0]} ${args[1]} returned no valid JSON response`));
          return;
        }
        if (error || !result?.ok) {
          reject(new Error(result?.error?.message || `CLI ${args[0]} ${args[1]} failed`));
          return;
        }
        resolve(result.data);
      });
      child.stdin.on('error', () => {});
      child.stdin.end(input);
    });
  }

  function configurationIssue(data) {
    const detail = [data.readiness?.field, data.readiness?.message, ...(data.missing_env || []), ...(data.missing_credentials || [])].filter(Boolean).join(': ');
    return { stage: 'configuration', message: `${detail || 'Complete the saved configuration.'} Continue with the byted-bp-convo-guide Skill.` };
  }

  async function runtimeConfig() {
    const data = await run(['config', 'show', '--runtime']);
    return { appId: data.request?.AppId || config.appId, configured: Boolean(data.configured),
      configuration: data.configuration ?? null, request: data.request ?? null, ready: Boolean(data.ready),
      readiness: data.readiness ?? null, missing_env: data.missing_env || [], missing_credentials: data.missing_credentials || [] };
  }

  async function prepare(action, body) {
    if (action === 'StartVoiceChatWithRealtimeAPI') {
      const data = await runtimeConfig();
      if (data.configured && data.configuration?.mode === 'realtime') {
        if (!data.ready) throw new Error(configurationIssue(data).message);
        return;
      }
      validateProviderConfig(action, body, env);
      injectSensitiveInfo(body, false, { action, env });
    }
  }

  async function check(action, body) {
    try {
      if (action === 'StartVoiceChatWithRealtimeAPI') {
        const data = await runtimeConfig();
        if (data.configured && data.configuration?.mode === 'realtime') {
          return { ready: data.ready, issues: data.ready ? [] : [configurationIssue(data)] };
        }
        validateProviderConfig(action, body, env);
        return { ready: true, issues: [] };
      }
      return await run(['agent', 'check', '--runtime-request-stdin'], body);
    } catch (error) {
      return { ready: false, issues: [{ stage: 'configuration', message: error.message }] };
    }
  }

  async function issueToken({ roomID, userID }) {
    const data = await run(['token', 'issue', '--room-id', roomID, '--user-id', userID]);
    if (!data?.token) throw new Error('CLI returned no RTC token');
    return data.token;
  }

  async function invoke(action, body) {
    if (action === 'StartVoiceChatWithRealtimeAPI' || action === 'StopVoiceChatWithRealtimeAPI') {
      const data = await run(['openapi', 'invoke', '--action', action, '--version', '2025-05-01', '--body', '@-'], body);
      if (data?.body?.Result !== 'ok') throw new Error('Unexpected CLI Realtime response');
      return data.body;
    }
    const start = action === 'StartVoiceChat';
    const data = await run(['agent', start ? 'start' : 'stop', '--runtime-request-stdin'], body);
    if (data?.status !== (start ? 'running' : 'stopped')) throw new Error('Unexpected CLI agent status');
    return { ResponseMetadata: { Action: action }, Result: 'ok' };
  }

  return { check, prepare, issueToken, invoke, runtimeConfig };
}

module.exports = { createCliRuntime };
