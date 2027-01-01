# Agent Studio Builder — Status and Plan

This document is the current-state report for Agent Studio Builder and the path to a private Google Play test, then a later sellable build.

John's constraints for this plan:

- Everything stays private for now. He wants to test it himself first.
- Self-update belongs only on his personal **master** build.
- Copies sold later must not self-update. At most they receive updates that come from the master.
- Google Play starts on the **internal testing** track, with John as the only tester. Public / sellable release is a later phase.

---

## 1. What this repo actually is

Agent Studio Builder is a **pnpm TypeScript monorepo** originally built on Replit. The product John uses is the React app in `artifacts/agent-studio`. It is a mobile-feeling web studio: describe an app, a five-agent pipeline writes it, and Jarvis talks to you.

| Piece | Location | Role today |
| --- | --- | --- |
| Agent Studio UI | `artifacts/agent-studio` | The real app. React 19, Vite, Tailwind 4, wouter, localStorage. |
| API server | `artifacts/api-server` | Express health check only. Agent Studio does not call it. |
| Shared libs | `lib/*` | OpenAPI/Drizzle scaffolding from the Replit template. DB schema is empty. |
| `artifacts/jarvis` | stub | Placeholder page: "Replit Agent is building..." |
| `artifacts/mockup-sandbox` | stub | Unused Replit leftover. |

There is **no Android / Capacitor project** in this repo.

### How to run it

```bash
pnpm install
export PORT=3000
export BASE_PATH=/
pnpm --filter @workspace/agent-studio run dev
```

Production web build:

```bash
pnpm --filter @workspace/agent-studio run build
# output: artifacts/agent-studio/dist/public
```

The API server and Postgres are **not required** for Agent Studio. Data lives in the browser (`localStorage`, prefix `agent-studio:`).

CI (`.github/workflows/agent-studio-ci.yml`) typechecks and builds the workspace on Node 22.

---

## 2. How Jarvis and the other agents work today

### Model / API

All model calls go through `artifacts/agent-studio/src/lib/ai.ts` from the **browser**:

1. `gen.pollinations.ai` if a Pollinations key is provided (Settings currently has no field for this key).
2. Groq `llama-3.3-70b-versatile` if the user pasted a Groq key.
3. Anonymous `text.pollinations.ai` POST.
4. Anonymous `text.pollinations.ai` GET fallback. This truncates the system prompt to ~400 characters, so personality can collapse on the last-ditch path.
5. Throw. The app does not fake a reply.

No server-side proxy. Keys sit in localStorage. CORS and provider availability depend on the browser.

### Prompt construction

Until this change, Jarvis personality was split across:

- Chat: a long system prompt inside `StudioContext.tsx`
- Voice: a second, shorter prompt inside `VoiceAssistant.tsx`
- Canned spoken replies, build narrations, offline/error lines, Dashboard installer speech

That split is why Jarvis did not feel like one person.

**Now:** `artifacts/agent-studio/src/lib/jarvisPersona.ts` is the single persona module. Chat and voice both build their system prompts from it. Default form of address is **John**, configurable in Settings.

### Voice (STT / TTS)

