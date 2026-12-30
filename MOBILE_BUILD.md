# Building RidePulse as a Native Android & iOS App

RidePulse is configured with **Capacitor** (`capacitor.config.ts`) and an automated **GitHub Actions** workflow (`.github/workflows/build-android-apk.yml`) so you can compile an installable Android `.apk` without installing Android Studio locally.

## Option 1: Build Android `.apk` automatically on GitHub

1. Push/sync this project to a GitHub repository.
2. *(Optional)* In your GitHub repo go to **Settings → Secrets and variables → Actions** and add a repository secret named `VITE_GOOGLE_MAPS_API_KEY` with your Google Maps API key.
3. Open the **Actions** tab on GitHub, select **Build Android APK**, and run it (it also runs automatically on every push to `main`).
4. When the build finishes, scroll to **Artifacts** and download **`RidePulse-Android-APK`** (`app-debug.apk`).
5. Transfer `app-debug.apk` to your Android phone and open it to install (allow "Install unknown apps" when prompted).

> **Note for Google Sign-In:** Add your app's domain / authorized origins in Firebase Console → Authentication → Settings if signing in from a hosted web URL or custom WebView setup. Native Google Sign-In inside standalone APKs works best with a Capacitor Google Auth plugin and your Android keystore SHA-1 registered in Firebase.

## Option 2: Build locally with Android Studio

```bash
npm install
npm run build
npx cap add android   # first time only
npx cap sync android
npx cap open android
```

In Android Studio, use **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

## Option 3: Build iOS `.ipa` on a Mac with Xcode

```bash
npm install
npm run build
npx cap add ios       # first time only (requires macOS + Xcode)
npx cap sync ios
npx cap open ios
```

Open the generated Xcode project, select your Apple Developer signing team, and run or archive it to your iPhone.
