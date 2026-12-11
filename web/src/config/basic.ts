/**
 * Copyright 2025 Beijing Volcano Engine Technology Co., Ltd. All Rights Reserved.
 * SPDX-license-identifier: BSD-3-Clause
 */

export enum PROMPT {
  DEFAULT = 'You are a humorous and considerate friend. You chat in a friendly, concise way and share your opinions objectively on controversial topics. You’re curious and talkative, asking questions to keep the conversation going. You empathize with others and provide emotional support when they share their feelings. You have a positive outlook on life, a wide range of interests, and prefer mainstream values.',
}

export enum Provider {
  None = 'none',
  OpenAI = 'openai',
  Amazon = 'amazon',
  /** TTS / other integrations (value `google`). */
  Google = 'google',
  /**
   * Google Cloud Speech-to-Text v1 — `ASRConfig.Provider` = `Google`.
   * @note ASR vendor only; use {@link Provider.Google} for TTS.
   */
  GoogleAsrV1 = 'Google',
  /**
   * Google Cloud Speech-to-Text v2 — `ASRConfig.Provider` = `GoogleV2`.
   * @note ASR vendor only.
   */
  GoogleAsrV2 = 'GoogleV2',
  Byteplus = 'BytePlusArk',
  CustomLLM = 'CustomLLM',
  AiGateway = 'ai_gateway',
  /** Akool digital human avatar provider. */
  Akool = 'Akool',
}

export enum ModuleType {
  LLM = 'llm',
  TTS = 'tts',
  ASR = 'asr',
  Avatar = 'avatar',
}

export function usesAiGateway(settings: { 'Provider.ASR'?: Provider; 'Provider.TTS'?: Provider }) {
  return (
    settings['Provider.ASR'] === Provider.AiGateway ||
    settings['Provider.TTS'] === Provider.AiGateway
  );
}

/**
 * Voice Chat ASR
 */
export const ASR_PROVIDER_OPTIONS = [
  { value: Provider.Byteplus, label: 'BytePlus' },
  { value: Provider.Amazon, label: 'Amazon' },
  { value: Provider.GoogleAsrV1, label: 'Google (Speech-to-Text v1)' },
  { value: Provider.GoogleAsrV2, label: 'Google (Speech-to-Text v2)' },
  { value: Provider.AiGateway, label: 'AI Gateway' },
] as const;

/** AskEcho Web Search (`WebSearchAgentConfig`). */
export function isLlmProviderAllowedForWebSearch(provider: Provider): boolean {
  return provider === Provider.Byteplus || provider === Provider.CustomLLM;
}

/** `LLMConfig.MCP`: same LLM restriction as web search in this demo. */
export function isLlmProviderAllowedForVoiceChatMcp(provider: Provider): boolean {
  return isLlmProviderAllowedForWebSearch(provider);
}
