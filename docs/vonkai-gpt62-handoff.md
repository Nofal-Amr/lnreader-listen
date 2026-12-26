# Vonkai implementation brief for GPT-6.2

Read this first, then [the release roadmap](vonkai-stability-roadmap.md), AGENTS.md and TESTING.md. The owner wants small reviewable Android versions. Respond in Egyptian Arabic. This brief narrows the first candidate to reader navigation and timer usability. The remaining roadmap is a backlog. No features shipped with this document.

## Start from the correct code

- Repository Nofal-Amr/lnreader-listen. Verified Test 3 base draft/v2.1.5-auto-sync at 049b42c9bc30c816593c7069e55f4a6c8e5d8e12. The docs branch holds this brief. Fetch it separately. Inspect any newer commits and existing work before starting. Preserve staged edits. Use a clean worktree or GitHub branch draft/v2.1.5-reader-c1 from the verified application base. Resume the same branch if it exists. Never reset user work.
- Check the prior [test build](https://github.com/Nofal-Amr/lnreader-listen/actions/runs/51914456196). Its ZIP expires January 9, 2027. Rebuild the pinned SHA if necessary. CI success leaves device checks pending. Record baseline issues separately. A development build can proceed while awaiting physical tests. Resolve critical playback or data-loss regressions before promotion.
- Keep production, release tags, upstream dependencies, test package ID, signing, Drive scope and database schema unchanged. Do not merge or publish in this iteration.

## C1 user journeys

1. From visible reader playback controls, one tap opens the existing timer. A second tap sets 5 or 10 minutes. With a running minute timer, +5 and +10 add to the actual remaining time. Show time remaining and cancel clearly. Keep 15/30/45/60/90, custom, end of chapter, N chapters and shake preferences. Distinguish replacement from addition. Never silently convert chapter mode to minutes. Keep timer controls reachable on small screens at large font sizes.
2. From visible playback controls, reach the actual rule list in at most two taps with no scrolling through stored chapters. Expose Add, Edit, Disable and Delete using existing behavior. Preserve normal settings entry. Returning from rules must leave chapter, selected paragraph and playback state intact. No permanent OLED overlay. Prefer one clearly labelled Rules action on the transient controller, with an overflow option if narrow. Keep visible targets at least 48dp where practical, label them for TalkBack and test enlarged text.
3. Avoid changing speech processing, editing semantics, browser gestures, sync, downloads or desktop in C1. If selection-based rule creation needs a new bridge or editor state, queue it for C2.

## Implementation map and evidence

- assets/reader/js/index.js already renders TTS-SleepTimer and posts tts-sleep-timer. assets/reader/js/core.js updates status. Check the actual controller CSS and the project's asset build path. The embedded reader differs from the browser. Reuse the message bridge, validate action names, never inject selected text as executable JS.
- src/screens/reader/components/WebViewReader.tsx already opens TtsSleepTimerDialog.tsx and passes onExtend. src/services/listen/useSleepTimer.ts already contains presets and extendedSleepMinutes. ReaderBottomSheet/ListenSettingsSection.tsx is another entry. Keep both consistent. Check pending session readiness and error handling before closing on a command. The hook currently uses optional calls on a nullable session. Test a delayed session before declaring a bug. Avoid a second countdown or additional native sessions.
- modules/nitro-tts/android/src/main/java/com/margelo/nitro/nitrotts/SleepTimerController.kt computes a deadline using SystemClock.elapsedRealtime(). Preserve the native owner. That clock includes deep sleep. Callback delivery and actual playback pause still need device tests. A stale JS snapshot can lose precision, so measure drift before expanding native scope.
- src/screens/reader/ReaderScreen.tsx owns lazy mounting in openReaderSheet and pendingSheetPresentRef. Route an explicit rules request through that path. ReaderBottomSheet/ReaderBottomSheet.tsx starts at index 0. Resolve cleanTab by key and apply every explicit request, including reopens after switching tabs. Avoid a stale target on normal opens. ReaderBottomSheet/CleanTab.tsx currently renders report, cleanup, StoredChaptersSection and then rules. Prefer a direct Rules subview or measured anchor once layout is ready. Preserve manual access to cleanup and storage. Reuse SpeechRulesSection.tsx. Opening or dismissing must never invoke setTts or refetch. Editing currently triggers refetch. Check that playback and highlight remain aligned.
- Keep commits independently reviewable. Suggested order is regression tests, navigation, timer UX fixes supported by tests, then build configuration and release notes. Follow existing localization and shared test helpers. Avoid unrelated formatting.

## Automated evidence

Use the pinned pnpm and Node versions from the repo and CI. Install with pnpm install --frozen-lockfile in a clean checkout. Run these from the repository root before and after.

```sh
NODE_ENV=test BABEL_ENV=test pnpm test --runInBand --runTestsByPath src/services/listen/__tests__/useSleepTimer.test.ts src/screens/reader/components/__tests__/TtsSleepTimerDialog.test.tsx
pnpm run check
NODE_ENV=test BABEL_ENV=test pnpm test --runInBand
```

Baseline evidence from the local workspace on December 26, 2026. Both targeted Jest suites passed, 11 tests total. No device testing or complete suite rerun in this research pass.

Check existing coverage and add missing cases for 90,000 ms + 5 minutes = 390,000 ms, repeated extensions after state updates, no extension in chapter mode, cancellation, invalid input, delayed native readiness, first mount and second open after switching tabs, normal settings after Rules, and no accidental pause, next, double dispatch or refetch. Exercise the actual bridge where possible. Report baseline failures separately. If full check is blocked, run lint, type-check and relevant suites individually. Never report skipped tests as passed.

## Build and handoff

.github/workflows/vonkai-test-apk.yml currently auto-runs only for two named draft branches. Add the exact new C1 branch to its push list on that branch if needed. Keep permissions read-only, Jest test environment and -PvonkaiTestBuild=true. Do not broaden triggers to every branch. Manual dispatch requires the workflow on the default branch. Check Actions on the final SHA, resolve failures, verify the artifact name and expiry and distinguish ZIP checksum from APK checksum. Provide commit, diff, test counts, known gaps, link, installation and rollback instructions. Open a draft PR against the application base if available. Stop at C1 for device feedback.

| Two-phone acceptance | Expected result |
| --- | --- |
| Start 5 minutes, lock screen, use Bluetooth, unlock after expiry | One pause, no auto-resume or duplicate speech |
| Start 10, extend twice, cancel, wait through original deadline | Correct remaining time, no stale pause |
| End of chapter, auto-next on and off | No unexpected playback in next chapter |
| Rules from cold start and after switching tabs, then Back | Correct list, same paragraph and playback state |
| Edit a disposable rule, disable and delete, restart | Changes persist, unrelated rules intact |
| Large font, narrow phone, immersive return, dark listening | No clipped targets or fixed bright controls |
| A adds novel and progresses, B resumes, then reverse offline/reconnect | No lost progress, duplicate novel or silent rollback |

Record actual device/Android versions and Pass, Fail or Pending. Preserve user backups. If a downgrade is blocked, build a compatible forward revert from the known-good code with the same signing identity. Never instruct deletion of app data as routine rollback.

## After acceptance, take only the next slice

- C2a handles invalid regex errors, zero-match feedback, preview, disable/delete undo and safe rule ordering. ruleRegex in src/services/listen/speechRules.ts returns null on syntax error. Keep valid existing rules, avoid combining regex captures, and test import/export. C2b introduces opt-in per-novel/site scopes with existing rules remaining global. Test migration and reversible editing before promotion.
- C3 tests structural cleanup before plain text patterns. Create synthetic web/plugin/EPUB fixtures where a comment contains username, Reply and 1.5 minutes ago, two minutes ago or 3 minutes ago. Preserve dialogue such as "I saw him two minutes ago" and ambiguous standalone text. Prefer known comment nodes. With flattened text, offer preview for uncertain blocks. Skip recurring promotional lines in speech only by default. Preserve original, attribution, highlights and resume location. Compare existing extraction to Readability on the same fixtures before adding dependencies.
- Split later stages into browser input, browser player, local groups, optional Drive metadata, authorized offline chapters, optional static archives, then desktop voice matching. Follow the roadmap's acceptance criteria. No simulated user activity to evade access controls. Pause and notify on access challenges.

## Technical references

- [Android clock semantics](https://developer.android.com/reference/android/os/SystemClock)
- [Android accessible touch targets](https://developer.android.com/codelabs/starting-android-accessibility)
- [GitHub manual workflow prerequisites](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)
- [Readability extraction](https://github.com/mozilla/readability)
