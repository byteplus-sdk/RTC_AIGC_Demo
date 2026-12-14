# BytePlus RTC Conversational AI Demo

Talk to an AI agent in your browser, or share your screen and ask it to explain
what you see. This Next.js demo supports OpenAI Realtime and a Flexible mode
where you choose the speech recognition, language model, and text-to-speech providers.

[Try the online demo](https://demo.byteplus.com/rtc/solution/aigc) · [CLI setup](#cli-setup) · [Manual setup](#manual-setup) · [IGA Pages](#deploy-to-byteplus-iga-pages)

## Setup and configuration

Use Node.js 22 (>=22.13) and npm 10. Choose one setup path below.

### CLI setup

The CLI saves your RTC settings and your choices for Flexible (model and speech resources), Realtime (OpenAI API key), or both in `.env.local`.

The BytePlus conversational AI Skill guides ASR, LLM, TTS, avatar, and feature choices. Saved project configuration loads when the page opens; use **Configure** or the Skill to change these settings. This workflow requires convo-cli 0.0.1 or later with `config show --runtime`.

```shell
npm install -g @byteplus/convo-cli
convo-cli auth login --browser=open
convo-cli agent resources --write
convo-cli dev
```

> Leave `BYTEPLUS_ACCESS_KEY_ID`, `BYTEPLUS_SECRET_ACCESS_KEY`, and `BYTEPLUS_MODEL_API_KEY` empty — the CLI signs requests with temporary credentials and resolves your ModelArk key (`BYTEPLUS_MODEL_API_KEY_ID`) at runtime.

### Manual setup

From the cloned Demo root, install dependencies and create your local configuration.

```shell
nvm use
npm run setup
cp .env.example .env.local
```

Fill in the shared settings and the credentials for your chosen mode in `.env.local`.

```dotenv
# Both modes
RTC_APP_ID=
RTC_APP_KEY=
BYTEPLUS_ACCESS_KEY_ID=
BYTEPLUS_SECRET_ACCESS_KEY=

# Flexible (default) with ModelArk and BytePlus speech
BYTEPLUS_MODEL_ENDPOINT_ID=
BYTEPLUS_MODEL_API_KEY=
BYTEPLUS_SEED_SPEECH_APP_ID=
BYTEPLUS_SEED_SPEECH_ACCESS_TOKEN=

# Realtime
OPENAI_API_KEY=
```

For the BytePlus speech example, enable both ASR and TTS for your speech application.

For a custom LLM, set `CUSTOM_LLM_URL` to its exact HTTPS endpoint and `CUSTOM_LLM_API_KEY` to the corresponding credential.

Credential sources: [RTC console](https://console.byteplus.com/rtc/listRTC), [IAM key management](https://console.byteplus.com/iam/keymanage) and [ModelArk console](https://console.byteplus.com/ark/region:ark+ap-southeast-1/endpoint).
For other Flexible providers, see [.env.example](.env.example).

Start the demo:

```shell
npm run dev
```

## Make a call

Open the web URL printed in the terminal.

- **Flexible (default)** — Select **Call now**.
- **Realtime** — Open **Configure**, switch **Cascading Solution** to **End to End Solution**, then select **Apply** and **Call now**.

## Optional configuration

- **ModelArk.** Set the default Seed endpoint in `BYTEPLUS_MODEL_ENDPOINT_ID` or enter it in **Configure → Model endpoint ID**. To use multiple endpoints, set `BYTEPLUS_MODEL_ENDPOINTS` to a JSON map of model names to endpoint IDs.
- **Session duration.** `SESSION_DURATION_SECONDS` defaults to 1800.
- **Local services.** The web port starts at 3000 and the API defaults to 3001. Set `PORT` or `SERVER_PORT` to override them. Restart after editing `.env.local`. To run each service separately, use `npm run dev:server` and `npm run dev:web`. Check API availability with `GET /health`.

### AI Gateway (Flexible)

In `.env.local`, set the secure WebSocket URL (`wss://`) and key for each module you use:

```dotenv
ASR_GATEWAY_API_URL=
ASR_GATEWAY_API_KEY=
TTS_GATEWAY_API_URL=
TTS_GATEWAY_API_KEY=
```

In **Configure**, select **AI Gateway** for ASR or TTS. For TTS, enter a voice ID.
Pitch, speed and volume are optional. Enter extra data and headers as JSON objects.

## Validation and build

```shell
npm run typecheck
npm test
npm run build
```

Run `npm start` after building to serve the Next.js application and its API at
`/api`. The local build writes to `web/.next/`. For a separate API deployment,
set `REACT_APP_AIGC_PROXY_HOST` on both services and `DEMO_WEB_ORIGIN` on the
API server to the exact frontend origin. Rebuild after changing public settings.

## Deploy to BytePlus IGA Pages

With a configured upload project, ask the BytePlus conversational AI Skill:
“Deploy this RTC Demo to IGA Pages and give me the preview URL.”

### First deployment

1. Run `npm run setup` in the Demo root. The Web package includes the IGA CLI.
2. In `web/`, run `npm run iga -- whoami` and sign in with `npm run iga -- login` if needed.
   Link an existing upload project with `npm run iga -- pages link --project <name>`
   or create one with `npm run iga -- pages link --name <name>`. Select Node.js 22.
   Keep the association in `web/.iga/project.json`. Prebuilt deployments require an upload project.
3. Set the following runtime variables in the Pages console or use
   `npm run iga -- pages env add NAME` from `web/` for hidden input.

| Use | Variables |
| --- | --- |
| All deployments | `DEMO_ACCESS_PASSWORD`, `RTC_APP_ID`, `RTC_APP_KEY`, `BYTEPLUS_ACCESS_KEY_ID`, `BYTEPLUS_SECRET_ACCESS_KEY` |
| Flexible with ModelArk and BytePlus speech | `BYTEPLUS_MODEL_ENDPOINT_ID`, `BYTEPLUS_MODEL_API_KEY`, `BYTEPLUS_SEED_SPEECH_APP_ID`, `BYTEPLUS_SEED_SPEECH_ACCESS_TOKEN` |
| Realtime | `OPENAI_API_KEY` |

Use a unique random access password and dedicated credentials with limited permissions.
Anyone with the password can start billable calls. Keep local configuration in the
root `.env.local`. Pages reads its own runtime credentials. Select the desired
providers in **Configure** on the deployed site. Other providers are listed in
[.env.example](.env.example).

### Publish from the Demo root

```shell
npm run pages:deploy
```

The command checks the linked project and required variable names, builds
`web/.iga/`, tests the packaged server with temporary credentials and uploads
the verified output. For a local build and smoke test, run `npm run pages:build`.
Use `npm run build` again before serving the regular local production build.

Open the returned HTTPS URL and sign in as `demo` with `DEMO_ACCESS_PASSWORD`.
Verify **Configure**, the provider check and a call with an audible reply. End
the call. Redeploy after changing Pages variables.

## Troubleshooting

| Issue | Check |
| :-- | :-- |
| No response or stuck on "AI preparing..." | Review the provider check in the UI, credentials in `.env.local`, service activation, and quota. See the [setup guide](https://docs.byteplus.com/en/docs/byteplus-rtc/docs-1315561). |
| `token_error` | Check the token request in the browser's Network panel and the API logs. Confirm that the AppID, RoomId, and UserId match the token. |
| "The task has been started" | Stop the existing conversation before starting another with the same RoomId and UserId. |
| Microphone or camera unavailable | Check browser and operating system device permissions. |
| "Invalid 'Authorization' header" | Check `BYTEPLUS_ACCESS_KEY_ID` and `BYTEPLUS_SECRET_ACCESS_KEY` in `.env.local`. |

## Related documentation

- [Overview](https://docs.byteplus.com/en/docs/byteplus-rtc/docs-1310537)
- [Demo experience](https://docs.byteplus.com/en/docs/byteplus-rtc/docs-1310559)
- [Solution integration](https://docs.byteplus.com/en/docs/byteplus-rtc/docs-1310560)
- [API server](server/README.md)

## Security and privacy

See [SECURITY.md](SECURITY.md) for vulnerability reporting.

## Changelog

### OpenAPI Updates
Refer to [OpenAPI Updates](https://docs.byteplus.com/en/docs/byteplus-rtc/docs-116363) for updates related to Real-time Conversational AI.

### Release Notes

See the [Demo changelog](CHANGELOG.md).
