VONKAI REMOTE PLAYER 0.1 — Windows 11 x64 preview
================================================
This is a companion to the original Android Vonkai Novel Reader 2.1.5 / Test 5.
No Android emulator. No novel library duplicated on Windows. No game overlay,
input hooks, anti-cheat bypass, or automatic interaction with a game.
The phone does all reading and TTS, including the Google voice already selected.

First use (USB recommended):
1. Extract the ENTIRE ZIP. Run Vonkai-Remote.exe (unsigned preview).
2. On your own Android 11+ phone enable Developer options and USB debugging.
   Connect a data-capable USB cable and approve only your own PC's prompt.
3. Open Vonkai, start a chapter using Google TTS. In the Windows app select
   the phone, click Connect audio; if necessary click Link controls.
4. Windows should play the phone's audio. Use Previous/Play/Pause/Next or the
   right-click system tray menu. Lock the phone screen after confirming audio.
   Previous/Next use Vonkai's existing configured rewind/forward unit.
5. Minimize or close to tray. Right-click the tray icon > Exit to stop sharing.
   Disconnect leaves phone playback state unchanged; pause it before disconnect
   if you do not want the phone speaker to resume.

Wi-Fi: Android Developer options > Wireless debugging > Pair device with
pairing code. Use Wi-Fi setup in Vonkai Remote and enter the pairing address,
code, and DIFFERENT normal connection address from the phone screen. Only pair
on your trusted private network. Turn wireless debugging off when finished.
USB is more predictable; no legacy unauthenticated ADB TCP mode is used.

Compatibility: scrcpy forwards all device audio, not just Vonkai. Notification
sounds and other media may also be forwarded. The phone may pause when the
audio route changes, so start playback again if needed. Control links only to
a uniquely listed LNReaderTTS session belonging to a known Vonkai package.
Some OEM Android builds may not support the session monitor; audio sharing
can still work, while controls will remain unavailable. Controls do not
send keys to games or other desktop apps. Existing Drive sync is unchanged.
Android 11 requires an unlocked screen when starting capture. Exact behavior
with screen locked, gaming audio mixing, RAM usage, and Google TTS playback
must be tested on your own phone and laptop.

Bundle contains the official scrcpy Windows release, including its licenses
and ADB, downloaded and checksum verified at build time. No extra SDK,
emulator, Electron, or .NET 8 download; Windows 11 provides .NET Framework.
