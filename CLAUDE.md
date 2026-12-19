@AGENTS.md

## Working agreement

- The full build brief is in `docs/BRIEF.md`: read it before starting any milestone. It is milestone-gated (M0 scaffold → M1 overlays/web → M2 Android engine → M3 iOS engine → M4 reliability → M5 YouTube OAuth → M6 Facebook Login → M7 polish).
- Work one milestone at a time. After each one, give a short verification checklist and stop for the owner's OK.
- Owner is on Windows with no Mac and no paid Apple account; iOS is built by GitHub Actions and sideloaded (see README §5–6).
- Check current library docs before coding (Expo SDK 58, RootEncoder 2.8.x, HaishinKit 2.3.x, react-native-view-shot, YouTube Live API, Facebook Live API). Do not write HaishinKit code from memory.
- Never commit secrets, stream keys or tokens; they live in expo-secure-store on device.

## Status

- Repo: https://github.com/huubao439/superlive (public, so macOS Actions minutes are free).
- M0 (scaffold + pipelines): built 2026-12-19, waiting for on-device verification (web / Android emulator / Sideloadly IPA).
- Known: `create-expo-module --local` hangs on the owner's Windows machine; write module files by hand from the `expo-module-template-local` package.
- M3 plan: HaishinKit 2.3.x is SPM-only; add it to `modules/superlive-engine/ios/SuperliveEngine.podspec` via React Native's `spm_dependency`, verified in CI first.
