# Candidate 1 device acceptance

Base: Test 3 (049b42c9bc30c816593c7069e55f4a6c8e5d8e12). Development branch draft/v2.1.5-reader-c1. Draft PR #1. No production merge.

## Changes
- New speech rules button on the transient reader TTS controller; opens the dedicated Rules tab on every request. Clean retains cleanup and stored chapter settings. Settings opens its normal Reader tab.
- Sleep timer shows remaining time and distinguishes replacing vs extending. Timer commands wait for the native session and successful completion; no duplicate command while pending. +5/+10 are available for active minute timers in the dialog and TTS settings. Existing presets and chapter modes remain.
- Controls wrap within viewport; timer and rules targets increased. Existing OLED visibility policy remains.
- Rule processing, database, signing, Google Drive sync, browser gestures and offline downloads are unchanged. Shared timer hook/dialog also serve browser/player and should be regression-tested there.

## Verification
Targeted four Jest suites: 48 tests passed locally. Full Android workflow and physical phone checks are required. Existing lint warnings outside the changed scope remain.

## On both phones
1. Export backup, install isolated test APK over Test 3 only if signing matches. Keep current production app installed.
2. Reader: expand transient TTS controls; tap clock then 5 min, lock screen and use Bluetooth. Confirm playback pauses once at expiry.
3. Start 10 min, extend +5 then +10; check remaining time. Cancel and wait past original deadline. Check custom timer and end-of-chapter modes with auto-next on/off.
4. Tap Rules during playback, open existing rule list, close it, switch settings tabs, then reopen Rules. Check position and playback do not change on open/close.
5. Add/edit/disable/delete a temporary rule, restart the app, verify persistence and no unrelated rule changes. Existing rule editing/refetch behavior is unchanged.
6. Check small display and large text, full-screen, dark listening, and system Back. Hidden controls should remain hidden; no bright fixed controls added.
7. Check timer in browser and standalone player; verify browser normal taps and existing fullscreen behavior. No browser gesture changes here.
8. On A/B, add one novel and sync, switch devices and resume, go offline and return. Confirm no duplicated novels or lost progress.

Record Pass/Fail/Pending, phone Android version and steps for failures. Do not clear data to roll back. If Android disallows a downgrade, use the previous known-good code rebuilt with a compatible version and the same signing identity. Do not start C2 until owner approval.
