# Vonkai Connect test 7: QR scanner crash fix

Test 6 diagnostic on SM-S938B Android 17 reported a main-thread NullPointerException upon tapping Scan PC QR. APK DEX analysis identifies the stack at the Google Code Scanner implementation and its initialization. Replaced it with the bundled ZXing QR reader; it requests camera permission only when scanning. Launch and linking failures are handled and manual pairing remains available. Android 6 uses manual pairing. No change to the PC connection protocol or voice code. Future APK builds upload R8 mapping separately for more precise crash diagnosis.

Acceptance: tap Scan PC QR; allow camera permission; scan QR from existing Windows 0.1; deny permission, cancel scan, and paste code; verify normal phone playback and connected playback and disconnect.
