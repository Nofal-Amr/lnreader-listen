Vonkai Android Launcher 0.2.0 — Windows 11 x64
=================================================

This is a launcher for the actual Android Vonkai Test 5 APK. It is not the earlier
desktop reader. The APK is bundled and checked against its original SHA-256.
The Google Play Android image is downloaded from Google's SDK manager. No Google
proprietary software is redistributed in this package.

FIRST TIME (once)
1. Extract ALL files into one folder. Run Vonkai-Launcher.exe. This is an
   unsigned preview; Windows may warn. Confirm the source and checksum.
2. Install Android Studio from https://developer.android.com/studio if not
   installed. Complete its first-run SDK setup. Android Studio > SDK Manager >
   SDK Tools > Android SDK Command-line Tools (latest) > Apply.
3. Windows Features: enable Windows Hypervisor Platform if the launcher reports
   missing acceleration. Reboot. AMD SVM/virtualization must be enabled.
4. In the launcher choose the Android SDK location if needed, click Set up Android,
   read/accept Google's SDK licenses in the console and wait for downloads.
   Google Play x86_64 Android 35 image is several GB. Allow enough disk space.
5. Click Start Vonkai. The launcher boots its own persistent AVD, installs the
   verified Android APK once, then opens it. Complete Android first-run prompts.
   Default emulator RAM is 2048 MB. Close heavy programs if free RAM is low;
   3072 MB can be selected if the app is sluggish and enough memory is free.
6. Inside the emulator open Google Play, install/update Speech Recognition and
   Synthesis from Google if needed, then click Google voice settings on launcher.
   Set Google as the preferred engine, English (US), install the voice and select
   the same voice in Vonkai TTS settings. Exact voice inventory needs testing.
7. Use existing Vonkai Google Drive sync as on Android if account sign-in
   succeeds. Sign in yourself. Sync is the existing Test 5 implementation.
   No laptop credentials are stored by the launcher. Device acceptance pending.

DAILY
Open launcher > Start Vonkai. The device stays persistent. Stop emulator closes
only the dedicated AVD. Repair/update APK reinstalls the bundled build preserving
data; if Android rejects the signing identity, stop and inspect rather than
uninstalling. Launcher never touches a physical phone or another AVD.

Limitations: requires official Android SDK + supported hardware virtualization.
Not a tiny TTS-only binary; the actual Android OS runs. No automatic installation
of Google voices, no guarantee of matching US 1/5 without listening tests.
Windows runtime packaging and launcher routing self-test are automated; actual
AVD startup, TTS playback, Google OAuth and multi-device sync need device testing.
