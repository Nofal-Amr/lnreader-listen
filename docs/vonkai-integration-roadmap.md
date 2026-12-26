# Vonkai 2.1.5 integration plan

## Baseline
- Upstream stable v2.1.5: 90e0bd99e628101db66379ad1c3c757473926b05.
- Existing production r30: d6bdbe0f55e516995d437d2e0c8e36be69a58ebe.
- 85 upstream-only commits, 40 fork-only commits. A local git merge-tree dry run identified 62 conflicting paths, including generated bindings and splash assets. No production branch changes.

## Stages and acceptance gates
1. Preserve upstream 2.1.5 platform dependencies, persistent reader WebView, bounded infinite scrolling, native chapter lists, database migrations, backup fixes and tests.
2. Port Vonkai identity/application ID and signing continuity; retain release/upgrade compatibility. Verify r30 library restoration before any APK release.
3. Reconcile TTS contract at source (TypeScript Nitro spec, Kotlin/Swift implementations); regenerate bindings rather than hand-merging them. Keep shared player, native prefetch, voice rules, online/offline providers, headset controls, sleep timer, and engine recovery. Integrate upstream cancellation and reader lifecycle tests. Distinguish transient fetch failures from empty chapters.
4. Port Browser and OLED hotfix branch `fix/r30-oled-browser`. Verify stable viewport geometry, true immersive status/navigation bars, temporary controls, accessible reveal (top edge/Back), no scroll-triggered control flicker, pause/stop highlight cleanup. Extend optional OLED mode to reader and full/mini player: dim auto-hide controls, black theme option, no fixed bright controls, optional subtle motion for unavoidable elements. Avoid promising zero burn-in; test on actual phones.
5. Cross-device, offline-first sync for Android and desktop. Identify online books by plugin + canonical path and local EPUBs by stable identity/fingerprint. Sync library, categories, read flags, bookmarks, reading/listening anchors, and explicit deletions. Use local outbox and idempotent operations, per-user authorization and conflict resolution; do not overwrite an actively reading device with remote progress. Keep credentials and chapter downloads local by default. Reuse backup for safety, not as the sole sync protocol.
6. Windows desktop feasibility: share TypeScript domain logic, sync protocol and text pipeline where possible. Evaluate a desktop shell and platform voice adapters; prototype exact preferred Android Google TTS voice identification before promising identical output. Keep local Android voice; compare officially supported cloud voices and desktop native voices, costs and offline behavior. No credentials in repo.
7. Run format/lint/typecheck, targeted and full Jest suites, native builds, actual device tests on both OLED phones (rotation, pop-up, system gestures, input, selection, playback, headset/Watch, interrupted network). Review migrations and rollback before publishing a separate test APK; never replace r30 until accepted.

## First hotfix
The r30 browser-only branch is independent of the migration so it can be tested early. Type-check and 11 targeted Jest tests passed locally; lint exited successfully with warnings. No Android runtime/physical-device verification yet. The integration branch remains an upstream baseline, not a finished merged app.

## Draft integration checkpoint (not a release)
- Merged the r30 OLED browser branch into the upstream 2.1.5 baseline, manually reconciling conflicting paths.
- Kept upstream platform and reader changes, fork application identity and TTS contract; regenerated the Nitro bridge with the upgraded generator. Reapplied the WebView ad-block patch to 14.0.1 (patch context check passed; lockfile updated).
- Added quick sleep-timer start (5/10 minutes among other presets), extend (+5/+10 from remaining time), and direct links from reader, player and browser.
- TypeScript checks and focused reader/sleep-dialog tests (26 tests) passed in the working tree before final native build verification. No device testing or APK verification yet. Do not merge or release until native build, migration tests, complete regression run, and actual two-phone usage pass.
- Sync and desktop work are still planned, not implemented. Fixed-control burn-in risks in the normal reader require device validation and a dedicated OLED pass.

## QA checkpoint 2 — test APK, OLED, sync
- Added a push-triggered test APK workflow on the draft branch. It uses a separate Android package suffix `.test` and uploads an Actions artifact, not a production release. Native Expo prebuild succeeded locally; actual Gradle assembly and device verification remain necessary.
- Full regression exposed a duplicate JavaScript controller declaration that prevented the reader page from loading. Unified placement with normalized saved positions and preset fallback. Added a DOM regression for OLED-hidden controls and footer. OLED mode is opt-in from reader display settings; temporary chrome hides after inactivity, except while searching. The full player also offers a completely black, tap-to-reveal listening screen.
- Google Drive beta sync is explicitly user-triggered under Backup → Google Drive → Sync library & progress. Uses existing Google authorization and separate per-installation snapshots, additive merge keyed by plugin and path. It does not send downloaded chapters, local EPUBs, credentials, or settings. Bookmarks/read flags are additive and progress never decreases. The current listening paragraph is approximated as chapter percentage. Google OAuth package/signing configuration must be checked for the isolated test variant; no credentials are included.
- Automatic foreground/background sync, precise paragraph anchors, remote deletions/category sync, and native desktop are not yet implemented. Test on two devices with the same Google account before relying on it. Remote snapshots are not end-to-end encrypted; use only an account you control.
- Desktop path: a Google Play-enabled Android emulator on Windows can reuse the Android engine and the same app, subject to the voice being available there. A native Windows port requires separate voice/platform adapters; do not equate Google Cloud voice names with the Android engine's US Voice V.

## QA checkpoint 3 — foreground auto-sync (separate draft)
- Added opt-in automatic sync when the library is focused or the app returns to foreground on that screen, throttled to once per minute and limited to the Google account that enabled it. Disabled on sign-out, skipped in incognito mode; manual sync still available. Sync is deliberately not run from an active reader screen.
- The receiving phone now updates the Continue Reading cache using the local chapter ID after the database transaction commits. The first checkpoint's complete test suite passed (1,389 tests / 173 suites); the follow-on has additional account/opt-in tests.
- Still beta: no true background sync, no exact sentence/paragraph anchor across differently formatted chapters, no deletions or EPUB/category sync. Both phones must have the relevant plugins installed. Test build Google authorization and actual two-device handoff are still required.
