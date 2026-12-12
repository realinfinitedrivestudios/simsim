# Sim Sim — Google Play & Android 16 (API 36) Compliance Checklist

- **Target & Compile SDK**: `compileSdkVersion = 36`, `targetSdkVersion = 36`, `minSdkVersion = 26` (`packaging/android/variables.gradle`).
- **Build Toolchain**: Gradle `8.14.3`, Android Gradle Plugin `8.13.0`, Java `21`.
- **16 KB Page Size Alignment**: Zero custom C++/NDK native `.so` binaries shipped (`bundledWebRuntime = false`); pure WebView + standard Capacitor 8 AndroidX artifacts.
- **Predictive Back & Hardware Back Stack**: `android:enableOnBackInvokedCallback="true"` paired with deterministic LIFO layer dismissal and double-tap root exit prompt (`src/services/nativeBridge.ts`).
- **Edge-to-Edge & Display Cutouts**: `overlaysWebView: true`, `android:windowLayoutInDisplayCutoutMode="shortEdges"`, and CSS `env(safe-area-inset-*)` tokens.
- **Scoped Storage Safety**: All file writes strictly validated via `sanitizeScopedPath()` against `DATA` (`music_vault`) and `CACHE` (PDF/PNG/ZIP shares) with broad external storage permissions explicitly removed (`tools:node="remove"`).
- **Opt-In Notifications Only**: `POST_NOTIFICATIONS` requested strictly on explicit user toggle (`notificationsEnabled = false` default, zero cold-boot nagging).
- **Data Safety & Privacy**: 100% offline-first with IndexedDB (`Dexie`). Optional `$0` Firebase Spark Cloud Sync uses Email/Password REST only (`VITE_FIREBASE_API_KEY` + `VITE_FIREBASE_PROJECT_ID`), collects zero analytics/telemetry/ads, and strips binary asset buffers (< 950 KB JSON).
- **Monetization & Play Billing (`9.1.0` Ready)**: `PLAY_BILLING_ENABLED = false` ($0.00 full game). Future optional cosmetic SKUs remain gated behind `formatTransparentStoreOffer()` and EU 7 Principles (`src/services/playBillingHook.ts`).
