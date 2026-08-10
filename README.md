# Minus Card Game

Card game app built with **React Native (0.85.3) via Expo SDK 56**, **TypeScript (strict)** and **Zustand**, with a **Firebase Realtime Database** multiplayer backend.

Runs as:
- A web app / **installable PWA** (deployed on Netlify)
- A native **Android APK** (built with EAS Build)

---

## Prerequisites

- Node.js ≥ 20 (project developed with v24.13.0)
- `eas-cli` (`npx eas-cli --version`, or install globally with `npm i -g eas-cli`)
- An Expo account (for EAS builds)
- A Firebase project (for online multiplayer + Google sign-in)

---

## Install

```sh
npm install
```

---

## Local development

| Task | Command |
| --- | --- |
| Start Expo dev server | `npm start` |
| Run in web browser | `npm run web` |
| Run on Android emulator/device | `npm run android` |
| Run on iOS simulator | `npm run ios` |
| Typecheck | `npx tsc --noEmit` |

---

## Web production build (PWA)

```sh
npm run build:web && node scripts/postbuild-pwa.mjs
```

- `build:web` runs `expo export --platform web` and outputs to `dist/`.
- `postbuild-pwa.mjs` generates the PWA icons, `manifest.json` and `sw.js`, and injects everything (manifest link, apple-touch-icon, favicon, service worker registration) into `dist/index.html`.

Preview the result locally:

```sh
npx serve dist
```

### Regenerate native icons / splash assets

Icons are derived from `assets/icon_v2.png`:

```sh
node scripts/make-android-icons.mjs
```

---

## Deploy to Netlify

**Option A — connected repo (recommended):** push to the repo connected to Netlify. `netlify.toml` runs the export + PWA postbuild chain automatically and publishes `dist/`.

**Option B — manual upload:** run the web build, then drag the `dist/` folder onto the Netlify Drop UI (app.netlify.com/drop).

---

## Android APK via EAS Build

Log in once:

```sh
npx eas-cli login
```

Build an installable APK:

```sh
npx eas-cli build -p android --profile preview
```

Other profiles (defined in `eas.json`):

| Profile | Purpose |
| --- | --- |
| `preview` | Installable **APK** (internal distribution) |
| `development` | Expo dev-client with `developmentClient: true` |
| `production` | App Store/Play Store build (`autoIncrement` versionCode) |

Example:

```sh
npx eas-cli build -p android --profile production
```

App identity:

- Package: `com.mukuljangra.minuscardgame.app`
- versionCode: 1

---

## Environment variables

Firebase web config is read from environment variables (prefixed `EXPO_PUBLIC_`), never hardcoded.

Copy `.env.example` to `.env` and fill in your Firebase project values:

```sh
cp .env.example .env
```

Required variables (`src/networking/firebaseConfig.ts` throws a clear error if any is missing):

| Variable | Example value |
| --- | --- |
| `EXPO_PUBLIC_FIREBASE_API_KEY` | `AIza...` |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | `your-project.firebaseapp.com` |
| `EXPO_PUBLIC_FIREBASE_DATABASE_URL` | `https://your-project-default-rtdb.firebaseio.com` |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | `your-project` |
| `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET` | `your-project.appspot.com` |
| `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | `1234567890` |
| `EXPO_PUBLIC_FIREBASE_APP_ID` | `1:1234567890:web:abc123` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | `your-server-client-id.apps.googleusercontent.com` (from `google-services.json`, oauth_client type 3 — required for Android Google sign-in) |

`.env` is git-ignored. Values get inlined into the bundle at build time, so **the same variables must also be configured in each deployment environment**:

- **Netlify:** Site settings → Environment variables → add the seven `EXPO_PUBLIC_FIREBASE_*` entries.
- **EAS Build:** `npx eas-cli env:create` (or Project settings → Environment variables) for the Android builds.

> Note: `EXPO_PUBLIC_*` values ship inside the web/APK bundle (client-config values are inherently public). Protection comes from the Firebase security rules (`database.rules.json`) and Google sign-in fingerprints — not from hiding these keys.

---

## Firebase setup (one-time)

1. In the Firebase console, create an Android app with package `com.mukuljangra.minuscardgame.app` and download `google-services.json` into the repo root (already present; `app.json` points to it for EAS builds).
2. Run `npx eas-cli credentials` to get the keystore **SHA-1 fingerprint**, then register it as a signing fingerprint on the Android app (required for Google sign-in — otherwise you get error `10: internal error`).
3. Enable **Google sign-in** in Authentication, set a support email, and add authorized domains: Netlify domain + `127.0.0.1`.
4. Paste the contents of `database.rules.json` into Realtime Database → Rules (mandatory — otherwise Firebase throws `PERMISSION_DENIED` on `users/`, `lookup/`, `friends/`, `invites/`, `notifications/`).

---

## Directory summary

```
callbreak-game/
├── App.tsx                  # Root navigation
├── app.json                 # Expo config (package, icons, splash, plugins)
├── eas.json                 # EAS build profiles (development/preview/production)
├── netlify.toml             # Netlify build + publish config
├── database.rules.json      # Firebase RTDB rules to paste into the console
├── google-services.json     # Firebase Android config (must exist for EAS)
├── scripts/
│   ├── postbuild-pwa.mjs    # PWA manifest/sw/icons + HTML injection
│   ├── make-android-icons.mjs
│   └── lib/downscale.mjs
└── src/
    ├── screens/             # Home, Lobby, Game, Friends, Profile, Stats, Tutorial
    ├── components/          # CardView, PlayerHand, TrickArea, BidPanel, ...
    ├── game/                # Engine, types, AI
    ├── networking/          # Firebase auth, room service, game sync
    └── store/               # Zustand stores
```