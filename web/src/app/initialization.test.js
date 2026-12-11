import { beforeEach, expect, test, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  sessionStorage.clear();
});

test.each(['./index', '../config/config'])('initializes through %s before loading settings', async (entry) => {
  await import(entry);
  const { CALL_TYPE, getCallMode, setCallMode } = await import('./base');
  const { default: config, ModeOptions, PROMPT } = await import('../config');
  expect(getCallMode()).toBe(CALL_TYPE.VOICE_CHAT);
  expect(ModeOptions[CALL_TYPE.VOICE_CHAT]).toBe('Cascading Solution');
  expect(config.SystemMessages).toEqual([PROMPT.DEFAULT]);
  expect(config.config.Config.ASRConfig.Provider).toBe('BytePlus');
  setCallMode(CALL_TYPE.REAL_TIME);
  expect(config.config.LLMConfig.Provider).toBe('openai');
  expect(config.config.Config).toBeUndefined();
});
