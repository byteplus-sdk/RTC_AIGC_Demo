/**
 * Copyright 2025 Beijing Volcano Engine Technology Co., Ltd. All Rights Reserved.
 * SPDX-license-identifier: BSD-3-Clause
 */
import { StreamIndex } from '@byteplus/rtc';
import { v4 as uuid } from 'uuid';
import { CALL_TYPE, getCallMode, isRealTimeCallMode, setCallMode } from '@/app/callMode';
import isEqual from 'lodash/isEqual';
import { RealTimeConfig } from './realTime';
import { VoiceChatManager } from './voiceChat';
import { isLlmProviderAllowedForWebSearch, ModuleType, Provider, PROMPT } from './basic';

import type { IVoiceType } from './voiceChat/tts';
import { BYTE_PLUS_VOICE_TYPE, BYTE_PLUS_TTS_2_VOICE_TYPE, getSeedTtsVersionFromVoice } from './voiceChat/tts';
import { ArkModel, ModelNames, THINKING_TYPE, isDeepThinkingMode, isVisionMode } from './voiceChat/llm';
import type { SeedVersion } from './voiceChat/seedVersion';
import type { LlmCustomMcpEntry } from './voiceChat/mcpManager';

export interface RuntimeConfiguration {
  appId?: string;
  endpointId?: string;
  modelEndpoints?: Record<string, string>;
  customLlmUrl?: string;
  sessionDuration?: number;
  configured?: boolean;
  configuration?: Record<string, any>;
  request?: Record<string, any> | null;
  readiness?: { field?: string; message?: string } | null;
  missing_env?: string[];
  missing_credentials?: string[];
}

function applyChanges(saved: any, before: any, after: any): any {
  if (isEqual(before, after)) return structuredClone(saved);
  if (!after || typeof after !== 'object') return after;
  if (Array.isArray(after))
    return after.map((item) =>
      item?.Name ? { ...saved?.find((entry: any) => entry.Name === item.Name), ...item } : item
    );
  if (before?.Provider !== after.Provider || before?.Mode !== after.Mode)
    return structuredClone(after);
  const result = structuredClone(saved || {});
  for (const key of new Set([...Object.keys(before || {}), ...Object.keys(after)])) {
    if (!(key in after)) delete result[key];
    else result[key] = applyChanges(result[key], before?.[key], after[key]);
  }
  return result;
}

export class ConfigFactory {
  #runtimeRequest?: Record<string, any>;

  #runtimeBaseline?: Record<string, any>;

  #runtimeMode?: CALL_TYPE;

  #runtimeModel?: string;

  #runtimeVoice?: string;

  #runtimeVision?: boolean;

  #runtimeProviders: Record<string, Provider> = {};

  #realTimeManager: RealTimeConfig;

  #voiceChatManager: VoiceChatManager;

  /**
   * @note AppId of the RTC
   * @refer https://docs.byteplus.com/en/docs/byteplus-rtc/docs-69865#step-3-create-a-byteplus-rtc-app-and-get-the-appid
   */
  AppId = 'Your AppId';

  sessionDuration?: number;

  /**
   * @note RTC RoomId
   *       You can use uuid() for random generation or customize it.
   */
  RoomId = uuid();

  /**
   * @note RTC UserId
   *       You can use uuid() for random generation or customize it.
   */
  UserId = uuid();

  /**
   * @note RTC Access Token
   *       You can generate it manually in the console for testing.
   *       Or leave it undefined, demo will generate it automatically by calling api (in src/lib/useCommon.ts), and this require your RTC_APP_KEY in /Server/sensitve.js.
   */
  Token = undefined;

  VisionSourceType = StreamIndex.STREAM_INDEX_MAIN;

  Model: string = ModelNames.Seed21Turbo;

  set CustomModelURL(value: string) {
    this.#voiceChatManager.llm.url = value;
  }

  get CustomModelURL() {
    return this.#voiceChatManager.llm.url;
  }

  ThinkingType = THINKING_TYPE.DISABLED;

  BotName = 'RobotMan_';

  WelcomeMessage = 'Welcome to use the virtual human model driven by BytePlus Video Cloud RTC';

  SystemMessages: string[] = [PROMPT.DEFAULT];

