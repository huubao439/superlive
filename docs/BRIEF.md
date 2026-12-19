# SuperLive App — Build Brief

SuperLive is a mobile app that streams the phone camera live to **YouTube** and **Facebook** with **broadcast overlays** burned into the video: scoreboard, logo, text banner and image posters. The main use case is streaming amateur football matches, such as a company league and local cups, from one iPhone.

It is a focused clone of the streaming and overlay part of the "Live Now – Live Stream" app (NabiApp). Everything else is out of scope: no screen recording, no game streaming, no chat, no music or sound effects, no instant replay, no subscriptions or payments.

## 0. Setup and constraints

- Development is on **Windows**, with **no Mac** and **no paid Apple Developer account**.
- The target is an **iPhone**. iOS builds run on **GitHub Actions macOS runners** and produce an **unsigned `.ipa`**. It is installed with **Sideloadly** and a **free Apple ID**, so the app expires every 7 days and must be re-signed.
  - Don't use EAS Build, EAS Submit or TestFlight; they need a paid account.
  - Only use iOS capabilities that work with free Apple ID signing: camera, microphone, the audio background mode and network are fine. Don't use push notifications, App Groups, iCloud, Sign in with Apple or associated domains.
- Before any phone install, test on the PC: in the browser (web mock engine) and in the **Android emulator** (real streaming engine with the webcam).
- The owner is an experienced developer (TypeScript, Apex/LWC, Next.js) who is new to Swift, Kotlin and mobile media. Explain native media decisions briefly in comments.

Work **one milestone at a time** (see §9). After each milestone, give a short checklist of how to verify it, then **stop and wait for the owner's OK**.

## 1. Ground rules

- **Check before you code.** Read the current docs or README of every library listed here: Expo SDK and Expo Modules API, RootEncoder, HaishinKit.swift, react-native-view-shot, the YouTube Live Streaming API and the Facebook Live Video API. Use the latest stable versions and their current APIs. HaishinKit 2.x changed its API a lot from 1.x, so don't write code from memory. Report the versions picked.
- Use TypeScript strict mode. Keep things small and modular. Never hardcode secrets, stream keys or tokens; keep them in `expo-secure-store` on device. The repo is public.
- Keep GitHub Actions macOS minutes low. Cache everything sensible, and don't trigger iOS builds on every push.

## 2. Tech stack (decided)

| Layer            | Choice                                                                                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App              | **React Native + Expo** (latest SDK), TypeScript, Expo prebuild (no Expo Go)                                                                                                 |
| Native streaming | Local **Expo Module** `modules/superlive-engine` with three implementations: **web mock**, **Android (Kotlin)**, **iOS (Swift)**                                             |
| Android encoder  | **RootEncoder** (pedroSG94): camera, OpenGL filters, real-time image overlays, RTMP/RTMPS                                                                                    |
| iOS encoder      | **HaishinKit.swift 2.x**: MediaMixer plus `ImageScreenObject` overlays, RTMP/RTMPS. Use whichever integration (SPM or CocoaPods) works with Expo prebuild; check this first. |
| Overlays         | React Native views → transparent PNG via **react-native-view-shot** → passed to native as image layers                                                                       |
| State            | Zustand                                                                                                                                                                      |
| Storage          | expo-secure-store (keys and tokens), MMKV or AsyncStorage (presets)                                                                                                          |
| Auth (later)     | expo-auth-session (Google), react-native-fbsdk-next (Facebook)                                                                                                               |

## 3. iOS build pipeline (free, no Mac)

Implemented in M0 as `.github/workflows/ios-build.yml` and `scripts/build-ios.ps1`. See README §5–6.

- `workflow_dispatch` (input `variant: release | devclient`) and tags `v*`, on `macos-latest`.
- `npx expo prebuild --platform ios --clean`, CocoaPods cache, unsigned `xcodebuild archive` (`CODE_SIGNING_ALLOWED=NO`).
- `release` = Release configuration with embedded JS; `devclient` = Debug with `expo-dev-client`, loading JS from Metro over Wi-Fi.
- Package `Payload/*.app` → `SuperLive-<variant>-unsigned.ipa`, artifact kept 7 days.
- Bundle identifier `com.superlive.app`. `app.json` has camera and microphone usage descriptions (EN and VI) and `UIBackgroundModes: [audio]`.

