# PinLoft client (`@pinloft/client`)

The React app of [PinLoft](../README.md): the studio where a conversation happens on one side and the pictures and replies worth keeping are pinned to a wall on the other. It talks only to the [PinLoft API](../server/README.md) and never holds an AI key.

[Run it](#run-it) · [Structure](#structure) · [State](#state) · [The studio](#the-studio) · [Design system](#design-system) · [Accessibility](#accessibility) · [Tests](#tests) · [Build](#build)

---

## Run it

From the repository root:

```bash
npm ci
npm run dev          # the API and the client together; open http://localhost:5173
npm run dev:client   # the client alone, with an API you run elsewhere
```

In development Vite forwards `/api` to `http://localhost:3001` (or `API_PROXY_TARGET`), so the browser sees one origin and no CORS setup is needed.

| Build setting  | Where          | Purpose                                                                                    |
| -------------- | -------------- | ------------------------------------------------------------------------------------------ |
| `VITE_API_URL` | CI (`API_URL`) | The API's full address, such as `https://pinloft-api.onrender.com/api`. Empty means `/api` |
| `DEPLOY_BASE`  | CI             | The base path, `/pinloft/` on GitHub Pages                                                 |

`VITE_API_URL` is the only value built into the bundle. A check after every build fails if a key's name or a token pattern appears in it.

## Structure

```text
src/
├── main.tsx, App.tsx    # entry, theme, hash router, the connection to the API
├── pages/               # ConversationPage: the studio for "/" and "/c/:id"
├── components/
│   ├── chat/            # composer, messages, Markdown (lazy), starters, header, copy
│   ├── wall/            # Wall, Polaroid, and the Conversation | Wall tabs
│   ├── layout/          # app shell, sidebar, server status, credit
│   ├── settings/        # the settings dialog and the persona form
│   └── ui/              # Button, Dialog, Select, Mark
├── state/               # Zustand stores and the Zod model of saved data
├── hooks/               # image URLs, media queries, the selection inside an element
├── lib/                 # API client, image store (IndexedDB), Markdown export, plain text
└── styles/index.css     # tokens, reply typography, the studio's materials
```

## State

Each store has one job, and none lives inside a component, so a reply keeps streaming when the page changes (a first message creates its conversation mid-reply):

| Store           | Holds                                                                            | Saved as                   |
| --------------- | -------------------------------------------------------------------------------- | -------------------------- |
| `conversations` | Conversations, their messages, and each one's wall of pins                       | `pinloft:conversations:v1` |
| `settings`      | Theme, temperature, chosen persona and models, custom personas                   | `pinloft:settings:v1`      |
| `generation`    | The reply being written: its text so far, its abort controller, the last failure | not saved                  |
| `server`        | The connection: connecting, waking, online, offline, and the server's models     | not saved                  |
| `ui`            | The drawer, the settings dialog, Chat or Image                                   | not saved                  |

Saved data goes through [`validatedStorage`](src/state/storage.ts): it is checked against the Zod schemas in [`model.ts`](src/state/model.ts) when it loads, and data that no longer matches is discarded instead of breaking the app. New fields come with defaults (conversations saved before the wall existed load with an empty one). A full storage shows a warning instead of failing silently.

Generated pictures are kept in IndexedDB (database `pinloft`, store `images`), because `localStorage` holds only a few megabytes of text. Messages point to them by id, and deleting a conversation deletes its pictures.

## The studio

- **The wall.** Every conversation has one. Pictures are pinned as they arrive. **Pin to wall** pins a whole reply, and selecting part of a reply turns the button into **Pin selection**, which keeps just that passage (up to 600 characters, cut at a word). Items hang in conversation order, and choosing one scrolls the conversation to it and lights it briefly. Removing a message, by regenerating it, removes its pins.
- **Two layouts.** At 1280 px and wider the wall stands beside the conversation as a complementary region. Narrower screens show **Conversation** and **Wall** as ARIA tabs. The choice is made with `useMediaQuery` rather than CSS alone, because it changes the roles screen readers hear, not only the layout.
- **Persona light.** Each built-in persona has a color: a soft light at the top of the conversation, the pins on the wall, a dot beside the conversation in the sidebar. Custom personas share slate. The colors are only used for light and graphics, never text, and each keeps a 3:1 contrast against its background in both themes.
- **Developing pictures.** A picture that has just arrived develops like an instant photo. One opened later is already developed. While it is being made, its frame shows moving film.

## Design system

The tokens are CSS variables in [`styles/index.css`](src/styles/index.css), switched by `data-theme` and exposed to Tailwind as utilities (`bg-panel`, `text-muted`, `bg-persona`):

| Token             | Light       | Dark        | Used for                                  |
| ----------------- | ----------- | ----------- | ----------------------------------------- |
| `--bg`            | `#eef0ec`   | `#141b23`   | The page: plaster by day, night by lamp   |
| `--ink`           | `#17202a`   | `#e9ece6`   | Text                                      |
| `--accent`        | `#0b6b61`   | `#63c7b8`   | Actions and links                         |
| `--sun`           | `#f2c14e`   | `#f5cd62`   | The streaming cursor, the mark's pin      |
| `--wall`, `--peg` | `#e3e7e0`   | `#0f151b`   | The pegboard behind the wall              |
| `--paper`         | `#fffefb`   | `#e4e8e1`   | Polaroids and notes, light in both themes |
| `--persona`       | per persona | per persona | Light and pins                            |

Three typefaces, each with one role, self-hosted with Fontsource: **Instrument Sans** for the interface, **Literata** for replies (they read like a page) and wall notes, and **Caveat** only for the handwriting on polaroids. Motion is limited to the developing picture, the streaming cursor, and the spotlight after choosing a wall item, and `prefers-reduced-motion` turns all of it off.

## Accessibility

- Keyboard first: Enter sends, Shift+Enter adds a line, Escape stops a reply. The tabs follow the ARIA pattern (arrow keys, Home, End, one tab stop).
- Native `<dialog>` for the drawer, settings, and confirmations: focus moves in and returns, Escape closes, the page behind is inert.
- Every control has a visible or programmatic label. The pin buttons report their pressed state, and a streaming reply is announced once, not word by word.
- [`eslint-plugin-jsx-a11y-x`](https://github.com/eslint-community/eslint-plugin-jsx-a11y-x) checks the JSX in every lint run. Its rules are switched off in two places only, each with a comment: the backdrop click that closes a dialog (Escape is the keyboard way) and `autofocus` on a dialog's safe Cancel button.
- Layouts are checked from 320 px up, in both themes, in Chrome with Lighthouse and the Issues panel.

## Tests

Tests render the real app in [happy-dom](https://github.com/capricorn86/happy-dom) with [Testing Library](https://testing-library.com/) and user-event, and answer `fetch` with responses built from the shared contract.

**Why happy-dom and not jsdom:** the drawer and every dialog use the native `<dialog>` element. jsdom (checked with 31.0.1) defines `HTMLDialogElement` but not `showModal()` or `close()`, so it would need hand-written stand-ins that could hide real bugs, and happy-dom implements them.

| File                       | Tests | What it checks                                                                                                                                                     |
| -------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tests/app.test.tsx`       | 13    | The whole app: connecting, starters, keyboard sending, safe Markdown, search, delete, rename, personas, theme, and the wall (pinning, unpinning, tabs by keyboard) |
| `tests/generation.test.ts` | 19    | Sending, streaming, stopping, retrying without repeats, failures mid-reply, regenerating, stored pictures and their pins, passages, context sent to the model      |
| `tests/data.test.ts`       | 12    | Saved data checked on load, a full storage, API errors and contract breaks, waking a sleeping server, export, titles, date groups                                  |
| `tests/plain-text.test.ts` | 4     | Replies read as plain words on the wall: Markdown marks removed, tables row by row, words kept                                                                     |

`tests/setup.ts` replaces the IndexedDB image store with an in-memory one ([`fake-image-store.ts`](tests/fake-image-store.ts)) and adds the jest-dom matchers. Some tests run several cases each, so Vitest reports 48 in all.

## Build

```bash
npm run build   # vite build, then scripts/verify-build.mjs (types are checked by npm run typecheck)
```

[`scripts/verify-build.mjs`](scripts/verify-build.mjs) checks `dist/` after every build: the shell and its metadata, the brand assets and icons, the three fonts, the manifest and sitemap, and that no key name or token pattern reached the bundle. The Markdown renderer is split into its own chunk and loaded when the page is idle, so the first screen does not wait for it.
