import config, { AIGC_PROXY_HOST } from '@/config';
import type { RuntimeConfiguration } from '@/config/config';

let pending: Promise<void> | undefined;
let loadedAppId: string | undefined;

export function loadRuntimeConfig() {
  if (pending && (!loadedAppId || loadedAppId === config.AppId)) return pending;
  pending = (async () => {
    const response = await fetch(`${AIGC_PROXY_HOST}/runtimeConfig`);
    const body = await response.json();
    const runtime: RuntimeConfiguration | undefined = body?.Result;
    if (!response.ok || !runtime?.appId?.trim())
      throw new Error(body?.ResponseMetadata?.Error?.Message || 'Check RTC_APP_ID and the local API service.');
    config.loadConfiguration(runtime);
    loadedAppId = config.AppId;
  })().catch((error) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
