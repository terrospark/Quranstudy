# Jariya Architecture & Developer Guide

This document describes the shipping architecture of **Jariya** (`org.alameenfoundation.jariya`) as of v1.0.0. For domain terminology, always consult [`CONTEXT.md`](../CONTEXT.md). For historical design decisions, see [`docs/adr/`](./adr/).

---

## 1. Repository Layout

```text
Quranstudy/
├── mobile/          # Active client: Expo 58 / React Native 0.88 (iOS, Android, Web)
│   ├── app/         # Expo Router file-based routes ((tabs), reader, practice, family, settings…)
│   ├── src/         # Features, SwiftUI wrappers, theme palettes, audio player, API client
│   ├── modules/     # Native modules (jariya-recite ONNX Runtime / tajweed-v2)
│   ├── plugins/     # Expo config plugins (withQuranLock.js, withRecitePodOptimised.js)
│   └── assets/      # App icons, splash screens, OFL fonts, precomputed Mushaf width tables
├── server/          # Jariya API: Node 22 + TypeScript + Fastify (holds ALL secrets)
│   ├── src/         # Route modules (content, account, progress, roots, grammar, teacher, quranLock…)
│   ├── content/     # Curated static content (qaida.json, reflections.json, grammar bank)
│   └── scripts/     # Corpus import scripts (Quranic Arabic Corpus, MAQAM)
├── supabase/        # Postgres schema migrations, RLS policies, email templates, pgTAP tests
├── shared/          # Shared design tokens and i18n strings (en.json, ar.json, ha.json)
├── app/             # Legacy Phase-1 Flutter client (superseded for shipping by mobile/ per ADR 0005)
└── docs/            # ADRs, plans, privacy policy, credits, user guide, and App Store release kit
```

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Clients["Clients (No Secrets)"]
        IOS["iOS App\n(Expo + SwiftUI Tabs/Screens\n+ On-Device tajweed-v2)"]
        AND["Android App\n(Expo + React Native\n+ Optional Quran Lock)"]
        WEB["Web Build\n(mobile/dist SPA)"]
    end

    subgraph Backend["Jariya Server (Node 22 + Fastify)"]
        API["REST API (/v1/*)\nAuth, Rate Limit, CORS"]
        CACHE["Short-lived Content Cache\n(≤ 7 days per QF terms)"]
    end

    subgraph Data["Persistence & Auth"]
        SUPA["Supabase Auth\n(Email + Sign in with Apple)"]
        PG["PostgreSQL + RLS\n(Accounts, Learners, Progress,\nRoots, Grammar, Quran Lock)"]
    end

    subgraph External["External Content Providers"]
        QF["Quran Foundation API\n(Text, Translations, WBW, Audio)"]
        AQC["AlQuranCloud & mp3quran.net\n(Educational Recitation Audio)"]
    end

    IOS & AND & WEB --> API
    IOS & AND & WEB -. "Direct Audio Stream" .-> AQC
    API --> SUPA
    API --> PG
    API --> CACHE --> QF
```

### Core Architectural Invariants
1. **Zero secrets in clients:** Quran Foundation credentials, Supabase service role keys, SMTP credentials, and optional `GEMINI_API_KEY` live exclusively in `server/`.
2. **Quran text integrity:** Quran text, translations, and word-by-word glosses come solely from Quran Foundation through `server/`. Never bundle a full Quran database in the client; never cache Quran Foundation content for more than 7 days (ADR 0004).
3. **Zero tracking:** No analytics, crash-reporting, or advertising SDKs exist anywhere in `mobile/` or `server/`.
4. **On-device speech:** Recitation following runs `Hisnlabs/tajweed-v2` locally via ONNX Runtime (`mobile/modules/jariya-recite`). Voice commands request on-device OS speech recognition only.
5. **Teacher Labs gating (ADR 0009):** Unreviewed Teacher Engine features and the adult-only `Ustādh` helper stay behind `TEACHER_LABS=1` and are off in production until scholar-reviewed. Children never see `Ustādh`.

---

## 3. Mobile Client Architecture (`mobile/`)

- **Routing:** `expo-router` with 4 primary tabs (`today`, `read`, `learn`, `memorize`) defined in `src/ui/tabs/tabItems.ts`.
- **Hybrid Native UI:** On iOS, tab navigation uses `expo-router/native-tabs` (Liquid Glass on iOS 26 when not reduced) and key screens render native SwiftUI views via `@expo/ui/swift-ui` (`swiftUIScreens()`), while React Native handles custom Arabic typography, Mushaf layout, and cross-platform Android/Web rendering.
- **State & Caching:** `@tanstack/react-query` (with `AsyncStorage` persistence) for server state; `zustand` for local settings (theme, reader layout, audio player state).
- **Theme System:** Default **Lapis & Lamp Gold** (`lapisLight` / `lapisDark`) plus *Pearl*, *Aurora*, *Solar Eclipse*, *Noor*, *Night & Gold*, and *Paper* in `src/theme/palettes.ts`, alongside four dedicated **Mushaf styles** (*Madinah Green*, *Cyan & Rose*, *Warm Parchment*, *Madinah Night*) in `src/features/reader/mushafStyles.ts`.
- **Localization:** Strings are maintained in `shared/strings/{en,ar,ha}.json` with protected Quranic terminology (`shared/strings/protected-terms.json`).

---

## 4. Server & Database (`server/` & `supabase/`)

- **Framework:** Fastify with `@fastify/rate-limit` (separate higher bucket for cached public content reads), strict allowlisted CORS (`CORS_ORIGINS`), and structured logging with auth/cookie header redaction.
- **Database:** PostgreSQL managed via Supabase migrations in `supabase/migrations/`. Row-Level Security (RLS) is verified by pgTAP tests (`./supabase/run-tests.sh`).
- **Child Device Auth:** Child Devices authenticate with a scoped device token issued via one-time QR Pairing, enforced by `childGuard` middleware so a Child Device can never access Parent endpoints.
- **Quran Lock State:** Server tracks lock configuration, check-in timestamps (`FAIL_OPEN_AFTER_MS = 24h`), Parent Overrides, and Tamper reports (`usage_access_revoked`, `overlay_revoked`, `service_stopped`).

---

## 5. Development, Testing & Release Workflow

### Local Development
```bash
# 1. Start local Supabase & apply migrations
supabase start
supabase db reset
./supabase/run-tests.sh postgresql://postgres:postgres@127.0.0.1:54322/postgres

# 2. Run API server
cd server && cp .env.example .env && npm install && npm run dev

# 3. Run Mobile client
cd mobile && cp .env.example .env && npm install && npm start
```

### Verification Commands
```bash
# Server unit tests & build
cd server && npm test && npm run build

# Mobile typecheck, lint, unit tests
cd mobile && npm run typecheck && npm run lint && npm test

# Web bundle build & CSP check
cd mobile && bash scripts/build-web.sh && node scripts/check-web-dist.mjs
```

### Production Builds & Store Submission (EAS)
The full release guide (API, database, app, web, rollback, current state) is [`DISTRIBUTION.md`](./DISTRIBUTION.md).
Configured in `mobile/eas.json`:
```bash
cd mobile
# Build production iOS & Android binaries
npx eas-cli build --platform all --profile production

# Submit iOS to App Store Connect (ASC App ID: 6843390559)
npx eas-cli submit --platform ios --profile production

# Publish OTA JS update (production channel)
npm run ota:production
```
