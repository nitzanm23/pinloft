# PinLoft API (`@pinloft/server`)

The Express API behind [PinLoft](../README.md). It is the only part that talks to an AI provider: the browser sends it a conversation or an image prompt, and it validates the request, applies the limits, calls the provider with keys only the server knows, and streams the answer back.

[Run it](#run-it) · [Settings](#settings) · [How a request flows](#how-a-request-flows) · [API](#api) · [Providers](#providers) · [Protection](#protection) · [Tests](#tests) · [Deployment](#deployment)

---

## Run it

From the repository root (the workspaces share one `node_modules`):

```bash
npm ci
npm run setup        # creates server/.env from .env.example, once
npm run dev:server   # the API alone on http://localhost:3001, restarting on changes
```

`npm run dev` starts the API and the client together. Without a `server/.env`, or with `AI_PROVIDER=mock`, the API runs the **mock provider**: no account, no key, and replies that explain what happened to the request instead of answering it.

Node runs the TypeScript directly (type stripping, Node 22.18+ or 24), so there is no build step and no compiled copy. `server/.env` is read by `src/index.ts` when the file exists. Variables already set in the environment, as on Render, take precedence. After editing `.env`, restart the server.

## Settings

Every setting is read once at startup by [`src/config.ts`](src/config.ts) and validated with Zod. A wrong value stops the server with a message that names it. [`.env.example`](.env.example) lists them all.

| Variable                                        | Default             | Purpose                                                                                                      |
| ----------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `PORT`                                          | `3001`              | The port to listen on (Render sets it)                                                                       |
| `CLIENT_ORIGIN`                                 | empty               | Browser origins allowed by CORS, comma-separated. Outside production, ports 5173 and 4173 are always allowed |
| `TRUST_PROXY`                                   | `0`                 | Proxy hops in front of the server (`1` on Render), so rate limits see the visitor's address                  |
| `AI_PROVIDER`                                   | `mock`              | `mock`, `cloudflare`, or `huggingface`                                                                       |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` |                     | Required for `cloudflare`                                                                                    |
| `HF_TOKEN`                                      |                     | Required for `huggingface`                                                                                   |
| `HF_IMAGE_PROVIDER`                             | `auto`              | Which Hugging Face partner runs image models                                                                 |
| `CHAT_MODELS`, `IMAGE_MODELS`                   | the provider's list | Comma-separated model ids. The first is the default                                                          |
| `DAILY_CHAT_LIMIT`, `DAILY_IMAGE_LIMIT`         | `400`, `60`         | Requests the whole server accepts per day (`0` for no limit)                                                 |

## How a request flows

The code is layered so each part has one job, and the order of the gates is visible in one file:

```text
src/
├── index.ts            # reads server/.env, loads the config, starts, shuts down gracefully
├── app.ts              # the Express app: security headers, CORS, body limit, /api, errors
├── config.ts           # the environment, validated with Zod; default models per provider
├── errors.ts           # AppError (safe to show) and the translation of provider failures
├── routes/api.ts       # every endpoint: its middleware, in order, then its controller
├── middleware/         # validate (Zod), models (offered models only), limits, errors, request log
├── controllers/        # system (health, config), chat (streaming), images
├── lib/                # request-signal: cancel on disconnect or timeout
└── providers/          # the AiProvider interface and its implementations
```

A generation request passes four gates before any provider is called, then the controller answers:

```text
POST /api/chat
  → rateLimits.chat()            20 per minute per address
  → validateBody(chatRequestSchema)   the shared contract; unknown fields are refused
  → offeredModel(config.chatModels)   only a model this server lists
  → budget.take("chat")          the server's daily allowance
  → chat.stream                  provider.streamChat → text/event-stream
```

Controllers know nothing about Cloudflare or Hugging Face: they call an `AiProvider`. Routes know nothing about streaming: they only wire middleware to controllers. Errors from any layer reach [`middleware/errors.ts`](src/middleware/errors.ts), which sends them in one shape.

**Cancellation.** Each provider call gets a signal from [`lib/request-signal.ts`](src/lib/request-signal.ts) that aborts when the browser goes away (Stop, a closed tab) or the call runs too long (2 minutes for chat, 100 seconds for images). The provider request is aborted with it, so nobody pays for a reply nobody reads.

## API

| Method | Path          | Body                                 | Answer                                                       |
| ------ | ------------- | ------------------------------------ | ------------------------------------------------------------ |
| GET    | `/api/health` |                                      | `{ "status": "ok" }`, `Cache-Control: no-store`              |
| GET    | `/api/config` |                                      | The provider and the chat and image models it offers         |
| POST   | `/api/chat`   | `{ messages, model?, temperature? }` | `text/event-stream`: `start`, `delta`..., then `done`        |
| POST   | `/api/images` | `{ prompt, model? }`                 | The image bytes with their real type. The model in `X-Model` |

The shapes are defined once, in [`@pinloft/shared`](../shared/README.md). A chat stream sends one JSON payload per event:

```text
data: {"type":"start","model":"@cf/google/gemma-4-26b-a4b-it"}

data: {"type":"delta","text":"Server-Sent "}

data: {"type":"delta","text":"Events are..."}

data: {"type":"done","finishReason":"stop"}
```

### Errors

Every error is `{ "error": { "code": "...", "message": "..." } }`, with a message written for the person using the app. Raw provider responses are logged, never sent. A failure before the first byte is an ordinary HTTP error. A failure mid-reply arrives as a final `{"type":"error",...}` event, because the status was already sent.

| Code                | Status | When                                                       |
| ------------------- | ------ | ---------------------------------------------------------- |
| `invalid_request`   | 400    | The body breaks the contract, or names a model not offered |
| `not_found`         | 404    | No such endpoint                                           |
| `payload_too_large` | 413    | The body is over 128 KB                                    |
| `rate_limited`      | 429    | Too many requests from one address this minute             |
| `daily_limit`       | 429    | The server's daily allowance is used up                    |
| `provider_busy`     | 429    | The provider is rate limiting (its 429)                    |
| `model_unavailable` | 502    | The provider rejected the model or request (400, 404, 422) |
| `provider_error`    | 502    | Any other provider failure                                 |
| `provider_auth`     | 503    | The provider rejected the key (401, 403)                   |
| `provider_quota`    | 503    | The provider's allowance or credits are used up (402)      |
| `provider_timeout`  | 504    | The provider took too long                                 |
| `internal_error`    | 500    | A bug. Logged with its stack                               |

## Providers

[`providers/types.ts`](src/providers/types.ts) defines the interface every provider implements:

```ts
interface AiProvider {
  streamChat(request: ChatCall): Promise<AsyncIterable<ChatChunk>>; // rejects before streaming
  generateImage(request: ImageCall): Promise<GeneratedImage>;
}
```

| Provider      | Chat                                                                         | Images                                          |
| ------------- | ---------------------------------------------------------------------------- | ----------------------------------------------- |
| `cloudflare`  | Workers AI's OpenAI-compatible endpoint (Gemma 4, Llama 3.3, GPT-OSS, Qwen3) | `/ai/run/<model>` (FLUX.1 schnell, base64 JSON) |
| `huggingface` | The Hugging Face router, also OpenAI-compatible                              | `@huggingface/inference` `textToImage`          |
| `mock`        | A reply describing the request, streamed word by word                        | A generated SVG pattern                         |

Cloudflare and Hugging Face share [`openai-compatible.ts`](src/providers/openai-compatible.ts), one small client that streams Chat Completions and falls back to a JSON answer. [`image-type.ts`](src/providers/image-type.ts) checks an image's real type from its first bytes rather than trusting a header.

To add a provider: implement `AiProvider` in `providers/`, add its id to the provider list in `configResponseSchema` (shared), add its settings and default models to `config.ts`, and return it from `createProvider`.

## Protection

The demo is public, so the API protects its free allowances and its visitors:

- **Rate limits** per address ([express-rate-limit](https://github.com/express-rate-limit/express-rate-limit)): 120 API requests, 20 chats, and 6 images per minute.
- **A daily budget** for the whole server, so one busy day cannot use up the provider's free allowance. It resets at midnight UTC.
- **Validation** with the shared schemas: strict objects, size limits on every string and list, a 128 KB body limit.
- **CORS** allows only the configured origins, **Helmet** sets the security headers, and image answers carry their own `Content-Security-Policy`.
- **`trust proxy`** is set from `TRUST_PROXY`, so limits count visitors, not Render's proxy.
- **Request logs** record method, path, status, and duration, never bodies.

## Tests

`npm test` from the root runs these with the rest of the suite. No test calls a real provider: the app is built with fake providers, and the providers are tested against a fake `fetch` that answers like the real APIs.

| File                      | Tests | What it checks                                                                                                                                          |
| ------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/api.test.ts`       | 11    | The real Express app: health and config (no secrets), streaming, validation, error translation, a failure mid-reply, cancellation, images, limits, CORS |
| `tests/providers.test.ts` | 13    | The OpenAI-compatible stream and its JSON fallback, Cloudflare's image envelope, Hugging Face's errors, the mock provider, the configuration            |

Some tests run several cases each, so Vitest reports 29 in all.

## Deployment

[`render.yaml`](../render.yaml) at the root describes the service as a Render Blueprint: Node 24, installing and starting only the server workspace, the health check at `/api/health`, `TRUST_PROXY=1`, the daily limits, and the Cloudflare keys entered in the dashboard (never in the repository). Render redeploys only when `server/`, `shared/`, the root `package.json`, the lockfile, or `render.yaml` change. On the free plan the instance sleeps after 15 minutes without requests. The client shows that it is waking the server.