  constructor() {
    this.#realTimeManager = new RealTimeConfig();
    this.#voiceChatManager = new VoiceChatManager();
  }

  loadConfiguration(runtime: RuntimeConfiguration) {
    if (runtime.modelEndpoints) {
      for (const [name, id] of Object.entries(runtime.modelEndpoints)) {
        if (Object.hasOwn(ArkModel, name) && typeof id === 'string') ArkModel[name].endPointId = id;
      }
      if (Object.hasOwn(ArkModel, this.Model)) this.endPointId = ArkModel[this.Model].endPointId;
    }
    if (runtime.endpointId) this.endPointId = runtime.endpointId;
    if (runtime.customLlmUrl) this.CustomModelURL = runtime.customLlmUrl;
    if (runtime.sessionDuration && Number.isSafeInteger(runtime.sessionDuration) && runtime.sessionDuration > 0)
      this.sessionDuration = runtime.sessionDuration;
    if (runtime.appId && !process.env.REACT_APP_RTC_APP_ID &&
      (runtime.configured || !this.AppId || this.AppId === 'Your AppId')) this.AppId = runtime.appId;
    this.#runtimeRequest = undefined;
    if (!runtime.configured) return;
    if (!runtime.request) {
      const detail = [runtime.readiness?.field, runtime.readiness?.message,
        ...(runtime.missing_env || []), ...(runtime.missing_credentials || [])].filter(Boolean);
      throw new Error(`${detail.join(': ') || 'Complete the project configuration.'} Continue with the BytePlus conversational AI Skill.`);
    }
    const request = structuredClone(runtime.request);
    const realtime = Boolean(request.LLMConfig);
    setCallMode(realtime ? CALL_TYPE.REAL_TIME : CALL_TYPE.VOICE_CHAT);
    this.#runtimeMode = getCallMode();
    this.AppId = request.AppId || this.AppId;
    const config = request.Config || {};
    const llm = realtime ? request.LLMConfig : config.LLMConfig || {};
    const asr = config.ASRConfig || {};
    const tts = config.TTSConfig || {};
    const provider = (value: string, asrModule = false): Provider =>
      value === 'BytePlus' || value === 'byteplus_Bidirectional_streaming' ? Provider.Byteplus :
      value === 'OpenAI' ? Provider.OpenAI :
      value === 'Amazon' ? Provider.Amazon :
      value === 'Google' && !asrModule ? Provider.Google : value as Provider;
    if (!realtime) {
      this['Provider.ASR'] = provider(asr.Provider, true);
      this['Provider.LLM'] = llm.Mode === 'CustomLLM' && !llm.Provider ? Provider.CustomLLM : provider(llm.Provider);
      this['Provider.TTS'] = provider(tts.Provider);
      this.endPointId = llm.EndPointId || llm.ModelName || '';
      this.Model = runtime.configuration?.llm?.model || this.endPointId;
      this.CustomModelURL = llm.Url || '';
      this.AsrLanguage = asr.ProviderParams?.Language || asr.ProviderParams?.LanguageCodes?.[0] || '';
      this.SeedAsrVersion = asr.ProviderParams?.ApiResourceId === 'volc.seedasr.sauc.duration' ? '2.0' : '1.0';
      this.CustomMcpList = llm.MCP || [];
      this.#voiceChatManager.webSearch.enabled = Boolean(config.WebSearchAgentConfig?.Enable);
      this.interruptMode = config.InterruptMode !== 1;
      this.ThinkingType = llm.ThinkingType || THINKING_TYPE.DISABLED;
      this.VisionSourceType = llm.VisionConfig?.SnapshotConfig?.StreamType || 0;
      for (const kind of ['ASR', 'TTS'] as const) {
        const speech = config[`${kind}Config`];
        if (speech?.Provider === Provider.AiGateway) {
          const params = speech.ProviderParams || {};
          const settings = { ...params,
            ExtraData: typeof params.ExtraData === 'string' ? params.ExtraData : JSON.stringify(params.ExtraData || {}),
            ExtraHeader: typeof params.ExtraHeader === 'string' ? params.ExtraHeader : JSON.stringify(params.ExtraHeader || {}),
          };
          this.aiGateway = { ...this.aiGateway, [kind]: settings };
        }
      }
    }
    const params = tts.ProviderParams || {};
    const seed = params.SeedTTSParameters ? JSON.parse(params.SeedTTSParameters) : {};
    this.voice = (realtime ? llm.Voice || 'alloy' :
      params.audio?.voice_type || seed.req_params?.speaker || params.VoiceSelection?.Name || params.VoiceID || params.Voice || '') as IVoiceType;
    if (!realtime) this.SeedTtsVersion = params.ResourceId?.endsWith('2.0') ? '2.0' : '1.0';
    this.SystemMessages = realtime ? [llm.Instructions || ''] : llm.SystemMessages || [];
    this.WelcomeMessage = request.AgentConfig?.WelcomeMessage || '';
    this.BotName = request.AgentConfig?.UserId || request.AgentConfig?.UserID || this.BotName;
    const avatar = realtime ? request.AvatarConfig : config.AvatarConfig;
    this['Provider.Avatar'] = avatar?.Enabled ? avatar.Provider || Provider.Byteplus : Provider.None;
    this.avatar = avatar?.ProviderParams?.AvatarId || avatar?.AvatarRole || '';
    this.#runtimeModel = this.Model;
    this.#runtimeVoice = this.voice;
    this.#runtimeVision = Boolean(runtime.configuration?.features?.vision && llm.VisionConfig?.Enable);
    this.#runtimeProviders = { ASR: this['Provider.ASR'], LLM: this['Provider.LLM'], TTS: this['Provider.TTS'] };
    this.#runtimeBaseline = structuredClone(this.config);
    this.#runtimeRequest = request;
  }

