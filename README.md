# Private Bustime Admin App (Native Android)

This repository contains the 100% **Native Android** owner app (Kotlin + Android SDK + Room + Coroutines) for managing Bustime routes, bus stops, review queues, bus directory listings, advertisements, sync health, recycle bin, history, and analytics.

**No React, TypeScript, Vite, HTML, CSS, JavaScript, or WebView is used.**

## Owner-controlled identity
- App display name: `Admin`
- Android application ID/package: `com.admin` (configurable via `APP_APPLICATION_ID`)
- Keep this repository private. Never publish the APK to Google Play.

## Architecture & Files
- `app/src/main/java/privateadmin/internal/Config.kt` — Supabase public client config and owner UID.
- `app/src/main/java/privateadmin/internal/LocalStore.kt` — Room database (`places`, `routes`, `sync_meta`).
- `app/src/main/java/privateadmin/internal/SnapshotSeeder.kt` — First-install seed from `app/src/main/assets/routes.json`.
- `app/src/main/java/privateadmin/internal/SupabaseApi.kt` — Auth sign-in/refresh, `mdm-publish`, `mdm-history`, `bustime-data-sync`, `ad_settings`, `ads-posters` Storage, `bus_operators`, and `analytics_events`.
- `app/src/main/java/privateadmin/internal/SyncEngine.kt` — Paged delta sync with cursor validation.
- `app/src/main/java/privateadmin/internal/UiText.kt` — English, Hindi, and Punjabi string helper.
- `app/src/main/java/privateadmin/internal/AdminUi.kt` — Redesigned native Android design system (palette, `RippleDrawable` buttons, cards, segmented tabs, tabular numerals, and `Canvas`-drawn vector icons).
- `app/src/main/java/privateadmin/internal/MainActivity.kt` — All native Android screens (Sign In, Operations Home, Route List, Correction Route, Find Route, Route Detail, Route Editor & Preview, Bus Stop List/Detail/Editor/Preview, Review Center, Recycle Bin, Bus Directory, History, Errors, Advertisement, Analytics, and APK Updater).
- `app/src/main/res/` — App icon vector (`admin_logo.xml`), `strings.xml`, `styles.xml`, and `file_paths.xml`.

## Build APK via GitHub Actions
Push to `main`/`master` or run **Actions → Build Admin APK → Run workflow**.
- Builds `:app:assembleDebug` using JDK 17, Android SDK 35, AGP 8.7.3, Kotlin 2.0.21, and Gradle 8.9.
- Signs with `ownerKey` if secrets `TESTING_KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and `KEY_PASSWORD` are configured.
- Uploads `Private-Admin-APK` (7-day retention) and creates a tagged GitHub Release (`build-<run_number>`) compatible with the in-app **Check for Update** feature.

See [configuration checklist](docs/CONFIGURATION.md) for owner setup steps.
