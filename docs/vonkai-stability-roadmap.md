# Vonkai: stability-first release roadmap

Status: proposed; no feature implementation in this document commit.
Baseline: upstream v2.1.5 integration + foreground library sync and Continue Reading cache, commit 049b42c9bc30c816593c7069e55f4a6c8e5d8e12.
Successful Android build: https://github.com/Nofal-Amr/lnreader-listen/actions/runs/51914456196
Test APK archive: https://github.com/Nofal-Amr/lnreader-listen/actions/runs/51914456196/artifacts/17899838641 (expires 2027-01-09).
The build is a candidate, not a production-ready release. Physical-device acceptance is pending.

## Principles
One milestone, branch, independently reviewable PR, changelog, and signed test APK per iteration. Do not merge or promote a candidate until CI, migration, and physical-device acceptance pass. Keep current production installed separately from test package; export a backup before updating. Store a previous known-good artifact and schema/version information; rollback must not destructively downgrade data. Fix regressions before starting a new milestone. Freeze upstream base during feature iterations; review upstream patches separately. Use feature flags when risk warrants it. Proposed labels below are milestone names, not created release tags. No hard delivery dates until scope and tests are known.

## Current code review
- src/services/listen/speechRules.ts: literal/regex, whole word, case, enable and onPage flags exist. ruleRegex catches invalid syntax and returns null; the editor should surface errors. Relative-time variants can be represented in a single pattern, but matching unbounded text is unsafe for narrative accuracy. Rules currently have no source/site/novel scope. Combining regex rules may change capture group numbering and order-sensitive replacements; preserve semantics or refuse unsafe combinations.
- src/screens/reader/components/ReaderBottomSheet/SpeechRulesSection.tsx: editing, delete, import/export, combine, search are present, but no match preview/diagnostics apparent in reviewed editor. Defaults include rules applying to visible text; do not silently change existing behavior or remove attribution.
- src/services/listen/textPipeline.ts and cleaner/detector.ts: existing pipeline and heuristic detector should be tested and evolved, not replaced wholesale.
- src/services/browser/browserStore.ts: current local tabs, bookmarks and bounded history; group/novel persistence and Drive browser sync are new work.
- src/services/browser/extractWebPage.ts and webListenQueue.ts: existing extraction and next-chapter queue are the starting points. Challenge detection already exists; retain fail-closed behavior.

## Release order and gates

### A — Baseline acceptance (2.1.5 test-3)
Manual test both OLED phones: install/launch, update test app safely, import/export backup; library add/delete, chapter progress, offline local resume and sync on both devices, airplane mode/reconnect, conflicting changes, account logout/login, reopen while playing. Verify existing normal reader/browser, screen-off Bluetooth playback, no duplicate speech, timer, chapter advance, WebView taps, keyboard, full-screen return. Record device, Android version, steps, expected vs actual; capture logs without novel contents/credentials. Keep last known-good build. Gate: no crash, library loss, progress reset or duplicate playback; fix test blockers before B.

### B — Reader/player UX (candidate 1)
Scope: sleep timer and menu/navigation only. One player panel on reader; timer immediately reachable with 5/10/15/30 min, custom, end-of-chapter, +5/+10 and visible remaining time/cancel. Confirm expiry through pause exactly once and correct remaining state only where supported (screen off/background, app recreation; distinguish force-stop). Quick Clean/Rules entry in same panel and selection/context action where practical; preserve existing rules. Avoid accidental chapter changes on opening, no setting screen hidden while editing. OLED: black listening mode, controls auto-hide after idle, no permanent high-contrast overlay, no screen kept on unnecessarily. User-configurable gesture/timeout and accessible alternative. Gate: two taps or fewer from player to timer or rules; playback position stays same; background timer tests; OLED physical checks. Do not add permanent shortcuts on the visible reading surface.

### C1 — Reliable Rules editor (candidate 2)
Single rule detail with label, literal/advanced regex, skip/replace, case/whole-word, enabled, speech-only vs page, and proposed global/source/site/novel scope. Live preview original vs spoken text, match count, invalid syntax/zero matches warning (zero matches is not a failure), explain transformation and rule ordering. Add text selection shortcut, edit/disable/delete with undo, search, import/export compatibility. No silent regex failure; prevent regex combinations that alter captures/order. Use bounded/safe regex execution (reject risky structures, cap inputs, consider restricted engine or runtime isolation; no claim that length limits alone prevent ReDoS). Rule changes regenerate from unchanged source/cache, not destructive transformations. Gate old rule migration, duplicate/capture/group tests, overlapping matches, disabled rules, multilingual Unicode, matching across paragraphs, no crash on malformed or expensive expressions, speech and page parity where selected.

### C2 — Context-aware text cleanup (candidate 3)
Three tiers:
1. Prefer known source adapters/DOM selectors to distinguish chapter body, comments, navigation/ads. Plugin, EPUB HTML and browser feeds retain source structure where available. Evaluate Firefox Readability as fallback against existing Cheerio extractor with a representative corpus; no new dependency until measured.
2. Conservative automatic detection for comments/replies, relative timestamps, decorative lines and repeated site boilerplate. A single pattern/preset covers digits, decimals, spelled-out numbers, singular/plural units, relative timestamps; apply only within structurally detected comments or high-confidence metadata blocks, never globally to prose. For plain text without reliable boundaries, preview suggestions and require confirmation. Keep narrator lines such as "I saw him two minutes ago" and dialogue unchanged. Presets opt-in per source; non-destructive listening-only skip by default for promotional filler. Preserve credits, author/source/license and rights metadata in retained content; no watermark/DRM stripping.
3. User-defined overrides and per-source profiles. AI classifier only a later optional experiment, local or explicit opt-in; no upload of novel text by default. Avoid rewriting story.
Gate fixture matrix: website/plugin/EPUB; comments with 2, 3, 1.5 minutes ago, "two minutes ago", usernames and nested replies; same phrases inside story; intentional section breaks; title/credits preservation; page vs speech; no text loss; seek/resume/highlights consistent with cleaned paragraphs. Report false positives/negatives separately. Use only permitted test fixtures, preferably synthetic.

