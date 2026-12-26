# GridWise

GridWise is an energy app with two sides: one for households and one for grid engineering.

## Features

**Household**

- Keep an appliance inventory, with presets, photo scanning and ENERGY STAR catalog lookups.
- Track usage with timers or manual entries and see estimated energy use.
- Get savings estimates and set goals, with optional AI goal suggestions.
- Sign in to sync your profile and appliances, or continue as a guest.

**Engineering**

- Search for a city and view its mapped streets, buildings and power infrastructure in 2D.
- Add assets and connections, then run power balance, line loading and N-1 checks.
- Create scenarios such as heat waves, outages, solar growth and battery deployment.
- Save reports.

## Limitations

GridWise is a planning aid, not a utility-grade tool.

- Power flow uses a simplified, lossless DC approximation on the data you enter. See [the engineering model](docs/electrical-engineering.md).
- Paths and animations on the city map are illustrative. They are not calculated or live power flow.
- Public map data can be incomplete, and it does not show which provider serves an address.
- Energy and savings figures are estimates, not measurements.

## Tech stack

TanStack Start, React 19, TypeScript, Tailwind CSS 4, Supabase and Vitest.

## Run locally

You need Node 20.19+ or 22.12+. Bun is optional.

```sh
bun install            # or: npm install
cp .env.example .env   # then fill in the values
bun run dev            # or: npm run dev
```

Open http://localhost:8080.

## Environment variables

| Variables | Used for |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` | Accounts and appliance sync (browser) |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PROJECT_ID` | Accounts and appliance sync (server) |
| `GEMINI_API_KEY` | Appliance photo scan |
| `GEMINI_MODEL`, `GEMINI_SCAN_ATTEMPT_TIMEOUT_MS`, `GEMINI_SCAN_DEADLINE_MS` | Optional scan settings |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | AI goal suggestions |
| `CLOUDFLARE_TEXT_MODEL` | Optional model override |

City search, maps and weather need no API key. Never put private keys in `VITE_` variables.

Google sign-in uses Lovable Cloud auth, so you need your own replacement to run it outside Lovable.

## Data storage

- Signed-in users' profiles and appliances are saved to their account.
- Guest appliances, goals and engineering entries are saved in the browser.

## Checks

```sh
bun run test
bunx tsc --noEmit
bun run lint
```

## Contributing

This project is connected to [Lovable](https://lovable.dev). Do not rewrite pushed git history, and read [AGENTS.md](AGENTS.md) before changing the database or generated files.