## 4. Architecture

```
React Native (TS) – same code on web, Android, iOS
 ├─ Screens: Home, Destinations, Overlay Editor, Go Live, Live Control
 ├─ Overlay renderer: each layer is a hidden RN <View> at fixed pixel size
 │     → captured to transparent PNG (view-shot) only when its content changes
 └─ superlive-engine
        ├─ web:     webcam preview (getUserMedia) + layers drawn on top + on-screen log of calls (no real streaming)
        ├─ Android: RootEncoder (camera/test pattern → GL overlays → H.264/AAC → RTMP(S))
        └─ iOS:     HaishinKit (camera/test pattern → MediaMixer + ScreenObjects → H.264/AAC → RTMP(S))
```

### Native module API (identical on all three; JS never branches by platform)

```ts
type VideoConfig = { width: number; height: number; fps: 30 | 60; bitrateKbps: number;
                     orientation: 'landscape' | 'portrait'; source: 'camera' | 'testPattern' };
type OverlayLayer = { id: string; uri: string /* local PNG */;
                      x: number; y: number; w: number; h: number; /* 0..1 of output frame */
                      visible: boolean; zIndex: number };

startPreview(config: VideoConfig): Promise<void>   // M1: no viewTag; the <EnginePreview /> component attaches itself
stopPreview(): Promise<void>
startStream(rtmpUrl: string, streamKey: string): Promise<void>
stopStream(): Promise<void>
switchCamera(): Promise<void>
setMicMuted(muted: boolean): void
setZoom(level: number): void
setBitrate(kbps: number): void
setOverlayLayers(layers: OverlayLayer[]): void      // full replace
updateOverlayImage(id: string, uri: string): void   // fast path for score/clock

events:
  onStreamStatus { status: 'idle'|'connecting'|'live'|'reconnecting'|'failed'|'stopped', message?, attempt?, secondsLeft? }
  onDeviceStatus { thermal, batteryLevel, charging }   (added in M4; stats also carry targetBitrateKbps)
  onStreamStats  { bitrateKbps, fps, droppedFrames, durationSec }
```

- Overlays must be **composited into the encoded video** so viewers see them. The preview must show the composited output, so what the operator sees is what viewers get.
- **Test pattern source:** a moving test card with a clock, to test overlays and stream stability without a camera.
- The scoreboard clock re-captures the scoreboard once per second. That must not drop frames.

## 5. Overlay system (the core feature)

Data model (persisted as JSON presets):

- **Scoreboard**: home/away team name, 3-letter code, team colour, logo, score, match clock (start/pause/reset, count up, 2 halves, half length configurable, added time), period (1H / HT / 2H / FT), optional tournament name. Two styles: a compact top-left bar and a centred top bar.
- **Logo / watermark**: an image placed in any corner, with adjustable size and opacity.
- **Text banner / lower third**: title plus subtitle, colours, show/hide, optional scrolling ticker.
- **Image poster**: full or partial screen image, such as a lineup or sponsor card. Toggled on and off.

Overlay editor:

- Preview with draggable and resizable layers. Snap to the 16:9 safe area. Toggle each layer.
- Save, load and duplicate presets (for example "OTSV League", "Dưỡng Sinh Cup"). Import team logos from the gallery.

Live control screen (used while streaming, with big touch targets):

- Home/Away +1 and −1 buttons, a clock start/pause button, and a period switch.
- Toggle the banner and poster. Show stream status, bitrate, duration, and a mute button.
- Every change goes straight into the stream.
- Ask "Stop stream?" before ending a broadcast.

## 6. Destinations

**Phase A (MVP): manual RTMP(S).** The user saves destinations: name, platform (YouTube / Facebook / Custom), server URL and stream key.

- YouTube: `rtmp://a.rtmp.youtube.com/live2` (also support `rtmps://a.rtmps.youtube.com/live2`).
- Facebook: **RTMPS only**, `rtmps://live-api-s.facebook.com:443/rtmp/`. The key comes from Facebook Live Producer.
- Custom: any RTMP URL, for example the PC's MediaMTX.

**Phase B: YouTube sign-in.** Use Google OAuth with the `youtube` scope (works without an Apple account), then:

