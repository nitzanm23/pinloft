<a id="top"></a>

<div align="center">

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./client/public/brand/logo-dark.svg" />
    <img src="./client/public/brand/logo.svg" alt="PinLoft logo" width="420" />
  </picture>

  <h1>📌 PinLoft</h1>

  <h3>A full-stack AI studio: talk it through with a streaming model, create images, and pin what matters to a wall. React and TypeScript on the client, an Express API that keeps the keys, one Zod contract between them.</h3>

  <p>
    <a href="https://nitzanm23.github.io/pinloft/">
      <img src="https://img.shields.io/badge/🌐_Live_Demo-Visit-4CAF50?style=for-the-badge" alt="Open the live demo" />
    </a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-149ECA?logo=react&logoColor=white" alt="React" />
    <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Node.js-5FA04E?logo=nodedotjs&logoColor=white" alt="Node.js" />
    <img src="https://img.shields.io/badge/Express-000000?logo=express&logoColor=white" alt="Express" />
    <img src="https://img.shields.io/badge/Zod-3E67B1?logo=zod&logoColor=white" alt="Zod" />
    <img src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Cloudflare_Workers_AI-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare Workers AI" />
    <img src="https://img.shields.io/badge/Hugging_Face-FFD21E?logo=huggingface&logoColor=black" alt="Hugging Face" />
    <img src="https://img.shields.io/badge/Tests-Vitest-6E9F18?logo=vitest&logoColor=white" alt="Tested with Vitest" />
    <a href="https://github.com/nitzanm23/pinloft/actions/workflows/ci.yml">
      <img src="https://github.com/nitzanm23/pinloft/actions/workflows/ci.yml/badge.svg" alt="CI status" />
    </a>
  </p>

</div>

<p align="center">
  <img src="./docs/demo.gif" alt="PinLoft demo on desktop: a reply streaming in, pinning a passage to the wall, an image developing like an instant photo, and the dark theme" width="640" />
</p>

---

## 🎯 Overview

**PinLoft** is a studio for thinking out loud with an AI model. You write, and the reply streams in word by word. Switch to **Image**, describe a picture, and it develops in the conversation like an instant photo. Beside the conversation stands a **wall**: every picture is pinned there as it arrives, and any reply, or just the passage you selected, can be pinned next to it. Personas give each conversation a role and their own light, and you choose the model for each mode.

It is my first project with both sides of the web: a **React client** and an **Express API** that share one contract. The browser never holds an AI key. It talks only to the API, which validates every request, applies usage limits, streams the provider's answer back as Server-Sent Events, and turns provider failures into messages people can act on.

> **Scope:** Full-stack without a database. Conversations and walls are saved in your browser (text in `localStorage`, pictures in IndexedDB) and the server keeps nothing. The live demo runs the API on Render's free plan with Cloudflare Workers AI's free daily allowance, so a first visit may wait about a minute while the server wakes up, and a busy day can reach the demo's daily limit. Accounts, a database, and conversations across devices are the next project's job.

---

## ✨ Features

- **Streaming replies:** Answers appear word by word and are formatted as they arrive. **Stop** (or Escape) ends the reply, keeps what was written, and cancels the request all the way to the AI provider.
- **A wall for what matters:** Pictures pin themselves. **Pin to wall** keeps a reply, and selecting part of one keeps just that passage. Choose anything on the wall to jump back to it in the conversation. On wide screens the wall stands beside the conversation. On phones it is one tab away.
- **Pictures that develop:** Describe an image and FLUX.1 schnell draws it. It arrives as a polaroid with the prompt handwritten below, develops on screen, and can be downloaded.
- **Personas with their own light:** Five built-in personas plus your own, each tinting the studio and its pins its own color. Each conversation keeps its persona. Models come from the server's list for each mode.
- **Conversations that stay yours:** Search, rename, export as Markdown, and delete. Everything stays in this browser.
- **Recover from anything:** Failed replies explain what happened and offer **Try again** without repeating your message, and **Regenerate** replaces the last answer.
- **Honest about the server:** The app says when the server is waking, offline, or busy with another reply, and what to do about it.
- **Accessible and responsive:** Keyboard-first, native `<dialog>` for the drawer and dialogs, ARIA tabs on narrow screens, labelled controls, light, dark, or system theme, reduced motion respected, and a layout that works from 320 px up.

---

## 🧠 Technical Highlights