- Speech-to-text: Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`)
- Text-to-speech: `speechSynthesis`, prefers a British male voice
- Hands-free / open mic, optional "Hey Jarvis" wake word, sleep phrase, offline queue
- VoiceAssistant is mounted globally and currently renders no floating UI; the mic lives on the Assistant page

This works in Chrome on Android as a website / PWA. It is **not** reliable inside a generic Android WebView without extra native speech plugins. That matters for Play packaging.

### Routing / navigation

Pages are wouter routes in `App.tsx`: Dashboard, Studio, Repair, Rebuild, Projects, Editor, Agents, Memory, Library, Video, Training, Settings, Assistant, Legal, Constraints, Assets.

Voice already had keyword navigation ("take me to Projects"). Chat did not actually change pages unless a build started.

This change adds a small foundation:

- `navigate` intent / action
- `messageAgent` action that **records** an instruction for Architect / Builder / Designer / QA / Packager

Jarvis still does not run a true agent-to-agent conversation.

### The five build agents

`StudioContext.startBuild` runs Architect → Builder → Designer → QA → Packager. Each step is a `callAI` prompt. Output is parsed for a `files` JSON block and stored on the project in localStorage.

Android output today is a **PWA** (HTML/CSS/JS + manifest + service worker), despite older README language about Kotlin APKs.

---

## 3. What works, what is stubbed, what is broken

### Works

- Studio UI, routing, local persistence
- Five-agent web/PWA build pipeline (quality depends on the free model)
- Jarvis text chat with action blocks (`addMemory`, `startBuild`, settings, templates, scan records)
- Voice listen/speak in supporting browsers, open mic, wake word toggle
- Memory Bank, Training, Library, Projects preview/download, optional GitHub push
- Dashboard Self Upgrade proposals + approval installer **for agent prompts in localStorage**

### Stubbed or partial

- `artifacts/jarvis` is a stub
- API server / database are unused by the studio
- Video page builds a prompt/storyboard locally; it does not generate MP4
- Legal Gate is a draft, not a hosted privacy policy
- Pollinations key path exists in `callAI` but Settings never collects the key
- README claims (always-listening Jarvis, GitHub code pushes from chat, Kotlin APKs) overshoot the code

### Broken or fragile

- Free Pollinations endpoints fail or rate-limit often; last-ditch GET truncates the persona
- Voice depends on browser speech APIs; wake word and open mic are flaky on mobile
- Chat and voice used different personalities (addressed in this PR)
- Self-upgrade does **not** change app source. It rewrites agent prompts in localStorage
- `sourceExport.ts` can dump current frontend source, but nothing installs a rewritten workspace
- GitHub token in localStorage is a Play / security problem if this is ever distributed

---

## 4. Jarvis goals — gap analysis

### Goal 1 — Real, consistent personality

**Before:** Partial. There was Jarvis flavour, but it was duplicated, often addressed the user as "sir", and voice/chat drifted.

**This PR:** Central persona module, example exchanges, configurable address defaulting to **John**, warmer friend voice with Iron Man dry wit, used by chat, voice, canned replies, and spoken system lines.

**Still missing:** Stronger model (Groq or a paid key) so the persona survives contact with the free fallback; conversation memory beyond the last 10 chat turns.

### Goal 2 — Hands-free voice conversation

**Today:** Open mic + TTS exists in the web app. It still needs a tap to start, browser mic permission, and a Chrome-class speech engine.

**Missing for the Iron Man feel:** Reliable always-on listen on Android, barge-in, native speech if wrapped with Capacitor, mic permission UX, and a privacy disclosure.

### Goal 3 — Authority to navigate the app

**Today:** Voice keyword navigation worked. Chat now handles "take me to Projects" and a `navigate` action.

**Missing:** Richer intents (open a specific project, jump into a running build) and confirmation when speech recognition is ambiguous.

### Goal 4 — Talk to and direct the other agents

**Today:** Build pipeline runs agents in sequence. This PR lets Jarvis **queue** an instruction for a named agent.

**Missing:** Agents do not yet read that queue, reply to Jarvis, or take a mid-build redirect. That orchestrator loop is future work.

---

## 5. Self-update pipeline — today vs the master-only rule

### What exists today

The "self-upgrade" system is **prompt mutation**, not an app that rewrites and reinstalls itself.

1. Dashboard **Self Upgrade** asks the model for agent-prompt proposals (local fallback if the model fails).
2. John reviews before/after, risk, and affected areas.
3. Approval runs a front-end "installer" that writes the new prompt into localStorage.
4. Future builds use the new prompt.
5. Jarvis can emit `upgradeAgent` action blocks; those currently record a proposal rather than silently applying it.
6. Specs (`JARVIS_PIPELINE_REQUIREMENTS.md`, `SELF_ANALYZE_TRAINING_MEMORY_SPEC.md`) describe a fuller loop: analyse the workspace, propose a code change, wait for approval, install, remember. That code-install pipeline is **not built**.

There is no owner check, no build flavor, and no split between a master copy and a customer copy. Any browser running this app could generate and apply prompt upgrades.

### What "self-update" must mean later

For John's master build only:

1. Agents analyse the studio.
2. They propose a change (prompt, memory, or eventually source).
3. John approves.
4. The installer applies it on the master.
5. A signed release is produced from that master.

Distributable copies:

- Must not generate or install self-upgrades
- Must not expose Self Upgrade / installer controls
- May receive updates only as normal app updates published from the master (Play internal track now; later a store or private channel)

### Gate added in this PR

`artifacts/agent-studio/src/lib/buildFlavor.ts`:

| Build | How it is selected | Self-update |
| --- | --- | --- |
| Master | `VITE_AGENT_STUDIO_FLAVOR=master`, or Vite **dev** default | On |
| Distributable | Production build with no flag, or `VITE_AGENT_STUDIO_FLAVOR=distributable` | Off |

When the gate is off:

- Dashboard hides Self Upgrade and shows that updates come from the master
- `applyUpgrade` / `updateAgentPrompt` no-op
- Jarvis `upgradeAgent` actions are refused
- Persona tells Jarvis this copy does not self-update

John's private master Android/web builds must set:

```bash
VITE_AGENT_STUDIO_FLAVOR=master
```

A later sellable build must omit that flag (or set `distributable`). Do **not** rely on a Settings toggle or a hidden UI switch; those can be flipped on a sold copy. The flavor has to be compiled in.

A name check ("if user is John") is **not** enough. Anyone could type that name.

---

## 6. Google Play — private testing first

Public listing and selling come later. The first Play milestone is: **John installs a private build from the internal testing track.**

### Reference from the other repo

[zavemaan-droid/Builder](https://github.com/zavemaan-droid/Builder) already has a Capacitor Android wrap:

- `capacitor.config.json` — `com.aibuilder.app`, `webDir: dist`, `androidScheme: https`
- `android/` Gradle project, `targetSdkVersion 36`, `minSdk 24`
- Manifest currently asks only for `INTERNET`
- No release signing config in `android/app/build.gradle`
- Capacitor CLI 8 with Android packages on v6 — version skew to clean up if copied

Reuse the **shape** of that setup. Do not copy package id, app name, or signing blindly. Agent Studio needs its own application id.

### Play blockers

| Blocker | Why it matters | Status |
| --- | --- | --- |
| No Android project here | Play needs an AAB, not a Replit URL | Not started |
| Capacitor / TWA wrap | Web app must be packaged | Use Builder repo as reference |
| Microphone permission | Hands-free Jarvis | Missing; Builder manifest has no `RECORD_AUDIO` |
| Speech in WebView | Web Speech API often fails in Capacitor WebView | Needs a native speech plugin or Chrome Custom Tabs strategy |
| Signing + AAB | Play requires Play App Signing and an upload key | Not started |
| Target SDK | New apps must target **API 36** (Android 16) as of 31 Aug 2026. Plan for API 37 in 2027. | Builder reference is already 36 |
| Privacy policy URL | Required, especially with mic / AI prompts | Only a draft Legal Gate exists |
| Data safety form | localStorage, prompts sent to Pollinations/Groq, optional GitHub token | Not started |
| Store listing assets | Icon, screenshots, short description | Not started |
| Replit leftovers | `@replit/vite-plugin-*`, `.replit`, empty API/DB packages | App can build without Replit if plugins stay optional; production Vite config already skips cartographer unless `REPL_ID` is set |
| Hardcoded third-party URLs | Pollinations, Groq, DuckDuckGo, GitHub, Google Fonts | Work outside Replit, but need network + privacy disclosure |
| Secrets in the client | Groq/GitHub tokens in localStorage | Acceptable for John's private test; not acceptable for a sold app |
| Cleartext / mixed content | Capacitor should use `https` scheme | Follow Builder config |
| `QUERY_ALL_PACKAGES` / unused perms | Play policy | Do not add |
| Self-update on a Play build | Play policy + John's master-only rule | Gate is in; master flavor only on John's private builds |

Internal testing still needs a Play Console account, an application id, a signed AAB, and usually a privacy policy if the app uses microphone or sends prompts off-device.

### Private-testing path (John only)

1. Keep using the web app / PWA on the S20 FE while Android packaging is built.
2. Add Capacitor to **this** repo, using Builder as a reference, application id like `com.john.agentstudio` (pick one and keep it).
3. Produce two web builds:
   - Master: `VITE_AGENT_STUDIO_FLAVOR=master` → John's private Android package
   - Later distributable: no master flag
4. Add `RECORD_AUDIO` (and speech recognition permission as required by the chosen plugin).
5. Create a Play Console app in **internal testing**. Add only John's Google account.
6. Generate an upload keystore, enable Play App Signing, upload an AAB.
7. Host a simple privacy policy (GitHub Pages is enough for internal test).
8. Install from the internal-test link on the S20 FE. Confirm mic, Jarvis, navigation, and that Self Upgrade appears only on the master flavor.

Do not open closed/open testing or production until John says so.

### Later sellable phase

- Distributable flavor only
- No self-upgrade UI, no installer, no client-side GitHub token requirement
- Updates shipped as new AABs from the master
- Real privacy policy, data-safety answers, support contact
- Decide whether Pollinations remains the default or a paid/proxy backend is required
- Target SDK bump when Play requires API 37

---

## 7. Prioritized roadmap

### Now (this PR)

1. Status report (this file)
2. Central Jarvis persona, default address **John**, configurable
3. Chat + voice both use that persona
4. Small navigate / message-agent foundation
5. Master vs distributable self-update gate
6. Keyless web lookup, news, in-app browser, and file save

### Next — make Jarvis usable for John's private test

1. Prefer Groq when a key is present; keep Pollinations as fallback, but stop truncating the persona on the GET path
2. Harden open mic on Chrome Android; document the tap-to-start requirement
3. Let build agents read queued `messageAgent` instructions
4. Host a one-page privacy policy

### Then — private Play internal test

1. Capacitor Android project, target SDK 36
2. Master-flavor AAB signed for internal testing
3. Mic permission + speech path that works on device
4. Internal track with John as the only tester

### After John is happy

1. True master self-update: propose → approve → install, still master-only
2. Distributable builds receive updates only from master releases
3. Closed testing, then a sellable listing if he wants one

---

## 8. Web lookup, browser, and files

Jarvis can now look things up, open pages, and save files. Calls still run **in the browser**, so CORS decides what works.

### What I chose

| Job | Default provider | Key? | CORS |
| --- | --- | --- | --- |
| Lookup | Wikipedia API (`origin=*`) + DuckDuckGo Instant Answer | No | Yes |
| News | Google News RSS through rss2json | No for basic use | Yes |
| Page read | Wikipedia REST for wiki URLs; Jina Reader `r.jina.ai` as a free best-effort reader | No by default | Jina sends CORS; this sandbox IP was blocked for anonymous Jina |
| Broader search | Optional self-hosted SearXNG URL in Settings | No paid account | Depends on that server allowing the app origin |
| Files | Direct `fetch` of the URL, save to IndexedDB + browser download | No | Only if the file host sends CORS. Wikimedia does; many sites do not |

No public CORS proxy. A later small proxy on `api-server` can fetch pages/files that block the browser, and can hide any optional keys.

If a file host blocks the app, Jarvis says so and opens the URL in the in-app browser.

### In-app browser

`/browser` is a web view with an address bar, iframe, and Reader mode. Many sites refuse iframes (`X-Frame-Options`). Reader mode is the fallback. On Android later, Capacitor Browser / InAppBrowser should replace the iframe.

### Try it

- `what's the news on Android`
- `look up Samsung Galaxy S20 FE`
- `open https://en.wikipedia.org/wiki/Iron_Man in the browser`
- `download https://upload.wikimedia.org/wikipedia/commons/thumb/8/80/Wikipedia-logo-v2.svg/120px-Wikipedia-logo-v2.svg.png`

