# GridWise

Energy app with a household side and a grid-engineering side (TanStack Start, React 19, Supabase).

## Run locally

1. Install Node 20.19+ or 22.12+ (Bun is optional).
2. `bun install` (or `npm install`).
3. Copy `.env.example` to `.env` and fill in the Supabase values.
4. `bun run dev` (or `npm run dev`), then open http://localhost:8080.

## Checks

`bun run test`, `bunx tsc --noEmit`, `bun run lint`.

## Notes

- Engineering entries (assets, connections, scenarios, reports) are saved in the browser's localStorage.
- Sign-in and the appliance photo scan currently use Lovable Cloud services and need your own replacements outside Lovable.
