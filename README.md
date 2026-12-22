# SuperLive

Stream a phone camera live to YouTube and Facebook with broadcast overlays (scoreboard, your own HTML overlays, images, banner, ticker) burned into the video. Built for amateur football matches streamed from one iPhone.

**Status: M6 built (Facebook sign-in) together with the new app flow:** pick YouTube, Facebook or RTMP → sign in → pick or create an event → stream setup → full-screen Live screen with overlay switches, score buttons and the match clock. Reliability (M4) and the iOS engine (M3) compile in CI and await a device test; everything works on web; Android is on hold. Sign-in needs your Google client IDs (§9) and a Meta App ID (§10).

**The flow:**

1. **Home:** choose where to go live (YouTube, Facebook or any RTMP server with a stream key).
2. **Sign in**, then pick one of your upcoming events or **create** one (title, description, privacy, schedule, thumbnail on YouTube; profile or Page on Facebook). A stream key works too.
3. **Stream setup:** camera, orientation, quality, and shortcuts to Overlays and Teams.
4. **Live:** full-screen preview. GO LIVE / stop button; the layers button opens the overlay list where each overlay is switched on or off; the bottom bar has −/+1 for each team and the clock start/pause, with period, ±1 min and added time under the clock's menu.

**Overlays** are a library: add as many as you like, drag and resize each one on the canvas, and switch them on and off before or during the stream. Kinds: the built-in scoreboard, **HTML** (your own HTML + CSS, with placeholders such as `{{homeScore}}`, `{{clock}}`, `{{homeName}}` filled in live; scripts are not run), images (lineups, posters, logos), a lower-third banner and a scrolling ticker.

| Layer               | Version                                                                      |
| ------------------- | ---------------------------------------------------------------------------- |
| Expo SDK            | 58 (`expo` 58.1.x, React Native 0.88, React 19.3)                            |
| Navigation          | Expo Router 58 (`src/app/`)                                                  |
| State               | Zustand 5                                                                    |
| Tests / lint        | Jest 30 + jest-expo, ESLint 9 (flat config) + Prettier 3                     |
| Android engine (M2) | RootEncoder 2.8.2 (JitPack)                                                  |
| iOS engine (M3)     | HaishinKit.swift 2.3.x (Swift Package Manager only; needs Xcode 26, iOS 15+) |

---

## 1. Prerequisites (Windows)

- Node.js 22+ (24 recommended) and Git.
- GitHub CLI for iOS builds: `winget install --id GitHub.cli`, then `gh auth login`.
- For the Android emulator: Android Studio (see §3).
- For the local RTMP server: Docker Desktop, or the MediaMTX Windows binary (see §4).

```powershell
npm install
npm run check      # typecheck + lint + unit tests
```

## 2. Run on the web (mock engine)

```powershell
npm run web        # same as: npx expo start --web
```

Chrome opens the app. The Engine card on the Home screen should show **hello from web** and `status: idle (pong from web)`.

The web engine shows your webcam (or a moving test card) with the overlay layers composited on a canvas. It never streams for real: GO LIVE simulates connecting → live and emits fake stats. Signing in to YouTube or Facebook on web is real, so events you create and start appear on your channel or Page; use Private for tests.

To try the reliability features while "live" on web, open the browser console and run:

```js
__superliveMock.setNetwork('down'); // also: 'congested', 'ok' (going offline in DevTools works too)
__superliveMock.setThermal('serious'); // 'nominal' | 'fair' | 'serious' | 'critical'
__superliveMock.setBattery(0.15, false); // level 0..1, charging
```

Switching to another browser tab while live shows the "Be right back" card, like leaving the app on iOS.

## 3. Run on the Android emulator (real native module)

### One-time setup

1. Install **Android Studio**. During setup, keep the Android SDK, the SDK Platform-Tools and the Android Emulator selected.
2. Point the tools at the SDK and JDK. Android Studio bundles a JDK, which is safer than the JDK 17 already on this machine:
   ```powershell
   setx ANDROID_HOME "$env:LOCALAPPDATA\Android\Sdk"
   setx JAVA_HOME "C:\Program Files\Android\Android Studio\jbr"
   # Then add %ANDROID_HOME%\platform-tools and %ANDROID_HOME%\emulator to PATH and open a new terminal.
   ```
3. Create an emulator that uses your webcam:
   - Android Studio → **Device Manager** → **Create device** → Pixel 8 (or similar) → a recent **x86_64 Google APIs** system image.
   - Under **Show Advanced Settings** → **Camera**, set **Back: Webcam0** and **Front: Webcam0**. If the emulator complains that both cameras use the same webcam, set Front to _Emulated_.
   - To do the same by hand, edit `%USERPROFILE%\.android\avd\<name>.avd\config.ini` and set `hw.camera.back=webcam0` and `hw.camera.front=webcam0`.