- **One contract, both sides:** The [`shared`](shared/README.md) package defines every request, response, stream event, error code, and size limit as Zod schemas. The server validates request bodies with them. The client validates every response and stream event. A change that breaks the other side fails the type check or a test, not a user.
- **Streaming end to end:** `POST /api/chat` answers with `text/event-stream`. The server forwards each piece of the provider's stream as it arrives, and both sides read streams with the same parser, which handles chunks that split anywhere, even inside a Hebrew letter or an emoji.
- **Cancellation that saves money:** Stopping a reply or closing the tab closes the connection. The server aborts its own request to the provider, so nobody pays for a reply nobody reads.
- **A layered API:** [Routes](server/src/routes/api.ts) list each endpoint's gates in order (rate limit, schema, offered model, daily budget), controllers answer, and providers sit behind one `AiProvider` interface. Cloudflare Workers AI and Hugging Face share one OpenAI-compatible client. A mock provider runs everything with no account.
- **Keys stay on the server:** The client is built with only the API's address, and a build check fails if a key's name or a token pattern ever appears in the bundle.
- **A public demo that protects itself:** Per-address rate limits, a server-wide daily budget, strict validation and size limits, a CORS allowlist, Helmet's security headers, and `trust proxy` set for Render.
- **A Content-Security-Policy on the client too:** GitHub Pages cannot send headers, so the build adds the policy to the page itself. It runs scripts only from the site and lets the page talk only to the API at `VITE_API_URL`, so a reply that tried to smuggle in code could not run or send anything elsewhere. Zod runs without `new Function`, which the policy refuses.
- **Waking a sleeping server:** The free API sleeps after 15 minutes. The client keeps one health request open while it starts, says "Waking the server" after a few seconds, and offers **Try again** only after the full wait.
- **TypeScript without a build step on the server:** Node runs the API's TypeScript directly (type stripping), and `tsc` checks every type in CI.
- **State outside the screens:** A reply keeps streaming when the page changes. Saved data is versioned and validated with Zod when it loads, so a change in shape starts fresh instead of breaking the app.

Each package's README goes deeper: [client](client/README.md) (stores, the studio, design system, accessibility), [server](server/README.md) (settings, request flow, API and errors, providers, protection), and [shared](shared/README.md) (schemas, limits, the event-stream format).

---

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph browser["Browser (GitHub Pages)"]
        ui["React studio<br/>conversation and wall"] --> state["Zustand stores<br/>conversations and pins, settings, generation"]
        state --> api["lib/api.ts<br/>fetch + SSE reader"]
        state --> idb[("IndexedDB<br/>pictures")]
        state --> ls[("localStorage<br/>conversations, settings")]
    end
    subgraph server["Express API (Render)"]
        routes["routes/api.ts<br/>rate limit, schema, model, budget"] --> controllers["controllers<br/>system, chat, images"]
        controllers --> provider["AiProvider"]
    end
    shared["shared/<br/>Zod schemas, limits, SSE"]
    api -- "HTTPS, Server-Sent Events" --> routes
    provider --> cf["Cloudflare Workers AI"]
    provider --> hf["Hugging Face"]
    provider --> mock["Mock provider"]
    shared -.-> api
    shared -.-> routes
```

A streamed reply, from Send to the last word:

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as Express API
    participant P as AI provider
    B->>A: POST /api/chat (persona, recent messages, model)
    A->>A: Rate limit, shared schema, offered model, daily budget
    A->>P: Chat completion, stream: true
    P-->>A: Accepted (or 401, 402, 429: answered as JSON errors)
    A-->>B: 200 text/event-stream, then start
    loop While the model writes
        P-->>A: delta
        A-->>B: delta
    end
    A-->>B: done
    Note over B,P: Stop closes the connection; the API aborts the provider request
```

| Package                       | Responsibility                                                       | Runs in         |
| ----------------------------- | -------------------------------------------------------------------- | --------------- |
| [`shared/`](shared/README.md) | The API contract: Zod schemas, limits, and the event-stream format   | Both            |
| [`server/`](server/README.md) | Express API: configuration, middleware, controllers, AI providers    | Node (Render)   |
| [`client/`](client/README.md) | React studio: conversation and wall, stores, API client, image store | Browser (Pages) |

---

## 🧪 Testing

