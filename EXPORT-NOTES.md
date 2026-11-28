# GridWise source export

## Run locally

Use Bun (recommended) or a current Node.js runtime. Install dependencies with `bun install`, then run `bun run dev`. The default configuration uses Lovable's TanStack Start/Vite package and its Cloudflare-compatible deployment target.

Run tests with `bun run test`.

## Included

All application source, page routes, design-system components, tests, public files, asset pointers, package manifests, lockfile, configuration, and license credits. Legacy prototype views are included for source completeness but are not attached to the active workspace routes.

`src/routeTree.gen.ts` is intentionally excluded: TanStack generates it from the route source files when development starts. Repository metadata, installed dependencies, build output, caches and secret-bearing environment files are excluded.

## Assets

`src/assets` contains Lovable asset pointer JSON files. The exported folder also includes local copies under `public/exported-assets`. In the export only, the pointer URLs are changed to these local files so the homepage artwork and residential house model do not depend on the preview asset proxy.

## Cloud environment

City search and public map/weather requests do not need API keys. Generated Lovable Cloud auth middleware is included because it is part of the project. To run its optional Cloud integration outside Lovable, provide your own Cloud publishable configuration through environment variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_SUPABASE_PROJECT_ID`. Do not put private keys in frontend variables. No private keys or environment files are included in this export.

## Current behavior and limitations

- Consumer records and manually authored engineering records are session-only; refreshing clears them.
- City search uses GeoNames through Open-Meteo geocoding.
- Map views use OpenStreetMap's public map API, bounded neighborhood requests, real building footprints, streets and publicly mapped power infrastructure. They are not a complete utility grid or a whole-city utility model.
- Both 2D and 3D share the same projected geographic geometry. Unmapped heights and pitched roofs are estimates, not exact architectural reconstructions.
- Forecast context comes from Open-Meteo; it is not a utility load measurement, outage prediction, flood assessment, or simulation result.
- Public APIs can rate-limit requests or omit data. API source status is shown in the app.
- The house model for manually entered residential assets is Kenney CC0; license credit is in `src/assets/models/CREDITS.md`.

## Checks

Live Austin search, public mapping and weather requests, desktop/mobile city rendering, location-linked scenario creation, geographic projection and clipping, and empty-workspace record operations were verified. Rendering checks use software WebGL; real-device frame rate has not been measured.
