# Vonkai Desktop 0.1.0 — preview

Separate Windows x64 desktop companion for Vonkai. Electron, local chapter library, Windows System.Speech / SAPI, one native speech request per paragraph. No account or network access is required for locally imported books. Portable unsigned preview EXE via the dedicated Windows Actions workflow.

## Included
- Read DRM-free EPUB (spine order, extracted text), TXT, local HTML, or pasted chapter text.
- Persistent library, selected chapter and paragraph, local text, playback preferences and literal speech-only rules.
- Play/pause (pause restarts the current paragraph), paragraph and chapter navigation, automatic next chapter, Windows-installed voice selection, rate/volume and optional pitch.
- 5/10/15/30/45/60/90-minute timer, custom timer, +5/+10 and chapter end; dark/true-black reading backgrounds.
- Manual import of existing Android Vonkai `Vonkai-sync-v1-*.json` metadata downloaded from Drive. The snapshot contains no chapter body. Select the matching chapter and attach its text. Exports the same version-1 snapshot structure to `Vonkai-sync-v1-desktop.json` with Android's additive progress merge behavior. Upload manually to your existing sync folder if desired. Keep a backup. No novel text or credentials are uploaded by the desktop client.
- Open an HTTP(S) source link in the user's default browser when the synced chapter contains an absolute URL.

## Limitations
Exact Google Android US 1/US 5 voices are not bundled, and Windows SAPI's voice inventory differs. Automatic Drive OAuth, background phone-to-PC sync, source plugin runtime, embedded web browser, bulk downloads, image-rich EPUB layout, DRM and advanced Android regex rules are not in this release. Manual snapshot only syncs metadata for Android-associated chapters, not local EPUB/TXT novel data. Text attachment is explicit; no guessed mapping from local EPUB to a remote chapter. Progress is approximate because Android and PC paragraph splitting may differ. Windows system speech and pitch require physical verification; playback may have gaps between paragraphs. Closing the app stops playback. Preview is unsigned, so Windows may warn. Only download from the verified repository artifact; no production Android changes.

## Development
In this directory: npm install, npm test, npm start. Build Windows x64 with npm run build:win. The dedicated Windows workflow runs tests, enumerates available Windows voices and packages the portable EXE; it does not exercise audible playback on a physical PC.

## Acceptance tests
1. Launch on Windows 10/11 x64 and check the app opens without administrator access.
2. Import a permitted EPUB and a TXT file; navigate chapters; restart and verify resume.
3. Choose a Windows voice; check playback, rate, pitch, volume, pause/resume and next paragraph. Try minimizing and restoring the window.
4. Set a 5-minute timer, extend it, cancel it, test chapter-end and auto-next.
5. Add a literal speech rule, confirm the original on-screen text is unchanged and the rule persists after restart.
6. Import a copied Android Drive snapshot; attach chapter text; compare resume, export a test snapshot and verify against a backed-up phone library. Do not replace the phone's existing device-owned snapshot.
7. Report Windows version, selected engine voice and failures. Desktop preview does not unblock or merge Android Candidate 1.