**93 tests** written with [Vitest](https://vitest.dev/) run as one suite across the three packages: 16 for the contract, 29 for the API, and 48 for the client. No test reaches an AI provider: the API is tested with fake providers and a fake `fetch` that answers like the real services, and the client renders the real app in [happy-dom](https://github.com/capricorn86/happy-dom) (chosen over jsdom because it implements the native `<dialog>` the app relies on) with Testing Library. Each package README lists its test files.

```bash
npm test          # every test once
npm run check     # type check, ESLint (with accessibility rules), Prettier, and tests
```

In CI, Lighthouse measures the built app connected to the real API (started with the mock provider), and `html-validate` checks the built page. The app was also checked in Chrome at 320, 390, 768, 1024, and 1440 px in both themes, including the Issues panel.

---

## 🧰 Tech Stack

- **Client:** React 19, React Router 8 (hash routing), Zustand (with validated persistence), Tailwind CSS 4, react-markdown with GitHub Flavored Markdown, Lucide icons, Vite 8
- **Server:** Node.js 24 (22.18+ also works), Express 5, Helmet, CORS, express-rate-limit, the Hugging Face Inference client
- **Shared:** TypeScript 6.0 (strict), Zod 4
- **AI providers:** Cloudflare Workers AI (Gemma 4, Llama 3.3, GPT-OSS, Qwen3, FLUX.1 schnell) and Hugging Face Inference Providers
- **Web APIs:** Server-Sent Events over `fetch` streams, `AbortController`, IndexedDB, `localStorage`, native `<dialog>`, the Selection API
- **Fonts:** Instrument Sans, Literata, and Caveat, self-hosted with Fontsource
- **Quality:** Vitest, happy-dom, Testing Library, user-event, ESLint 10 with typescript-eslint, React Hooks, and jsx-a11y rules, Prettier
- **Delivery:** npm workspaces, GitHub Actions (checks, build, HTML validation, Lighthouse CI, GitHub Pages), Render Blueprint for the API

---

## 📁 Project Structure

```text
pinloft/
├── package.json        # npm workspaces (shared, server, client) and the scripts for all of them
├── scripts/            # dev.mjs (API and client together), setup.mjs (creates server/.env)
├── shared/             # the API contract              → shared/README.md
├── server/             # the Express API               → server/README.md
├── client/             # the React studio              → client/README.md
├── tsconfig.json       # project references: one tsc -b checks every package
├── vitest.config.ts    # one test run, three projects (shared and server in Node, client in happy-dom)
├── eslint.config.js    # one lint config for every package
├── render.yaml         # the API on Render: build, start, health check, environment
├── docs/               # README screenshots, demo GIF, signatures
└── .github/            # CI workflow, Dependabot, html-validate, and Lighthouse settings
```

Each package has its own `tsconfig.json` with the settings for where it runs (the browser and the DOM for the client, Node for the server), extending one shared `tsconfig.base.json`.

---

## 🚀 Getting Started

### Run locally

Requires Node.js 24 (see `.nvmrc`) or 22.18+. No AI account is needed: without one, the API runs the mock provider.

```bash
npm ci
npm run setup   # optional: creates server/.env, where a real provider's keys go
npm run dev
```

Then open `http://localhost:5173`. Vite forwards `/api` to the API on port 3001. For real answers, set `AI_PROVIDER=cloudflare` in `server/.env` with your account ID and API token (or `huggingface` with `HF_TOKEN`), and restart. The [server README](server/README.md#settings) lists every setting.

| Command              | Purpose                                                             |
| -------------------- | ------------------------------------------------------------------- |
| `npm run setup`      | Create `server/.env` from `server/.env.example` (never overwrites)  |
| `npm run dev`        | The API and the client together, each restarting on changes         |
| `npm run dev:server` | Only the API                                                        |
| `npm run dev:client` | Only the client                                                     |
| `npm test`           | Run every test once (`npm run test:watch` to keep watching)         |
| `npm run check`      | Type check, ESLint, Prettier check, and tests                       |
| `npm run build`      | Production build of the client to `client/dist/`, then verification |
| `npm start`          | Start the API the way Render does                                   |
| `npm run format`     | Format every file with Prettier                                     |

### Deployment

The client and the API deploy separately, each from this repository.

1. **AI provider:** In the Cloudflare dashboard, open **AI → Workers AI → Use REST API**, note the **account ID**, and create an **API token** with Workers AI permission. The free plan includes 10,000 neurons a day. No credit card is needed. (Hugging Face works too, but its Inference Providers now require PRO or purchased credits.)
2. **API on Render:** **New → Blueprint**, connect this repository, and enter the account ID and token when asked. `render.yaml` sets the rest: Node 24, the health check, `CLIENT_ORIGIN`, `TRUST_PROXY`, and the daily limits. The API's address appears in the dashboard, for example `https://pinloft-api.onrender.com`.
3. **Client on GitHub Pages:** In the repository, **Settings → Secrets and variables → Actions → Variables**, add `API_URL` with the API's address plus `/api`. Set **Settings → Pages → Source** to **GitHub Actions**, then push or re-run the workflow.

Every push and pull request runs [`ci.yml`](.github/workflows/ci.yml): `npm run check`, the client build with `DEPLOY_BASE=/pinloft/` and the API address, `html-validate` on the built page, the API started with the mock provider, and Lighthouse CI against the app connected to it, which fails the run if Accessibility, Best Practices, or SEO drop below 95, if Performance drops below 80 on the median of three runs, or if a page's JavaScript outgrows its budget. On `main`, the verified build is deployed to GitHub Pages. Render redeploys the API when `server/` or `shared/` change.

---

## 📸 Screenshots

Screenshots and the demo use the built-in mock provider, so the replies describe the request instead of answering it.

<table>
  <tr>
    <td width="64%" valign="top"><img src="./docs/screenshots/desktop.png" alt="The PinLoft studio on desktop: the sidebar, a conversation with a polaroid image and a streamed reply, and the wall with pinned pictures and passages" width="100%" /></td>
    <td width="18%" valign="top"><img src="./docs/screenshots/mobile-wall.png" alt="The wall on mobile, with polaroids and pinned passages in two columns" width="100%" /></td>
    <td width="18%" valign="top"><img src="./docs/screenshots/mobile-conversation.png" alt="A reply streaming in on mobile in the dark theme" width="100%" /></td>
  </tr>
</table>

<details>
  <summary>More views (new conversation, pinning a passage, settings, dark theme, tablet, waking server)</summary>
  <br />
  <img src="./docs/screenshots/page-empty.jpg" alt="A new conversation with four starters, and the empty wall explaining what gets pinned" width="49%" />
  <img src="./docs/screenshots/page-passage.jpg" alt="Part of a reply selected, with the Pin selection button" width="49%" />
  <img src="./docs/screenshots/page-settings.jpg" alt="Settings: theme, temperature, a custom persona, and data" width="49%" />
  <img src="./docs/screenshots/page-dark.jpg" alt="The studio in the dark theme, with the wall beside the conversation" width="49%" />
  <img src="./docs/screenshots/page-tablet.jpg" alt="The wall on a tablet, as a tab beside the conversation" width="49%" />
  <img src="./docs/screenshots/page-waking.jpg" alt="The note shown while a sleeping server wakes up" width="49%" />
</details>

<details>
  <summary>More on mobile (new conversation, image, conversations, composer)</summary>
  <br />
  <img src="./docs/screenshots/mobile.png" alt="A new conversation on mobile, with the mark, the invitation, and starters" width="24%" />
  <img src="./docs/screenshots/mobile-image.png" alt="A generated image on mobile, framed as a polaroid" width="24%" />
  <img src="./docs/screenshots/mobile-drawer.png" alt="The conversations drawer on mobile, each with its persona's color" width="24%" />
  <img src="./docs/screenshots/mobile-composer.png" alt="An image starter in the composer on mobile, in the dark theme" width="24%" />
</details>

---

## 🔭 Possible Improvements

- Add a database with accounts, so conversations and walls follow you across devices and the server can apply per-user limits (my next project).
- A studio-wide wall that gathers pins from every conversation, with notes of your own between them.
- Branch a conversation from any message, and edit a sent message to try a different question.
- Highlight code in replies by language, loaded only when a reply contains code.
- Keep the rate-limit counters in a shared store (such as Redis) so the API can run on more than one instance.
- Add browser end-to-end tests (for example Playwright) that run the client and the API together in CI.

---

## 🙏 Credits & License

- **Artwork:** The logo, mark, icons, and social preview are my own.
- **Fonts, icons & libraries:** Instrument Sans, Literata, and Caveat (OFL 1.1, self-hosted with [Fontsource](https://fontsource.org/)), Lucide (ISC), React, React Router, Zustand, react-markdown, Tailwind CSS, Express, Helmet, CORS, express-rate-limit, Zod, and the Hugging Face Inference client (all MIT).
- **AI models:** Run by [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) or [Hugging Face](https://huggingface.co/docs/inference-providers/). Each model keeps its own license and terms, listed on its model page.
- **License:** My own code is released under the [MIT License](LICENSE). Third-party assets above keep their own terms.

---

## 👤 About Me

<div align="center">

  <h3>NM Dev · Nitzan Mizrachi</h3>

  <p>
    <a href="https://nm-dev.com">
      <img src="https://img.shields.io/badge/Portfolio-Visit-FF5722?style=for-the-badge&logo=google-chrome&logoColor=white" alt="Visit my portfolio" />
    </a>
    <a href="https://www.linkedin.com/in/nitzan-mizrachi/">
      <img src="https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="Connect on LinkedIn" />
    </a>
    <a href="mailto:nitzanm23@gmail.com">
      <img src="https://img.shields.io/badge/Email-Contact-D14836?style=for-the-badge&logo=gmail&logoColor=white" alt="Contact by email" />
    </a>
    <a href="https://github.com/nitzanm23">
      <img src="https://img.shields.io/badge/GitHub-Profile-181717?style=for-the-badge&logo=github&logoColor=white" alt="View my GitHub profile" />
    </a>
  </p>

  <table align="center">
    <tr>
      <td align="center">
        <img src="./docs/branding/ascii-signature.png" alt="NM Dev ASCII signature" width="250" />
      </td>
      <td align="center">
        <img src="./docs/branding/handwritten-signature.png" alt="Nitzan Mizrachi handwritten signature" width="250" />
      </td>
    </tr>
  </table>

  <p><a href="#top">⬆ Back to top</a></p>

</div>