Saved files appear on `/files`.

---

## 9. Path to independent operation

John wants Jarvis as a personal assistant **without paid third-party accounts**. Current reality:

| Capability | Independent today? | Still depends on |
| --- | --- | --- |
| Lookup / wiki facts | Mostly | Wikipedia, DuckDuckGo (free, keyless, outside services) |
| News | Mostly | Google News RSS + rss2json (free, keyless, outside services) |
| Page read | Partial | Jina Reader when reachable; otherwise browser only |
| File save | Partial | The file's own host; CORS |
| Speech | Yes on Chrome | Web Speech API / device voices. Android WebView will need native STT/TTS |
| Chat / build agents | No | Pollinations by default, optional Groq |
| Search breadth | Optional | Self-hosted SearXNG if John runs one |

### Local LLM on the S20 FE — honest tradeoff

The phone is a Galaxy S20 FE 5G, typically 6–8 GB RAM.

| Path | Size / RAM | Quality vs current cloud | Fit |
| --- | --- | --- | --- |
| Stay on Pollinations / Groq | None on device | Best quality available now | Needs network and an outside model |
| Gemma 3 1B via LiteRT / MediaPipe or llama.cpp Q4 | ~0.5–0.7 GB file, ~1.5 GB working RAM | Fine for short Jarvis replies; weaker at long builds and tool use | Realistic on S20 FE |
| Gemma / Llama 3B–4B Q4 | ~2–3 GB file, ~4 GB working RAM | Closer to useful coding help | Tight on 6 GB; better on 8 GB |
| 7B+ | 4 GB+ | Better writing | Not a good daily fit on this phone |

