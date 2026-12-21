# Bustime Admin (React Web App)

Web rewrite of the private Bustime Operations owner console (`amarjeetmaan15/Admin`), built with React, Vite, TypeScript, and Tailwind CSS.

## Ported Features
- **Owner Sign-In**: Supabase Auth email/password login validating the configured owner UID, with automatic token refresh.
- **Data Sync & Local Cache**: Seeds the bundled `public/routes.json` snapshot on first load and applies paged delta sync from `bustime-data-sync` (plus full snapshot reload).
- **Routes**: Route List (R-number/text search, scroll restoration), Find Route (stop/From/To chronological search), Route Detail (passenger timeline, Correct, Copy, Return, Delete), full-page Route Editor (Add Start, inline insert, autocomplete excluding duplicates, time picker, Move Up/Down/Remove, circular route check), and Route Preview with optimistic revision publishing.
- **Bus Stops**: Bus Stop List, Detail (EN/HI/PA names, blocking-route check before delete), Add/Correction Editor (preserving blank translations), and Preview.
- **Review Center**: Shared queue across route requests, route corrections, bus operator requests, and read-only feedback with all 5 status filters, route editor prefill, and bus request editor/approval.
- **Recycle Bin**: Restore and permanently delete recycled routes, stops, and sync errors.
- **Bus Directory**: List, add, edit, hide/publish, and delete bus operators.
- **History & Errors**: Filterable audit log with cursor pagination; sync device health monitor with retry, clear, and delete controls.
- **Advertisement**: My Advertisement campaign poster upload/delete (`ads-posters` Storage) and Start.io placement configuration.
- **Analytics**: Live Supabase event metrics, activity breakdown, most viewed routes, and most searched bus stands.
- **Localization**: English, Hindi, and Punjabi language selector for primary navigation.

## Environment Variables
Copy `.env.example` to `.env` if you want to override the public Supabase client configuration:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_OWNER_UID`

Never place the Supabase service-role key in client code.

## Scripts
- `npm run dev` — Starts the Vite dev server on `0.0.0.0:3000`.
- `npm run build` — Type-checks and builds the production bundle.
- `npm run lint` — Runs `tsc --noEmit`.

## Omitted Android-Only Features
- **Check for Update (APK self-updater)**: Not applicable to web apps; updates ship on deploy.
- **Gradle / GitHub Actions APK workflow**: Removed after migration to React/Vite.
