import './index';
import { ConfigFactory } from './config';
import { Provider } from './basic';
import { BYTE_PLUS_TTS_2_VOICE_TYPE } from './voiceChat/tts';
import { CALL_TYPE, setCallMode } from '@/app/base';

beforeEach(() => sessionStorage.clear());

test('loads the Pages RTC app and ModelArk endpoint at runtime', () => {
  const config = new ConfigFactory();
  config.loadConfiguration({
    appId: 'cloud-app', endpointId: 'cloud-endpoint', sessionDuration: 90, customLlmUrl: 'https://llm.example.com',
  });
  expect(config.sessionDuration).toBe(90);
  expect(config.CustomModelURL).toBe('https://llm.example.com');
  expect(config.AppId).toBe('cloud-app');
  expect(config.config.Config.LLMConfig.EndPointId).toBe('cloud-endpoint');
});

function runtime() {
  return {
    appId: 'legacy-app', configured: true,
    configuration: { llm: { model: 'chosen-model' }, features: { vision: true } },
    request: {
      AppId: 'saved-app', UserId: 'saved-user',
      AgentConfig: { UserID: 'guide', TargetUserID: ['saved-user'], WelcomeMessage: 'Hello', ServerMessageURLForRTS: 'https://example.com/events' },
      Config: {
        ASRConfig: { Provider: 'GoogleV2', ProviderParams: { RecognizerPath: 'projects/p/locations/l/recognizers/r', LanguageCodes: ['en-GB'], Model: 'chosen-asr' } },
        LLMConfig: { Provider: 'BytePlus', EndPointId: 'ep-guide', SystemMessages: ['A guide'], MaxCompletionTokens: 4096,
          VisionConfig: { Enable: true, SnapshotConfig: { StreamType: 1, Height: 720 } },
          MCP: [{ Name: 'museum', URL: 'https://example.com/sse', InterestedTools: ['find_exhibit'] }] },
        TTSConfig: { Provider: 'BytePlus', ProviderParams: { ResourceId: 'seed-tts-2.0', audio: { voice_type: 'voice-id', speech_rate: 10 } } },
        SubtitleConfig: { SubtitleMode: 1 }, InterruptMode: 1,
      },
    },
  };
}

test('saved configuration populates existing settings and preserves the public request', () => {
  const factory = new ConfigFactory();
  const data = runtime();
  factory.loadConfiguration(data);
  expect(factory.AppId).toBe('saved-app');
  expect(factory['Provider.ASR']).toBe(Provider.GoogleAsrV2);
  expect(factory['Provider.LLM']).toBe(Provider.Byteplus);
  expect(factory['Provider.TTS']).toBe(Provider.Byteplus);
  expect(factory.endPointId).toBe('ep-guide');
  expect(factory.voice).toBe('voice-id');
  expect(factory.interruptMode).toBe(false);
  expect(factory.SupportsVision).toBe(true);
  expect(factory.config.Config).toEqual(data.request.Config);
  expect(factory.config.AgentConfig).toEqual({ ...data.request.AgentConfig, TargetUserID: [factory.UserId] });
  expect(factory.config.TaskId).toBe(factory.UserId);
  expect(factory.config.UserId).toBeUndefined();
  expect(data.request.UserId).toBe('saved-user');
});

test('existing settings edits preserve unrelated provider fields and MCP tools', () => {
  const factory = new ConfigFactory();
  factory.loadConfiguration(runtime());
  factory.SystemMessages = ['Updated guide'];
  factory.WelcomeMessage = 'Welcome back';
  factory.voice = BYTE_PLUS_TTS_2_VOICE_TYPE.Stokie;
  factory.AsrLanguage = 'fr-FR';
  factory.VisionSourceType = 0;
  factory.CustomMcpList = [{ Name: 'museum', URL: 'https://example.com/new-sse' }];
  factory.interruptMode = true;
  const request = factory.config;
  expect(request.Config.LLMConfig).toMatchObject({ SystemMessages: ['Updated guide'], MaxCompletionTokens: 4096,
    VisionConfig: { Enable: true, SnapshotConfig: { StreamType: 0, Height: 720 } },
    MCP: [{ Name: 'museum', URL: 'https://example.com/new-sse', InterestedTools: ['find_exhibit'] }] });
  expect(request.Config.TTSConfig.ProviderParams.audio).toMatchObject({ voice_type: factory.voice, speech_rate: 10 });
  expect(request.Config.ASRConfig.ProviderParams).toEqual({ RecognizerPath: 'projects/p/locations/l/recognizers/r', LanguageCodes: ['fr-FR'], Model: 'chosen-asr' });
  expect(request.Config.InterruptMode).toBe(0);
  expect(request.AgentConfig.WelcomeMessage).toBe('Welcome back');
});

