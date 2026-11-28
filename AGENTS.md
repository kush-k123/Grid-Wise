<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Frontend architecture

- Active workspace routes use `consumer-workspace.tsx` and `grid-workspace.tsx`, with empty records and field definitions in `src/data/workspace.ts`; do not reattach the legacy mock-data views.
- Keep consumer and engineering views in distinct themed shells, with semantic OKLCH tokens in `src/styles.css`; this keeps the two experiences consistent without mixing theme values.
- Load the Three.js city scene lazily behind ClientOnly; browser-dependent graphics must not enter server rendering.
- Store non-account workspace records in a root-mounted React context and retain edits during navigation. Appliances and display names use authenticated, owner-only Cloud records so they persist across sessions and devices; timers and other entries remain session-only.
- Scenario entries are user-authored configurations only; public weather may supply location context, but never create invented simulation results or run electrical engines.
- City selection lives in root-mounted CityProvider; live public geocoding, OpenStreetMap geometry and Open-Meteo weather run through validated read-only `city.functions.ts` requests, with no utility-data completeness claims.
- Both city diagrams use `projectPoint` and clipped OSM footprints; heights and roofs missing from public mapping remain explicitly estimated, and licensed house models represent manually created residential assets only.
- City mapping must not replace manual network editing: keep mapped electricity and city-scoped user network views accessible together; mapped operator tags are infrastructure provenance, never proof of a retail supplier or live power flow.
- Provider-to-home paths are explicitly illustrative, with selectable mapped source or conceptual connection; plain `power-network.ts` derives display geometry and instanced licensed house models keep the 3D draw count bounded. Animation conveys direction only and must support pause and reduced motion.
- Populate the city provider picker from sourced city-level utility entries plus active mapped electrical operator/owner tags; service territory remains address-dependent, never infer an address's supplier, and reset choices on city changes.
- Keep researched utilities in browser-safe `city-providers.ts` with source links and geographic matching; pair selections with mapped sources only when tagged, otherwise show a conceptual entry point.
- When residential tags are absent, illustrative paths may target unknown-use mapped building footprints without classifying them as homes or replacing them with residential models.
- Provider choices vary conceptual entry points and bends when exact utility geometry is unavailable; mapped origins remain at their mapped coordinates, never portray display variation as service territory.
- Grid selection statistics and checks use pure `grid-checks.ts` geometry/data validation, not electrical simulation; invalidate displayed checks whenever their settings change.
- Grid maps use Setup, Checks and Map data tabs with scoped `grid-theme` portal surfaces; default to 2D except the city view so controls remain readable and the map stays immediately available.
- Map inspection supports footprint clicks and licensed house instance IDs, with projection-correct 2D dragging and aspect-aware 3D framing; this preserves selection and visibility across viewport sizes.
- Active saved city scenarios live in workspace context; clicking a scenario in map controls or saved entries immediately selects it, and `scenario-display.ts` resolves city-scoped selections and transforms shared baseline flow for both diagrams without accumulating effects; edits update immediately, deleted/other-city scenarios fall back to baseline, never report electrical predictions.

- Appliance photo identification lives in the shared `appliance-photo-scan.tsx` component and is opened from the appliance add/edit popup, not from a standalone page or page-header button; the consumer module re-exports it so the other consumer views stay in the empty workspace module and no mock dashboards return.
- Appliance photo checks and result schemas live in a pure validation module, and AI identification uses the Gateway SDK inside a server function; every extracted value stays an editable suggestion with its evidence, never a verified measurement.
- Catalog ratings come from category-scoped ENERGY STAR lookups in `energystar-catalog.ts`, exact model number first and wildcard model family second, with the source link shown to the user; an unmatched or unavailable record leaves the value blank instead of inventing one.
- Appliance timers and duration history use a pure reducer in the root workspace context; timestamp-based elapsed time survives navigation and estimates kWh from a captured wattage, never claiming measured consumption or persistence.
