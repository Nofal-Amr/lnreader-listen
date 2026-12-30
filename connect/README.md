# Vonkai Connect (experimental candidate 0.1)

Windows companion for Vonkai 2.1.5 (isolated test APK). No ADB, emulator, USB,
or developer options. Both devices must join the same trusted private network.
Start the PC app, choose the IPv4 interface that belongs to the phone's network,
and start pairing. Allow Windows Firewall on private networks only if prompted.
On Android use More > Vonkai Connect > Scan PC QR, or paste the pairing string.
Return to a novel, select a device TTS engine such as Google (not an online
voice), and press Play. The PC receives only synthesized novel speech. Play,
Pause, Previous and Next use the existing Android playback store. Windows
volume mixer controls the PC output separately from a game. Minimize to tray.

Encryption: per-session ephemeral TLS certificate pinned by SHA-256 in the QR
code, 256-bit random pairing secret, private IPv4 listener, single active
session, bounded frames. The pairing code is equivalent to a password; do not
share it. No account, cloud or internet required for the transport. The Google
QR scanner may need an initial Play Services download; manual paste is available.
A new PC session requires scanning again in this preview.

The phone synthesizes one utterance into a temporary WAV and advances only after
the PC acknowledges completed playback. No phone microphone or general audio
capture; no chapter text sent. Pause/seek cancels the current clip; resume may
restart the current speech segment. Disconnect pauses and does not automatically
start the speaker. Normal phone mode remains the default. Existing phone
reading progress, chapters and cloud sync are unchanged. Online Voice engine
is not supported in remote mode. No buffering ahead or word-level remote timing
yet: gap between segments, latency and device voice support need testing.

## Acceptance on the two physical phones and Windows laptop

- Install the isolated APK over the matching test channel; check normal reader
  and Google TTS, including sleep timer, in phone-only mode.
- QR pair on private Wi-Fi, try wrong/reused code, cancel safely; test paste.
- Start, pause, previous/next; compare voice/rate/pitch against local TTS.
- Verify no notification sounds or microphone audio on PC, no phone speaker
  while connected, and actual chapter progress after WAV completion.
- Lock the display, test 30 minutes, chapter advance, sleep timer and resume.
- Disconnect/reconnect Wi-Fi, PC exit, phone app exit. No phantom advance,
  local speaker surprise or stale audio.
- Play Valorant normally and inspect Task Manager for CPU/RAM; no game's
  process or input is accessed. No anti-cheat compatibility guarantee.