test('changing a provider uses its existing Demo adapter', () => {
  const factory = new ConfigFactory();
  factory.loadConfiguration(runtime());
  factory['Provider.TTS'] = Provider.OpenAI;
  const params = factory.config.Config.TTSConfig;
  expect(params.Provider).toBe('OpenAI');
  expect(params.ProviderParams.ResourceId).toBeUndefined();
  expect(params.ProviderParams.Model).toBe('tts-1');
});

test('Seed pass-through voice edits keep JSON options', () => {
  const data = runtime();
  data.request.Config.TTSConfig.ProviderParams = { ResourceId: 'seed-tts-2.0', SeedTTSParameters: JSON.stringify({ req_params: { speaker: 'saved-voice', audio_params: { speech_rate: 10 } } }) };
  const factory = new ConfigFactory();
  factory.loadConfiguration(data);
  factory.voice = BYTE_PLUS_TTS_2_VOICE_TYPE.Stokie;
  const params = factory.config.Config.TTSConfig.ProviderParams;
  expect(JSON.parse(params.SeedTTSParameters).req_params).toEqual({ speaker: factory.voice, audio_params: { speech_rate: 10 } });
  expect(params.audio).toBeUndefined();
});

test('an existing voice choice can replace a saved custom voice', () => {
  const factory = new ConfigFactory();
  factory.loadConfiguration(runtime());
  factory.voice = BYTE_PLUS_TTS_2_VOICE_TYPE.Pearl;
  expect(factory.config.Config.TTSConfig.ProviderParams.audio.voice_type).toBe(factory.voice);
});

test('Realtime keeps its root configuration and original mode switching', () => {
  const factory = new ConfigFactory();
  const LLMConfig = { Provider: 'openai', Voice: 'alloy', Instructions: 'A guide', Temperature: 0.7 };
  factory.loadConfiguration({ configured: true, request: { AppId: 'app', AgentConfig: { UserId: 'bot' }, LLMConfig } });
  factory.SystemMessages = ['Updated'];
  expect(factory.config.LLMConfig).toEqual({ ...LLMConfig, Instructions: 'Updated' });
  expect(factory.config.AgentConfig.UserId).toBe('bot');
  expect(factory.config.Config).toBeUndefined();
  setCallMode(CALL_TYPE.VOICE_CHAT);
  expect(factory.config.Config).toBeDefined();
  expect(factory.config.LLMConfig).toBeUndefined();
});

test('legacy and partial configuration keep the existing page and report recovery', () => {
  const factory = new ConfigFactory();
  factory.loadConfiguration({ appId: 'legacy', configured: false });
  expect(factory.AppId).toBe('legacy');
  expect(factory['Provider.LLM']).toBe(Provider.Byteplus);
  expect(() => factory.loadConfiguration({ configured: true, request: null, readiness: { field: 'onboarding.asr.provider', message: 'Choose an ASR provider.' } })).toThrow(/onboarding.asr.provider.*Choose an ASR provider.*Skill/);
});

test('Realtime avatar can be turned off through the existing provider setting', () => {
  const factory = new ConfigFactory();
  factory.loadConfiguration({ configured: true, request: { AppId: 'app', LLMConfig: { Provider: 'openai', Voice: 'alloy' }, AvatarConfig: { Enabled: true, AvatarRole: 'saved-avatar' } } });
  factory['Provider.Avatar'] = Provider.None;
  expect(factory.config.AvatarConfig).toBeUndefined();
});

test('Google can switch to a custom LLM despite the shared wire mode', () => {
  const data = runtime();
  data.request.Config.LLMConfig = { Provider: 'Google', Mode: 'CustomLLM', ModelName: 'chosen-model', SystemMessages: ['Guide'] };
  const factory = new ConfigFactory();
  factory.loadConfiguration(data);
  expect(factory['Provider.LLM']).toBe(Provider.Google);
  factory['Provider.LLM'] = Provider.CustomLLM;
  factory.CustomModelURL = 'https://example.com/chat';
  expect(factory.config.Config.LLMConfig).toMatchObject({ Mode: 'CustomLLM', Url: 'https://example.com/chat' });
  expect(factory.config.Config.LLMConfig.Provider).toBeUndefined();
});

test.each(['BytePlus', 'byteplus_Bidirectional_streaming'])('cloned %s voices can switch to an existing system voice', (provider) => {
  const data = runtime();
  data.request.Config.TTSConfig = { Provider: provider, ProviderParams: { ResourceId: 'seed-icl-2.0', SeedTTSParameters: JSON.stringify({ req_params: { speaker: 'S_custom', audio_params: { speech_rate: 10 } } }) } };
  const factory = new ConfigFactory();
  factory.loadConfiguration(data);
  factory.voice = BYTE_PLUS_TTS_2_VOICE_TYPE.Pearl;
  const params = factory.config.Config.TTSConfig.ProviderParams;
  expect(params.ResourceId).toBe('seed-tts-2.0');
  expect(JSON.parse(params.SeedTTSParameters).req_params).toEqual({ speaker: factory.voice, audio_params: { speech_rate: 10 } });
  expect(params.Voice).toBeUndefined();
});
