@AGENTS.md

## Working agreement

- The full build brief is in `docs/BRIEF.md`: read it before starting any milestone. It is milestone-gated (M0 scaffold → M1 overlays/web → M2 Android engine → M3 iOS engine → M4 reliability → M5 YouTube OAuth → M6 Facebook Login → M7 polish).
- Work one milestone at a time. After each one, give a short verification checklist and stop for the owner's OK.
- Owner is on Windows with no Mac and no paid Apple account; iOS is built by GitHub Actions and sideloaded (see README §5–6).
- Check current library docs before coding (Expo SDK 58, RootEncoder 2.8.x, HaishinKit 2.3.x, react-native-view-shot, YouTube Live API, Facebook Live API). Do not write HaishinKit code from memory.
- Never commit secrets, stream keys or tokens; they live in expo-secure-store on device.

## Status

- Repo: https://github.com/huubao439/superlive (public, so macOS Actions minutes are free).
- M0 (scaffold + pipelines): built 2026-12-19. Web verified; iOS IPA not yet built (needs `gh auth login`).
- M1 (overlays + all screens, web mock): built 2026-12-19, verified by a headless-Chrome fake-match run (19 checks) + 31 Jest tests.
- Android (M2) is on hold at the owner's request: keep the Kotlin stub compiling, no emulator testing.
- Overlay pipeline: hidden RN views (`src/overlay/OverlayCaptureHost.tsx`) → PNG (html2canvas-pro on web, view-shot on iOS) → `useEngineOverlaySync` → engine. Ticker scrolling is done by the engine (`OverlayLayer.scroll`).
- Known: `create-expo-module --local` hangs on the owner's Windows machine; write module files by hand from the `expo-module-template-local` package.
- M3 (iOS engine, HaishinKit 2.3.3 via `spm_dependency` in the podspec): built 2026-12-19, compiles and archives in CI (run 50452468491). Not yet tested on a device. Design: `StreamEngine.swift` (MediaMixer offscreen mode → RTMPStream), `OverlayCompositor.swift` (ScreenObjects; ticker invalidated every frame via ScreenDelegate), `EnginePreviewView.swift` (MTHKView).
- M4 (reliability): built 2026-12-19. The policy lives in `modules/superlive-engine/src/policy.ts` (reconnect backoff for 60 s, adaptive bitrate); the Swift `ReliabilityPolicy` and `AdaptiveBitRateStrategy` must stay in sync with it. The web mock exposes `window.__superliveMock` (setNetwork, setThermal, setBattery, state) for testing in the browser. Without background-camera entitlements, iOS shows a "Be right back" card when the app leaves the foreground, then reconnects on return if needed.
- M5 (YouTube sign-in): built 2026-12-19 with generic `expo-auth-session`. iOS uses an iOS OAuth client with PKCE and no secret, plus a refresh token. Web uses the implicit flow, for testing only (the free native Google sign-in libraries have no web support). Client IDs go in `app.json` `extra.google`, and `app.config.js` derives the iOS redirect scheme from them. Code is in `src/youtube/` (api, session, tokens, controller), with a fake API in `src/youtube/testing`. Broadcasts use auto-start on, auto-stop off and monitor stream off; Stop marks the broadcast complete, or deletes it if it never went live. The owner still has to create the Google Cloud clients (README §9).
- iOS CI: pushes touching `modules/superlive-engine/ios/**` build the IPA; the anonymous GitHub API allows only 60 calls an hour, so poll the public Actions page instead.
