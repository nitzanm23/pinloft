# PinLoft contract (`@pinloft/shared`)

The agreement between the [PinLoft client](../client/README.md) and the [PinLoft API](../server/README.md): every request, response, stream event, error code, and size limit, defined once as Zod schemas and constants. The server validates request bodies with these schemas. The client validates every response and every stream event with the same ones. A change that would break one side fails a test or the type check, not a user.

[Usage](#usage) · [Schemas](#schemas) · [Limits](#limits) · [Server-Sent Events](#server-sent-events) · [Changing the contract](#changing-the-contract) · [Tests](#tests)

---

## Usage

The package is a workspace inside this repository, not published to npm. Both sides import its TypeScript source directly (`"exports": { ".": "./src/index.ts" }`): Node runs it with type stripping, and Vite bundles it into the client. There is no build step and nothing to keep in sync.

```ts
import {
  chatRequestSchema,
  MAX_MESSAGE_CHARS,
  readSseData,
} from "@pinloft/shared";
```

## Schemas

All in [`src/schemas.ts`](src/schemas.ts), each with its inferred TypeScript type:

| Schema                 | Type             | Describes                                                                    |
| ---------------------- | ---------------- | ---------------------------------------------------------------------------- |
| `chatRequestSchema`    | `ChatRequest`    | `POST /api/chat`: messages (ending with the user's), model, temperature      |
| `imageRequestSchema`   | `ImageRequest`   | `POST /api/images`: prompt and model                                         |
| `configResponseSchema` | `ConfigResponse` | `GET /api/config`: the provider, and the chat and image models with defaults |
| `healthResponseSchema` |                  | `GET /api/health`                                                            |
| `streamEventSchema`    | `StreamEvent`    | One chat stream event: `start`, `delta`, `done`, or `error`                  |
| `apiErrorSchema`       | `ApiError`       | `{ error: { code, message } }`, with `code` from `errorCodes`                |

Request schemas are **strict objects**: a field the server does not know is refused rather than silently passed on to a provider. Response schemas are ordinary objects, so the server can add a field without breaking a client that is still open in someone's tab.

## Limits

[`src/limits.ts`](src/limits.ts) holds the numbers both sides enforce: the client stops the user early with a clear message, and the server refuses anything over them regardless.

| Constant                 | Value    | Meaning                                                  |
| ------------------------ | -------- | -------------------------------------------------------- |
| `MAX_CHAT_MESSAGES`      | 40       | Messages in one chat request                             |
| `MAX_MESSAGE_CHARS`      | 12,000   | Characters in one message                                |
| `MAX_CONTEXT_CHARS`      | 24,000   | Characters of conversation sent as context, newest first |
| `MAX_IMAGE_PROMPT_CHARS` | 2,000    | Characters in an image prompt                            |
| `MAX_SYSTEM_CHARS`       | 2,000    | Characters in a persona's instruction                    |
| `TEMPERATURE`            | 0 to 1.5 | The range, with 0.7 as the default                       |
| `MAX_OUTPUT_TOKENS`      | 1,024    | The longest reply the server asks a model for            |

## Server-Sent Events

[`src/sse.ts`](src/sse.ts) writes and reads the `text/event-stream` format, so the server's writer and the client's reader cannot disagree:

- `formatSseData(payload)` turns one JSON payload into an event (`data: {...}\n\n`).
- `readSseData(stream)` is an async generator that yields the data of each event in a byte stream. Chunks can split anywhere, so it buffers until an event is complete, decodes with `TextDecoder` in streaming mode (a Hebrew letter or an emoji split between two chunks stays intact), accepts `\n`, `\r\n`, and `\r` line endings, joins multi-line data, and skips comments and other fields.

The server uses `readSseData` on its AI provider's stream and `formatSseData` on its own. The client reads the server's stream with the same `readSseData`.

## Changing the contract

1. Change the schema or limit here.
2. Run `npm run typecheck`: every place on both sides that no longer fits is a type error.
3. Update the server (validation happens through the schema automatically) and the client.
4. Add or adjust a case in `tests/contract.test.ts`.

Adding an optional field to a response is safe for clients already open. Renaming or removing one, or tightening a request, needs both sides deployed together.

## Tests

| File                     | Tests | What it checks                                                                                                                                                                |
| ------------------------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/contract.test.ts` | 7     | Requests the client sends are accepted, and what must never reach a provider is refused. The SSE reader is tested across split chunks, CRLF, comments, and multi-byte letters |
| `tests/copy.test.ts`     | 1     | App text, API messages, and the READMEs use plain hyphens, never en or em dashes                                                                                              |

Some tests run several cases each, so Vitest reports 16 in all.
