# GridWise

**Households cut their power bills. Planners see how their city's grid might hold up.**

GridWise connects two views of the same problem: the electricity you use at home, and the network that has to deliver it.

[Watch the demo](https://www.youtube.com/watch?v=Mx-znC5N5pc)

## What you can do

### At home

- **Build an appliance inventory** from presets, or photograph an appliance label and review what the AI reads. Readable model numbers are matched against ENERGY STAR catalogs.
- **Track usage** with timers or manual entries.
- **Find savings** with estimated kWh and dollar impact, then turn them into goals.

### On the grid

- **Explore a real city** in a 2D map of streets, buildings and publicly mapped power infrastructure.
- **Model a network** by adding generation, solar, batteries, loads and lines.
- **Stress it** with heat waves, outages, EV growth, solar growth and battery deployment.
- **Find weak points** with power balance, line loading and N-1 (single failure) checks.

## How it works

**The math is deterministic. AI handles reading and wording.**

| Task | Approach |
| --- | --- |
| Savings estimates | Calculated from your appliance data and electricity rate |
| Goal suggestions | Gemma 4 on Cloudflare Workers AI chooses and phrases a goal. The server attaches its own savings figures and checks the text for unsupported claims |
| Label scanning | Google Gemini extracts printed values into a fixed schema, and you confirm them |
| Grid analysis | A local, lossless DC power-flow solver with battery state-of-charge tracking. No AI involved |

The solver is tested against hand-worked reference cases. See the [engineering model](docs/electrical-engineering.md) and [solver validation](docs/dc-solver-validation.md).

## What it is not

GridWise is a planning aid, not a utility-grade tool.

- Power flow ignores voltage, reactive power and losses.
- Paths and animations on the city map are illustrative, not live or calculated flow.
- Public map data can be incomplete and does not show who serves an address.
- Energy and savings figures are estimates, not meter readings.

## Built with

TypeScript, React 19, TanStack Start, Tailwind CSS 4, Supabase and Vitest. City data comes from OpenStreetMap and Open-Meteo.

The project started on [Lovable](https://lovable.dev), and ChatGPT, Gemini and Claude were used during development.

## Run it locally

Requires Node 20.19+ or 22.12+.

```sh
npm install
cp .env.example .env
npm run dev          # http://localhost:8080
npm test
```

City search, maps and weather need no API key. Fill in `.env` for the other features:

| Feature | Variables |
| --- | --- |
| Accounts and sync | `SUPABASE_*` and `VITE_SUPABASE_*` |
| Label scanning | `GEMINI_API_KEY` |
| Goal suggestions | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` |

<<<<<<< HEAD
Google sign-in relies on Lovable Cloud auth, so it needs a replacement outside Lovable.
=======
City search, maps and weather need no API key. Never put private keys in `VITE_` variables.

## Data storage

- Signed-in users' profiles and appliances are saved to their account.
- Guest appliances, goals and engineering entries are saved in the browser.

## Checks

```sh
bun run test
bunx tsc --noEmit
bun run lint
```
>>>>>>> 03ac1bc979b1bc832942525e6451a994c725a063