4. Start the emulator from Device Manager.

### Build and run

```powershell
npm run android    # = npx expo run:android  (prebuild → Gradle → install → Metro)
```

The first build takes several minutes. The Home screen should show **hello from Kotlin**.

After that, JS changes reload instantly. You only need to rebuild after native changes (the `modules/` code, `app.json` or new native libraries).

> `android/` and `ios/` are generated by `expo prebuild` and git-ignored. Never edit them by hand. Change `app.json`, config plugins or `modules/` instead.

## 4. Local RTMP server (MediaMTX)

Run it with Docker:

```powershell
docker compose up -d          # RTMP on :1935, HLS on :8888
```

Without Docker, download `mediamtx_vX.Y.Z_windows_amd64.zip` from <https://github.com/bluenviron/mediamtx/releases>, unzip it and run `mediamtx.exe`. The defaults are the same.

| Publisher                | URL                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| Android emulator         | `rtmp://10.0.2.2:1935/live/test` (`10.0.2.2` is the emulator's alias for your PC)                      |
| iPhone on the same Wi-Fi | `rtmp://<PC-LAN-IP>:1935/live/test` (find the IP with `ipconfig`; allow port 1935 in Windows Firewall) |

Watch the stream:

- `ffplay rtmp://localhost:1935/live/test` (low latency)
- VLC → Media → Open Network Stream → `rtmp://localhost:1935/live/test`
- A browser, over HLS: <http://localhost:8888/live/test>

To check the server without the app, send it an FFmpeg test signal:

```powershell
ffmpeg -re -f lavfi -i testsrc=size=1280x720:rate=30 -f lavfi -i sine=frequency=440 `
  -c:v libx264 -preset veryfast -g 60 -c:a aac -f flv rtmp://localhost:1935/live/test
```

## 5. Build the iOS IPA (GitHub Actions, no Mac)

The `.github/workflows/ios-build.yml` workflow runs on a macOS runner. It runs `expo prebuild` and `pod install`, then an unsigned `xcodebuild archive`, and uploads `SuperLive-<variant>-unsigned.ipa` as an artifact for 7 days.

**One-time setup:** create a GitHub repo and push this project:

```powershell
gh repo create superlive --private --source . --push   # or --public
```

**Each build:**

```powershell
npm run build:ios                 # release: standalone, JS bundle embedded
npm run build:ios -- devclient    # Debug dev client: loads JS from Metro on your PC
```

The script checks that the git tree is clean, pushes, triggers the workflow, follows the run live, and downloads the IPA into `.\dist\`. You can also start it from the GitHub **Actions** tab (**iOS build** → **Run workflow**), or push a tag `v*` for a release build.

**Without the `gh` CLI:** open the repo's **Actions** tab, click the latest green **iOS build (unsigned IPA)** run, and download the IPA zip under **Artifacts** at the bottom of the run page (you must be signed in to GitHub). Unzip it to get the `.ipa`.

**About cost:**

- On a public repo, standard macOS runners are free.
- On a private repo, macOS minutes count 10× against the free quota of about 2,000 minutes, which leaves roughly 200 macOS minutes a month.
- Builds run by hand, on `v*` tags, and on pushes to `master` that change `modules/superlive-engine/ios/**`. CocoaPods and Swift packages are cached. The cheap Linux `ci.yml` (typecheck, lint, tests) runs on every push.

**Which variant to use:**

- **release**: what you take to a match. It runs without your PC.
- **devclient**: for development. Install it once. Then run `npm run start:dev-client` on your PC, with the phone on the same Wi-Fi, and open the app. JS and overlay changes load from Metro with no rebuild. Rebuild only when native code changes.

## 6. Install on the iPhone with Sideloadly (free Apple ID)

1. On Windows, install **iTunes** and **iCloud** from **apple.com**, _not_ from the Microsoft Store; Sideloadly needs the apple.com versions. Then install **Sideloadly** from <https://sideloadly.io>.
2. Connect the iPhone by USB, unlock it and tap **Trust This Computer**. iTunes should see the phone.
3. Open Sideloadly and drag `dist\SuperLive-release-unsigned.ipa` onto it. Select your iPhone, enter your Apple ID and click **Start**. Using a secondary Apple ID is fine and recommended.
4. On the iPhone, the first time only:
   - **Settings → Privacy & Security → Developer Mode → On.** This needs iOS 16 or later; the phone restarts. The switch appears only after the first sideloaded install.
   - **Settings → General → VPN & Device Management** → tap your Apple ID → **Trust**.
5. Open **SuperLive**. The Home screen should show **hello from Swift + HaishinKit 2.3**.

**Free Apple ID limits:**

- The app **expires after 7 days**. Re-sign it by running Sideloadly again with the same IPA; your data is kept. Sideloadly's auto-refresh can do this over Wi-Fi while the PC is on.
- At most 3 sideloaded apps can be active at once, and 10 new App IDs can be created per week.
- Only basic capabilities work: camera, microphone, audio background mode and network. Push notifications, App Groups and iCloud won't work. SuperLive doesn't use them.

## 7. Project layout

```
src/
  app/                 Expo Router screens: index (platform choice), youtube/, facebook/
                       (sign-in, events, create), destinations (stream keys), setup, live,
                       overlays/ (library + editor), teams
  components/, features/   Shared UI
  engine/              The only import point for the streaming engine ('@/engine')
  overlay/             Overlay model, capture to PNG, layout; html/ = HTML overlay renderer
  youtube/, facebook/  Platform APIs, sign-in, broadcast lifecycle
  live/                startLive / stopLive for any target
  store/               Zustand stores (+ __tests__)
modules/superlive-engine/   Local Expo module (autolinked)
  src/*.types.ts       The engine API contract shared by all platforms
  src/*Module.ts       Native binding (requireNativeModule)
  src/*Module.web.ts   Web mock engine
  android/             Kotlin (RootEncoder from M2)
  ios/                 Swift (HaishinKit from M3)
locales/               iOS permission strings (EN/VI)
scripts/build-ios.ps1  Trigger + download the iOS build
docker-compose.yml     MediaMTX
```

## 8. Scripts

| Command                            | What it does                                        |
| ---------------------------------- | --------------------------------------------------- |
| `npm run web`                      | Web app with the mock engine                        |
| `npm run android`                  | Build and run on the emulator or a connected device |
| `npm run start:dev-client`         | Metro for an installed dev client (Android or iOS)  |
| `npm run build:ios [-- devclient]` | Cloud iOS build → `dist/*.ipa`                      |
| `npm run check`                    | Typecheck + lint + tests                            |
| `npm run format`                   | Prettier                                            |

## 9. YouTube sign-in (Google OAuth)

With a Google account signed in, Go Live creates a new YouTube broadcast each time, starts it and ends it on Stop. There's no stream key to copy. Manual RTMP destinations keep working without this.

**One-time setup in Google Cloud** (free, about 15 minutes):

1. Open <https://console.cloud.google.com>, create a project (for example **SuperLive**).
2. **APIs & Services → Library**: search **YouTube Data API v3** and click **Enable**.
3. **Google Auth Platform** (OAuth consent screen):
   - **Branding**: app name _SuperLive_, your email as support and developer contact.
   - **Audience**: user type **External**, publishing status **Testing**. Under **Test users**, add the Google account(s) that own your YouTube channel.
   - **Data access**: add the scope `https://www.googleapis.com/auth/youtube`.
4. **Clients → Create client → iOS**: bundle ID `com.superlive.app`. Copy the **Client ID** (`…apps.googleusercontent.com`).
5. **Clients → Create client → Web application** (for testing on the PC):
   - Authorized JavaScript origins: `http://localhost:8081`
   - Authorized redirect URIs: `http://localhost:8081/oauthredirect`
   - Copy the **Client ID**. Ignore the client secret: the app never uses one, so don't paste it anywhere.
6. Put the IDs where the app can find them (they are not secrets, but stay out of git):
   - **PC (web testing):** a `.env` file in the project root (gitignored; Expo loads it automatically):

     ```
     EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=1234-abc.apps.googleusercontent.com
     EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=1234-def.apps.googleusercontent.com
     ```

   - **iPhone build:** on GitHub open the repo → **Settings → Secrets and variables → Actions → Variables** tab → **New repository variable**, and add the same two names and values. The workflow passes them into the build.

   `app.config.js` registers the iOS redirect scheme (the reversed iOS client ID) automatically. Alternatively the IDs can go in `app.json` under `extra.google` (`iosClientId`, `webClientId`).

7. Build the iPhone app: GitHub → **Actions → iOS build (unsigned IPA) → Run workflow**, then install the new IPA (§6). Restart `npx expo start` after editing `.env`.

**Using it:** Home → **YouTube** → **Sign in with Google** → pick the channel's account → allow YouTube access. Then pick an upcoming event (also ones made in YouTube Studio) or **Create event**, check the setup and go live.

**Good to know:**

- Google shows "Google hasn't verified this app" because the app is in Testing. Click **Continue**. Publishing the app (verification) is only needed for accounts that aren't test users.
- In Testing, Google expires the sign-in after **7 days**; the app asks you to sign in again. (The sideloaded app itself also needs re-signing every 7 days.)
- The channel must have live streaming enabled: <https://www.youtube.com/features> (phone verification, can take up to 24 hours). The app says so plainly if it isn't.
- Each stream uses about 10 of the 10,000 free API units per day.
- On web the sign-in lasts one hour (Google's browser flow has no refresh token); on the iPhone it refreshes by itself.
- If a stream fails mid-match, the Live screen offers **Retry** (same watch link) or **End broadcast**. If you stop, the broadcast ends and the recording stays on the channel. An event that never went live is kept, so you can use it later or delete it from the events list.

## 10. Facebook sign-in and matches (Meta app)

Sign in, pick your profile or a Page, then **Create Live** (go live now) or, on a Page, **Schedule match** (a Facebook live video event). A stream key from Live Producer keeps working without this.

**Setup (done for the SuperLive Meta app):** use cases "Live Video API" and "Manage everything on your Page"; Facebook Login for Business with a configuration (user access token; `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `publish_video`); iOS platform with bundle ID `com.superlive.app`. The App Secret is never used: don't paste it anywhere.

- **PC:** `EXPO_PUBLIC_FB_APP_ID` and `EXPO_PUBLIC_FB_CONFIG_ID` in `.env`, then restart `npx expo start`.
- **iPhone build:** repository variables with the same names (same place as §9). `app.config.js` registers the `fb<APP_ID>` scheme.
- **Redirects:** web uses `http://localhost:8081/oauthredirect` (allowed automatically in Development mode); the iPhone uses `fb<APP_ID>://authorize`. If Facebook says "URL blocked" on the iPhone, add that address under Valid OAuth Redirect URIs.

**Matches:**

- **Facebook currently refuses to let apps create scheduled lives** ("Scheduled Live has been deprecated", seen on a real Page on 2026-12-22, although Meta's guide still describes it). Create the event by hand in Live Producer. The points below apply only if Facebook accepts it.
- Kick-off is Vietnam time, 10 minutes to 7 days ahead (Facebook's limit for apps). For later matches create the event in Live Producer: it shows in the list too.
- The match page has the link and a ready Zalo message to copy or share, plus Edit and Cancel.
- GO LIVE on a match asks **Start now** (public at once) or **Wait for kick-off** (private preview; Facebook puts it on air at the start time if video is arriving). Tap the status label at the top of the live screen for the link and **Start now**. Stopping a preview keeps the match scheduled.
- Facebook doesn't return the start time except in a deprecated field the app doesn't use: matches made or edited in the app show the time saved on the phone, others say "Time on Facebook".

**Good to know:**

- In **development mode** only accounts with a role on the Meta app can sign in. Others need App Review and a published app.
- Facebook only allows live video from accounts at least 60 days old, on a profile or Page with at least 100 followers.
- The sign-in can't be renewed without a server. Settings shows until when it lasts: sign in again before a match if it is short.

## 11. Pro scoreboard (engine-drawn, GOAL animation)

The "Pro scoreboard" design (Add → Scoreboard → Pro; built from the OTSV package, so the code and
the saved style id still say `otsv`) is drawn by the streaming engine itself on
every frame, so its 5-second GOAL animation is part of the video sent to YouTube / Facebook, not
only the screen. Code: `modules/superlive-engine/ios/OtsvBoard.swift` (iPhone) and
`modules/superlive-engine/src/web/otsvBoard.ts` (web mock); logo and GOAL sprite sheets are in
`modules/superlive-engine/ios/OTSV/`. Score, team 2's short name and the clock come from the
match; team 1's text, the middle logo, the colours and the GOAL switch are on its Scoreboard
Setting screen. The GOAL panel and sweep take the scoring team's colour: the pink/red artwork is
turned grey at load and blended over the team colour ("hard light"), so the white GOAL text and the
ball stay white. The clock box is a darker shade of team 1's colour. Both renderers must stay in
sync.

The board font (FVH Premier League Bold) is licensed, so it is **not** in this public repo:

1. Copy `FVH PremierLeagueW01-Bold.otf` to `public/fonts/otsv-board.otf` (git-ignored).
2. The web dev server then uses it, and `npm run build:ios` adds it to the downloaded IPA
   (`scripts/add-board-font.ps1`; run that script by hand on an IPA downloaded from the Actions
   page). Without the file the board uses Avenir Next Bold.

Only one scoreboard should be on air at a time (hide the classic one when the Pro board is on).

## 12. New match and the camera watchdog

- **New match on Next:** tapping **Next** on the setup screen resets the score, period and clock
  to 0 - 0 / 1H / 00:00 (`matchStore.startNewMatch`), unless the match is already fresh or a stream
  is still running (no note, no Undo). Scores set on the live screen before GO LIVE are kept.
- **Camera watchdog (iOS):** two `FrameClock` mixer outputs note the last raw camera frame
  (track 0) and the last finished frame (track 255). After 3 s without frames the engine builds a new
  mixer and camera session (while live it first re-attaches the camera; a rebuild makes the stream
  reconnect). After three tries it sends `onPreviewStatus` "failed", the live screen shows **Restart
  camera** (`engine.restartPreview()`), and the engine still tries every 15 s.
- **Why a new mixer:** a stopped HaishinKit `MediaMixer` keeps its last frame time and can drop every
  frame after a restart (black picture until the app is reopened). `StreamEngine.retireMixer`
  explains it; never start a stopped mixer again.
- Leaving the live screen and tapping **Next** again restarts a camera that had failed. A
  `startPreview` that takes over 10 s is restarted once by itself
  (`src/features/live/previewHealth.ts`).
- On web: `__superliveMock.freezePreview()` and `__superliveMock.hangPreview(true)` fake both.

## 13. Live screen camera controls

- **Tap to focus:** a tap on the picture is mapped to 0…1 of the video frame (the preview is
  letterboxed, `src/features/live/framePoint.ts`) and sent as `engine.setFocusPoint(x, y)`. iOS
  turns it into AVFoundation's sensor coordinates (landscape-right; portrait rotated, front camera
  mirrored) and sets continuous autofocus and exposure there. A yellow square shows the spot.
- **Pinch to zoom** (two fingers) and the mouse wheel / trackpad pinch on web: `engine.setZoom`.
- **Mic level:** the engine sends `onAudioLevel` (0…1, ~10/s; -50 dB…0 dB) from a mixer output
  on the mixed audio (`AudioMeter.swift`; web: Web Audio analyser in `src/web/audioMeter.ts`);
  the mic button fills green. `__superliveMock.setAudioLevel(0.7)` fakes it on web.
- **X / Stop** go back to the event's setup page, not the list of events.

## 14. Setting the match clock by hand

The live screen's Match panel shows the clock as the board shows it and has a `mm:ss` box with
**Set clock** (e.g. 25:00 when the second half of a 25-minute-a-half game kicks off), plus ±10 s,
±1 min, Reset and the half length. Setting stores `matchStore.clockSetAtMs` and restarts the
counted time from there, keeping the clock running or paused; `formatClock(..., setAtMs)` shows
that time and counts on. The clock never stops by itself at the end of a half (45:00 → 45:01 …):
pause it or pick HT / FT. Changing period or
resetting drops the set time. With the right half length, 2H starts at the half length anyway.

## 15. Language, intro and resuming a live

- **Language:** English and Vietnamese (M7). The English text is the key: screens call
  `t('Text {name}', { name })` from `useT()` (`src/i18n`), lists defined outside components wrap
  their labels in `mark()` and translate them with `t()` where they are shown, and the Vietnamese
  text is in `src/i18n/vi.ts`. `src/i18n/__tests__/coverage.test.ts` fails when a text has no
  Vietnamese, a Vietnamese entry is no longer used, or the `{placeholders}` differ, so adding a
  string means adding its translation. The choice (phone language / Tiếng Việt / English) is in
  Settings → Language and stored in `superlive.app`; "phone language" uses expo-localization.
  iOS permission prompts are translated through `locales/*.json`.
- **Intro:** the first launch opens `/welcome` (language, how it works, camera and microphone
  access through `engine.requestPermissions()`). Settings → **Show the intro again** reopens it.
- **Resuming after the app was killed:** going live saves what is streaming (never the key) in
  `superlive.liveSession`; a normal Stop clears it. If the app closes while live, Home shows
  **Your live was cut short** with **Resume** (opens the live screen with the same destination,
  score and clock; a YouTube key or Facebook stream URL is fetched again) and **End** (ends the
  YouTube/Facebook broadcast) or **Dismiss** (stream key). The score and a running clock were
  already kept across restarts (the clock counts from a saved start time).
