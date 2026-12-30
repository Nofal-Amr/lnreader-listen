@echo off
setlocal
title Vonkai - Android setup
echo.
echo Vonkai uses Google's official Android SDK and a Google Play system image.
echo The image is several GB. Review and accept Google's licenses yourself.
echo.
if not exist "%VONKAI_SDKMANAGER%" (
  echo SDK Manager not found. Install Android SDK Command-line Tools in Android Studio.
  pause
  exit /b 1
)
call "%VONKAI_SDKMANAGER%" --sdk_root="%ANDROID_HOME%" --licenses
if errorlevel 1 goto fail
call "%VONKAI_SDKMANAGER%" --sdk_root="%ANDROID_HOME%" --install "platform-tools" "emulator" "system-images;android-35;google_apis_playstore;x86_64"
if errorlevel 1 goto fail
echo.
echo Creating the dedicated VonkaiDesktop virtual device. Existing devices are preserved.
echo no|call "%VONKAI_AVDMANAGER%" create avd --name VonkaiDesktop --package "system-images;android-35;google_apis_playstore;x86_64"
if errorlevel 1 goto fail
echo.
echo Android setup completed. Return to Vonkai Launcher and press Start Vonkai.
pause
exit /b 0
:fail
echo.
echo Setup did not complete. Check the message above. No existing virtual device has been deleted.
pause
exit /b 1
