# apk/

This directory is the release-artifact destination for Expo/EAS Android builds.

No APK or AAB is currently present. The production export completed, but native
Android APK/AAB builds could not be executed in this environment because it has
no Java runtime, Android SDK/ADB, EAS project credentials, or authenticated Expo
account.

To generate artifacts with EAS:

```powershell
cd ..\Source-Code
npx eas-cli@latest login
npx eas-cli@latest build:configure --platform android
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform android --profile production
```

Download the completed `APK` and `AAB` files from the EAS build page and copy
them here. Verify each artifact before distribution:

```powershell
Get-Item .\*.apk, .\*.aab
Get-FileHash .\*.apk, .\*.aab -Algorithm SHA256
```

The EAS `preview` profile generates an APK; the `production` profile generates
an Android App Bundle. Keep signing keys and credentials outside source control.