1. `liveBroadcasts.insert` (title, privacy, `enableAutoStart`/`enableAutoStop`)
2. `liveStreams.insert`
3. `liveBroadcasts.bind`
4. Stream to the ingestion address and key.
5. If auto-start is off, poll `liveStreams.list` until `streamStatus=active`, then `transition` to `live`.
6. On stop, `transition` to `complete`.

Show the watch URL afterwards. Don't use the deprecated default/persistent broadcast. Show a clear error if live streaming isn't enabled on the channel.

**Phase C: Facebook sign-in.** Use Facebook Login, then `POST /{page-id}/live_videos?status=LIVE_NOW` with a Page token (`pages_read_engagement`, `pages_manage_posts`), or `/{user-id}/live_videos` with `publish_video`, and stream to `secure_stream_url`. End with `end_live_video=true`. In development mode this only works for accounts with a role on the Meta app; public release needs App Review. Meta also requires the account to be at least 60 days old and the Page or professional profile to have at least 100 followers. Show these errors in plain language.

## 7. Reliability and platform details

- **Auto-reconnect:** retry with backoff for up to about 60 seconds when the network drops, and keep the camera running. Show a "Reconnecting…" state.
- **Adaptive bitrate:** lower the bitrate when the send queue grows and raise it again when it recovers. Presets: 720p30 at 2,500 kbps (default), 1080p30 at 4,500 kbps, and 480p for weak 4G. Keyframe interval 2 s, AAC 128 kbps 44.1 kHz.
- **iOS:**
  - Set up AVAudioSession as HaishinKit requires.
  - iOS stops camera capture in the background. Keep the RTMP connection alive if possible and send a "Be right back" frame; otherwise reconnect when the app returns.
  - Warn in the UI not to leave the app while live.
  - Keep the screen awake while live.
- **Android:** a foreground service (camera|microphone) so the stream survives screen-off, plus the required permissions.
- Lock orientation to the chosen output orientation while live.

## 8. Testing on PC before the phone

- **Web:** `npx expo start --web` runs the whole UI with the mock engine and the webcam.
- **Android emulator:** AVD with back and front cameras set to **Webcam0**. Stream to MediaMTX at `rtmp://10.0.2.2:1935/live/test`.
- **MediaMTX:** `docker-compose.yml` (RTMP on 1935); watch with VLC or ffplay.
- **Jest:** unit tests for the overlay state logic (clock, score, period, presets).
- **iPhone:** final checks on a real iPhone only.

## 9. Milestones

- **M0 – Scaffold and pipelines** (built): Expo TS app with five placeholder screens, navigation, Zustand, ESLint/Prettier, Jest; `superlive-engine` returning "hello" on web/Kotlin/Swift; `ios-build.yml`, `build-ios.ps1`, MediaMTX compose; README.
  - ✅ Done when: web shows "hello from web", the Android emulator shows "hello from Kotlin", and the IPA built in GitHub Actions installs via Sideloadly and shows "hello from Swift".
- **M1 – Overlay system and all screens (web mode)** (built): the overlay data model, renderer and capture pipeline; overlay editor; presets; live control; destinations manager. The mock engine shows the webcam with layers on top.
  - ✅ Done when a whole fake match flow runs in Chrome.
- **M2 – Android engine:** RootEncoder preview, camera or test pattern source, overlays burned in, start/stop RTMP(S), switch camera, mute, zoom, status and stats events, foreground service.
  - ✅ Done when the emulator streams with scoreboard and logo to MediaMTX and to a private YouTube stream.
- **M3 – iOS engine (built):** the HaishinKit implementation of the same API.
  - ✅ Done when the iPhone streams with overlays to MediaMTX and YouTube over Wi-Fi and 4G for 15 minutes without problems.
- **M4 – Reliability (built):** reconnect, adaptive bitrate, background handling, battery and heat warnings.
- **M5 – YouTube OAuth flow** (Phase B, built).
- **M6 – Facebook Login flow** (Phase C). Built 2026-12-19 together with an owner-requested UX restructure: platform-first flow, event creation, overlay library with HTML overlays, full-screen Live screen.
- **M7 – Polish:** Vietnamese/English UI, app icon "SuperLive", onboarding, crash-safe state (a running clock survives the app being backgrounded).