MediaPipe LLM Inference is in maintenance; Google points new work at LiteRT-LM. llama.cpp / GGUF is the more portable self-hosted path.

Recommended sequence:

1. Keep keyless web/news/files as now.
2. Add a local OpenAI-compatible endpoint option (Ollama / llama.cpp server on a home PC, or later on-device).
3. On Android, ship a small on-device model for offline chat, and keep cloud models optional.
4. Self-host SearXNG if lookup needs to leave Wikipedia/DDG.
5. Replace Pollinations as the default only after the local/self-hosted model is good enough for builds.

Until then, **chat and the five-agent builder still rely on Pollinations or Groq**. Lookups do not need a paid key.

---

## 10. How to try the new Jarvis

```bash
pnpm install
PORT=3000 BASE_PATH=/ pnpm --filter @workspace/agent-studio run dev
```

Open the Assistant page.

- Default address is **John**. Change it in Settings → Profile → "How Jarvis addresses you".
- Type or say: `Who are you?`
- Type: `Take me to Projects`
- Type: `Tell the Builder to keep the next app offline-first`
- Type: `look up Iron Man` or `what's the news on Android`
- Type: `open https://en.wikipedia.org/wiki/Iron_Man in the browser`
- Type: `download https://upload.wikimedia.org/wikipedia/commons/thumb/8/80/Wikipedia-logo-v2.svg/120px-Wikipedia-logo-v2.svg.png`
- Optional: Settings → Groq key for more consistent persona. Lookups themselves need no key.

Dev server defaults to the **master** flavor, so Self Upgrade stays visible while John tests locally.

A production web build without `VITE_AGENT_STUDIO_FLAVOR=master` hides Self Upgrade.