  get SupportsVision() {
    return this.#runtimeRequest && this.#runtimeModel === this.Model
      ? this.#runtimeVision : isVisionMode(this.Model);
  }

  #configuredRequest(generated: Record<string, any>) {
    const request = structuredClone(this.#runtimeRequest!);
    for (const key of ['Config', 'LLMConfig', 'AvatarConfig']) {
      if (key in generated)
        request[key] = applyChanges(request[key], this.#runtimeBaseline?.[key], generated[key]);
      else if (key in (this.#runtimeBaseline || {})) delete request[key];
    }
    if (request.Config) {
      for (const kind of ['ASR', 'LLM', 'TTS'] as const) {
        if (this[`Provider.${kind}`] !== this.#runtimeProviders[kind])
          request.Config[`${kind}Config`] = structuredClone(generated.Config[`${kind}Config`]);
      }
    }
    if (this.voice !== this.#runtimeVoice) {
      if (request.LLMConfig) request.LLMConfig.Voice = this.voice;
      else {
        const tts = request.Config.TTSConfig;
        const params = tts.ProviderParams;
        const seedProvider = ['BytePlus', 'byteplus_Bidirectional_streaming'].includes(tts.Provider);
        if (seedProvider && typeof params.SeedTTSParameters === 'string') {
          const seed = JSON.parse(params.SeedTTSParameters);
          (seed.req_params ||= {}).speaker = this.voice;
          params.SeedTTSParameters = JSON.stringify(seed);
          if (!this.#runtimeRequest?.Config.TTSConfig.ProviderParams.audio) delete params.audio;
        } else if (seedProvider) (params.audio ||= {}).voice_type = this.voice;
        else if (tts.Provider === 'Google') (params.VoiceSelection ||= {}).Name = this.voice;
        else params[tts.Provider === 'Amazon' ? 'VoiceID' : 'Voice'] = this.voice;
        if (seedProvider && [...Object.values(BYTE_PLUS_VOICE_TYPE), ...Object.values(BYTE_PLUS_TTS_2_VOICE_TYPE)].some((voice) => voice === this.voice))
          params.ResourceId = generated.Config.TTSConfig.ProviderParams.ResourceId;
      }
    }
    if (request.Config && this.#runtimeBaseline?.Config.AvatarConfig.Enabled !== generated.Config.AvatarConfig.Enabled)
      request.Config.SubtitleConfig.SubtitleMode = generated.Config.SubtitleConfig.SubtitleMode;
    request.AppId = this.AppId;
    request.RoomId = this.RoomId;
    request.TaskId = this.UserId;
    delete request.UserId;
    const agent = (request.AgentConfig ||= {});
    agent['UserId' in agent ? 'UserId' : 'UserID'] = this.BotName;
    agent['TargetUserId' in agent ? 'TargetUserId' : 'TargetUserID'] = [this.UserId];
    agent.WelcomeMessage = this.WelcomeMessage;
    return request;
  }

  get #manager() {
    return isRealTimeCallMode() ? this.#realTimeManager : this.#voiceChatManager;
  }

  set 'Provider.LLM'(value: Provider) {
    if (this.#manager instanceof RealTimeConfig) {
      return;
    }
    this.#manager.setProvider(ModuleType.LLM, value);
    if (!isLlmProviderAllowedForWebSearch(value)) {
      this.#voiceChatManager.webSearch.enabled = false;
    }
  }

  get 'Provider.LLM'() {
    return isRealTimeCallMode() ? Provider.OpenAI : this.#voiceChatManager.llm.provider;
  }

  set 'Provider.ASR'(value: Provider) {
    if (this.#manager instanceof RealTimeConfig) {
      return;
    }
    this.#manager.setProvider(ModuleType.ASR, value);
  }

  get 'Provider.ASR'() {
    return isRealTimeCallMode() ? Provider.OpenAI : this.#voiceChatManager.asr.provider;
  }

  set 'Provider.TTS'(value: Provider) {
    if (this.#manager instanceof RealTimeConfig) {
      return;
    }
    this.#manager.setProvider(ModuleType.TTS, value);
  }

  get 'Provider.TTS'() {
    return isRealTimeCallMode() ? Provider.OpenAI : this.#voiceChatManager.tts.provider;
  }

  get aiGateway() {
    return { ASR: this.#voiceChatManager.asr.aiGateway, TTS: this.#voiceChatManager.tts.aiGateway };
  }

  set aiGateway(value) {
    this.#voiceChatManager.asr.aiGateway = value.ASR;
    this.#voiceChatManager.tts.aiGateway = value.TTS;
  }

  set 'Provider.Avatar'(value: Provider) {
    if (this.#manager instanceof RealTimeConfig) {
      if (value === Provider.Akool) {
        return;
      }
      this.#realTimeManager.setProvider(ModuleType.Avatar, value);
      return;
    }
    this.#manager.setProvider(ModuleType.Avatar, value);
  }

  get 'Provider.Avatar'() {
    return isRealTimeCallMode()
      ? this.#realTimeManager.avatar.provider
      : this.#voiceChatManager.avatar.provider;
  }

  set voice(value: IVoiceType) {
    this.#manager.voice = value;
    if (!isRealTimeCallMode() && this.#voiceChatManager.tts.provider === Provider.Byteplus) {
      this.#voiceChatManager.tts.seedTtsVersion = getSeedTtsVersionFromVoice(value);
    }
  }

  get voice() {
    return this.#manager.voice;
  }

  set avatar(value) {
    if (isRealTimeCallMode()) {
      this.#realTimeManager.avatarRoleId = value;
      return;
    }
    this.#voiceChatManager.avatarRoleId = value;
  }

  get avatar() {
    return isRealTimeCallMode()
      ? this.#realTimeManager.avatarRoleId
      : this.#voiceChatManager.avatarRoleId;
  }

  set endPointId(value: string) {
    if (isRealTimeCallMode()) {
      return;
    }
    this.#voiceChatManager.endPointId = value;
  }

  get endPointId() {
    return isRealTimeCallMode() ? '' : this.#voiceChatManager.endPointId;
  }

  set BackgroundUrl(value: string) {
    if (isRealTimeCallMode()) {
      this.#realTimeManager.avatar.backgroundUrl = value;
      return;
    }
    this.#voiceChatManager.avatar.backgroundUrl = value;
  }

  get BackgroundUrl() {
    if (!isRealTimeCallMode() && this.#voiceChatManager.avatar.provider === Provider.Akool) {
      return '';
    }
    return isRealTimeCallMode()
      ? this.#realTimeManager.avatar.backgroundUrl
      : this.#voiceChatManager.avatar.backgroundUrl;
  }

  set SeedAsrVersion(value: SeedVersion) {
    if (isRealTimeCallMode()) {
      return;
    }
    this.#voiceChatManager.asr.seedAsrVersion = value;
  }

  get SeedAsrVersion(): SeedVersion {
    return isRealTimeCallMode() ? '2.0' : this.#voiceChatManager.asr.seedAsrVersion;
  }

  set SeedTtsVersion(value: SeedVersion) {
    if (isRealTimeCallMode()) {
      return;
    }
    this.#voiceChatManager.tts.seedTtsVersion = value;
  }

  get SeedTtsVersion(): SeedVersion {
    return isRealTimeCallMode() ? '2.0' : this.#voiceChatManager.tts.seedTtsVersion;
  }

  set LLMWebSearchEnabled(value: boolean) {
    if (isRealTimeCallMode()) {
      this.#voiceChatManager.webSearch.enabled = false;
      return;
    }
    if (value && !isLlmProviderAllowedForWebSearch(this.#voiceChatManager.llm.provider)) {
      this.#voiceChatManager.webSearch.enabled = false;
      return;
    }
    this.#voiceChatManager.webSearch.enabled = value;
  }

  get LLMWebSearchEnabled() {
    return isRealTimeCallMode() ? false : this.#voiceChatManager.webSearch.enabled;
  }

  set CustomMcpList(value: LlmCustomMcpEntry[]) {
    if (isRealTimeCallMode()) {
      this.#voiceChatManager.mcp.customMcpList = [];
      return;
    }
    this.#voiceChatManager.mcp.customMcpList = Array.isArray(value) ? value : [];
  }

  get CustomMcpList(): LlmCustomMcpEntry[] {
    return isRealTimeCallMode() ? [] : this.#voiceChatManager.mcp.customMcpList;
  }

  set AsrLanguage(value: string) {
    this.#voiceChatManager.asr.language = value;
  }

  get AsrLanguage() {
    return this.#voiceChatManager.asr.language;
  }

  set interruptMode(value: boolean) {
    this.#voiceChatManager.interruptMode = value;
  }

  get interruptMode() {
    return this.#voiceChatManager.interruptMode;
  }

  get AvatarEnable() {
    return isRealTimeCallMode()
      ? this.#realTimeManager.avatar.provider !== Provider.None
      : this.#voiceChatManager.avatar.provider !== Provider.None;
  }

  get subtitleMode() {
    return this.#runtimeRequest && this.#runtimeMode === getCallMode()
      ? this.config.Config?.SubtitleConfig?.SubtitleMode ?? 0
      : isRealTimeCallMode() ? 0 : this.#voiceChatManager.subtitleMode;
  }

  /**
   * @refer
   * - Flexible mode(VoiceChat): https://docs.byteplus.com/en/docs/byteplus-rtc/docs-1558163
   * - Realtime mode(OpenAI): https://docs.byteplus.com/en/docs/byteplus-rtc/docs-1316257
   */
  get config(): Record<string, any> {
    this.#manager.systemMessages = this.SystemMessages;
    const params = {
      AppId: this.AppId,
      RoomId: this.RoomId,
      TaskId: this.UserId,
      AgentConfig: {
        ...(isRealTimeCallMode()
          ? { UserId: this.BotName }
          : { UserID: this.BotName, EnableConversationStateCallback: true }),
        /**
         * @note UserId of the client
         */
        TargetUserID: [this.UserId],
        WelcomeMessage: this.WelcomeMessage,
      },
      ...this.#manager.config,
    };
    if ('Config' in params) {
      if (this['Provider.LLM'] === Provider.Byteplus && isDeepThinkingMode(this.Model)) {
        Object.assign(params.Config.LLMConfig, { ThinkingType: this.ThinkingType });
      }
      Object.assign(params.Config.LLMConfig, {
        VisionConfig: {
          Enable:
            isVisionMode(this.Model) &&
            !this.LLMWebSearchEnabled &&
            !this.CustomMcpList.some((item) => item.URL?.trim()),
          SnapshotConfig: {
            StreamType: this.VisionSourceType,
            Height: 480,
            Interval: 1000,
            ImagesLimit: 1,
          },
        },
      });
    }
    return this.#runtimeRequest && this.#runtimeMode === getCallMode()
      ? this.#configuredRequest(params) : params;
  }
}
