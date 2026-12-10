# Your Virtual Companion (Zoya)

A dark, neon-accented, installable Progressive Web App (PWA) and Android APK voice companion powered by real-time bidirectional Gemini Live audio streaming, text chat, and text-to-speech.

## Architecture & Gemini Models

- **Frontend:** React, Vite, TypeScript, Tailwind CSS (`Rajdhani` + `Share Tech Mono`), `motion`, `lucide-react`, and `vite-plugin-pwa`.
- **Android Native Bridge:** Capacitor 8 (`com.zoya.virtualcompanion`) with native microphone audio capture permissions (`RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`), dark `#0A0C10` system UI, and adaptive launcher icons.
- **Backend (`server.ts`):** Express server + `ws` WebSocket bridge (`/api/live-ws`) with per-IP rate limiting, optional `API_AUTH_TOKEN` bearer authentication, and server-side `GEMINI_API_KEY` protection (with optional standalone direct Gemini API fallback in APK mode when a key is entered in Settings).
- **Gemini Models (configurable via `.env` / `src/config/geminiModels.ts`):**
  - **Live Bidirectional Audio & Vision (`v1beta`):** `gemini-4-live`
  - **Text Chat, Vision & Streaming SSE:** `gemini-4-hydrogen` (fallback: `gemini-3.1-flash-lite`)
  - **Text-to-Speech (`v1beta`):** `gemini-3.8-flash-lite-tts` (`Kore` & `Aoede` female voices)

## Features

- **Real-Time Voice Companion + Voice Purification:** Full-duplex 16kHz microphone capture with multi-stage vocal isolation DSP (hardware `voiceIsolation` + Android `MODE_IN_COMMUNICATION` AEC, 135Hz high-pass / 4.5kHz low-pass vocal bandpass, adaptive noise-floor gate, and phone speaker echo shield) so Zoya hears only your voice and blocks ambient or phone speaker noise.
- **Voice Contact Auto-Calling:** Speak any saved contact name (e.g. "पापा को फोन करो", "मम्मी को कॉल लगाओ", "Rahul ko call karo") and Zoya automatically looks up the phonebook contact (with Hindi-to-English transliteration & family alias matching) and places the call right away on Android APK.
- **3D Atom Visualizer:** Reactive neon orb and orbital rings reflecting Idle, Listening, Replying, Speaking, and Reconnecting states.
- **Voice Selection & Preview:** Choose between `Kore (मोहिनी)` and `Aoede (सुरीली)` with instant audio preview playback.
- **Memory, Rules & Gaming Skills:** 7-day auto-expiring task memory, permanent spoken standing rules, unified chat & session log, and persistent game coaching/skill memory.
- **Permissions, Camera & Android Automation:** Front/back camera voice control and native Capacitor 8 Android plugin (`ZoyaAgent`) for MediaProjection screen vision, Accessibility gestures, contacts auto-calling, and exact AlarmManager scheduling.
- **Topic & Script Focus:** Set custom conversation topics, roleplay scenarios, or notes that dynamically steer the active session.
- **Voice Browser Actions:** Open YouTube, Spotify, Google Search, arbitrary websites, and stage two-step verified WhatsApp Web drafts.
- **Session-Synced Video Background:** Upload a custom video wallpaper persisted locally and synchronized to active voice sessions.
- **Automated Versioning & Live Updates:** Deterministic build metadata generation with one-click update detection in **Specification**.

## Download Android APK (GitHub Releases)

- **Latest Release Page:** [GitHub Releases — Latest](https://github.com/solankidhruv6970-arch/Ok/releases/latest)
- **Signed Release (Publish) APK:** [Download `Your-Virtual-Companion-Zoya-Release.apk`](https://github.com/solankidhruv6970-arch/Ok/releases/download/latest/Your-Virtual-Companion-Zoya-Release.apk)
- **Debug APK:** [Download `Your-Virtual-Companion-Zoya.apk`](https://github.com/solankidhruv6970-arch/Ok/releases/download/latest/Your-Virtual-Companion-Zoya.apk)

## Setup & Scripts

1. Configure `GEMINI_API_KEY` in your environment secrets (or copy `.env.example` to `.env`).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start development server on port `3000`:
   ```bash
   npm run dev
   ```
4. Build web bundle & sync Android project:
   ```bash
   npm run cap:sync
   ```
5. Build APK locally (requires Android Studio / JDK 21 + Android SDK):
   ```bash
   npm run apk:release
   ```

## GitHub Push & Automatic Cloud APK Build (GitHub Actions)

This repository includes a preconfigured GitHub Actions workflow (`.github/workflows/build-apk.yml`) that builds and publishes `Your-Virtual-Companion-Zoya-Release.apk` and `Your-Virtual-Companion-Zoya.apk` automatically in the cloud — no Android Studio installation required on your computer.

1. Push this project to your GitHub repository (`solankidhruv6970-arch/Ok`):
   ```bash
   git branch -M main
   git push -u origin main
   ```
2. Open your GitHub repository → **Actions** tab → select **Build Android APK** (or go straight to **Releases**).
3. Download **`Your-Virtual-Companion-Zoya-Release.apk`** from **Releases (`latest`)** or **Actions → Artifacts** and install it on your Android phone.

### Configuring the Android APK After Install

Inside the installed Android APK, tap the **Settings (gear)** icon → **Personalised / Your API Key**:
- **Option A — Standalone Mode:** Paste your own Gemini API key directly in Settings to connect straight to Gemini Live & TTS from your phone.
- **Option B — Hosted Server Mode:** Enter your deployed backend **Server URL** (or set GitHub repository variable `VITE_API_BASE_URL` before the Actions build) so the APK connects through your hosted Express server without exposing an API key on the device.

## Browser PWA Install Guide

### Android (Chrome)
1. Open the app URL in **Google Chrome** on your Android device.
2. Tap **Settings** (gear icon) → **Install App** if prompted directly, or open the Chrome menu (`⋮`) in the top-right corner.
3. Tap **Install app** or **Add to Home screen**.

### iPhone / iPad (Safari)
1. Open the app URL in **Safari**.
2. Tap the **Share** button in the Safari toolbar.
3. Scroll down and tap **Add to Home Screen**.