### D — Browser input and in-place player (candidate 4)
Single finger belongs to website, including links and top area; two-finger deliberate swipe down reveals browser controls, up reveals player, horizontal switches tabs (prototype). Disambiguate pinch/zoom and text selection; ignore incidental touches; preserve system back/swipe/accessibility. Alternatives evaluated: dedicated edge handle (may collide with system), three-finger gestures (poor discoverability and accessibility), explicit transient menu (reliable fallback). No gesture-only features. In-place speed/pitch/voice, sleep, prev/next, auto-next, Clean/Rules, black listening mode; no auto-hide while editing. Gate: normal page interactions unchanged; no phantom gestures with pinch, scroll, keyboard, text select, site menus, nested scroll, system navigation; TTS continues when switching panels/tabs as intended. Real device testing required.

### E — Web Novels, groups and sync (candidate 5)
Group by user-defined novel; optional shortcut from library; persistent URLs/titles, active tab and chapter progress, history sync opt-in with delete history. Share bookmarks/group metadata and progress through existing Drive sync, after two-device baseline passes. Stable IDs, versioned schema, tombstones, conflict resolution using revision plus explicit choice when ambiguous; do not select furthest chapter automatically if user intentionally went backwards. Sync metadata first, content later only if opted in and permitted. Do not sync cookies, tokens, passwords, private browsing or full history by default. Compare current Drive design to appDataFolder with correct OAuth scope; no backend migration without a separate decision. Gate: create/rename/reorder/delete offline on A/B; reconnect; conflict and deletion tests; Drive auth errors and no duplication; resume at correct chapter/paragraph. Keep existing library sync stable.

### F — Offline chapter downloads (candidate 6)
Prefer structured chapter content via authorized plugin/API/EPUB or saved page extraction; readable offline with TTS, next/previous, progress, images where permitted. Download selected chapters/queue (10/50/all when permitted), progress, pause/cancel/resume, restart checkpoints, storage estimate, Wi-Fi option, chapter errors and retry with bounded backoff. Honor site policies/rate limits; no synthetic gestures or impersonation to circumvent bot controls. Access challenge/403/429 stops/pause and notifies user; no automatic challenge bypass. Continue only when access is permitted. Evaluate Android WorkManager (deferrable), user-initiated transfer jobs on Android 14+ (long visible transfers), current React Native/native queue compatibility first. Do not keep OLED screen awake. Gate: airplane mode after download, interruption/restart, storage full, duplicate chapter, changed next URL, site errors, challenge stops, cache invalidation, no data loss.

### G — Optional offline page archives (candidate 7; independent)
Compare Android WebView.saveWebArchive (MHTML/current view), bundled local HTML/assets with WebViewAssetLoader, and structured chapters. Archived static view cannot guarantee live website interactions, comments, authentication or remote JS while offline. Never store credentials or bypass access limitations; isolate local content and disable unsafe script/remote loading as feasible. Keep local archive separate from cleaned reader text. Gate: permitted sample pages with media, links, offline navigation, integrity, storage usage; clearly show unavailable online-only features. May be deferred if text lane meets actual needs.

### H — Stable Android release
All accepted milestone PRs integrated into release branch, regression suite green, manual device matrix pass, backups/restoration verified, changelog and signed release/APK retained. No critical/open known data-loss issues; document remaining limitations. Tag only after acceptance, promote gradually, keep rollback binary and support data export. Next upstream baseline upgrade treated as separate PR.

### I — Desktop discovery (separate lane, not an Android release blocker)
Evaluate Android emulator/Android runtime (potential same Google TTS engine and US voice if supported), native desktop client with shared progress and schema, and Google Cloud TTS (different voice catalog, possible cost, network and privacy implications). Identify actual Android TTS engine package and selected voice name through getVoices/getVoice, plus speed/pitch; user recalls US 1 or US 5, exact ID not confirmed. No claim of exact voice match on Windows until sample tests. Compare a short synthetic passage on devices. Desktop offline cache and Drive metadata compatibility after stable Android protocol.

## Release evidence template
- Milestone, branch, base SHA, feature SHA, APK artifact and checksum.
- Scope / explicitly excluded changes.
- Unit/integration/CI results with test count and limitations.
- Physical-device checklist, screenshots only if needed and sanitized; status Pass/Fail/Not tested.
- Migrations, backup/restore, rollback steps, known issues.
- User sign-off, then next milestone.

## Research references
- Android multi-touch: https://developer.android.com/develop/ui/views/touch-and-input/gestures/multi
- Firefox Reader View extraction: https://github.com/mozilla/readability
- OWASP ReDoS: https://owasp.org/www-community/attacks/Regular_expression_Denial_of_Service_-_ReDoS
- Android WebView archives: https://developer.android.com/reference/android/webkit/WebView#saveWebArchive(java.lang.String)
- Android background data transfer: https://developer.android.com/develop/background-work/background-tasks/data-transfer-options
- Android user-initiated transfer: https://developer.android.com/develop/background-work/background-tasks/uidt
- Google Drive app data: https://developers.google.com/workspace/drive/api/guides/appdata
- Android TTS voice APIs: https://developer.android.com/reference/android/speech/tts/TextToSpeech
