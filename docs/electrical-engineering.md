# Electrical simulation and accounting model

Grid-Wise uses an intentionally small, deterministic **lossless simplified DC power-flow
approximation** for its engineering panels. It is a planning aid for checking power balance,
storage limits, line loading and single-outage (N-1) exposure. It is **not** an AC utility
power-flow study and must not be presented as measured or guaranteed electrical results.

All calculations are local, read-only functions over saved workspace entries:

- `src/data/grid-validation.ts` — shared parsing, validation, asset classification, assumptions.
- `src/data/grid-balance.ts` — aggregate generation, demand breakdown, balance and checks.
- `src/data/grid-flow.ts` — DC flow, storage dispatch, scenarios, time stepping and N-1.

Workspace records store fields as strings, including legacy saved records. Numeric helpers parse
finite values and reject or warn about invalid input rather than producing `NaN`/infinite flows.

## Units and provenance

| Quantity                                             | Unit  |
| ---------------------------------------------------- | ----- |
| Active power, demand, flow, losses                   | MW    |
| Energy, storage capacity                             | MWh   |
| Duration, time step                                  | hours |
| Length                                               | km    |
| Voltage                                              | kV    |
| State of charge, availability, efficiency, intensity | %     |

`ValueProvenance` distinguishes user-provided values, assumed defaults, calculated values and
measured data. Grid-Wise has no metered telemetry, so these panels never label an estimate as
measured. `modelAssumptions()` reports every default used by the current grid, and solver results
carry a generated `assumptions` list.

## Generation, solar and demand

For each generation or solar asset:

```text
P_installed = capacityMw
availability = availabilityPct / 100   (default 100%)
P_available  = P_installed * availability
```

- `Generation` assets are conventional dispatchable sources.
- `Solar` assets are renewable sources with the same availability factor.
- `capacityMw = 0` or missing means no available output.
- Invalid availability (non-numeric, negative or above 100%) contributes zero and is flagged.

Demand is the sum of `loadMw` on load assets (`Residential`, `Commercial`, `Industrial`, plus
`Other` assets that explicitly carry `loadMw`). Demand is broken down by category and unserved
demand is tracked at the same level.

Within each connected network island, dispatch follows this merit order:

1. Solar up to available output and current demand.
2. Conventional generation up to available output for remaining demand.
3. Battery discharge up to remaining demand.
4. Any shortfall becomes unserved demand (proportional load shedding).

When available solar exceeds island demand, surplus solar charges batteries up to their
charge-power and energy-headroom limits. Any remaining surplus is curtailed
(`renewableCurtailmentMw`). Conventional generation is not dispatched when solar alone covers
the load; surplus conventional availability is not called curtailment.

Demand accounting identity, with modeled lossless flows:

```text
dispatchedGenerationMw + batteryDischargeMw
  = servedLoadMw + batteryChargeMw - lossesMw
```

`lossesMw` is always `0` in this model, so the checked conservation residual is:

```text
residual = dispatchedGenerationMw + batteryDischargeMw
           - (servedLoadMw + batteryChargeMw)
```

A residual above `NUMERICAL_TOLERANCE_MW = 1e-6 MW` marks `converged = false` and adds a
numerical issue.

## Battery model

Each `Battery` asset has:

- `capacityMw` — power rating (also the default charge/discharge limit).
- `energyCapacityMwh` — usable nameplate energy over its full SOC range.
- `socPct` — initial state of charge; defaults to 100% when omitted.
- `minSocPct` — lower SOC limit; defaults to 0% when omitted.
- `chargeEfficiencyPct`, `dischargeEfficiencyPct` — one-way efficiencies; each defaults to 95%.
- If both one-way efficiencies are absent and `roundTripEfficiencyPct` is present, each one-way
  value is `sqrt(roundTripEfficiencyPct / 100)`.
- `maxChargeMw`, `maxDischargeMw` — optional limits, capped at `capacityMw`.

Energy limits for a solve over `durationHours = dt`:

```text
E_min     = energyCapacityMwh * minSocPct / 100
E_now     = energyCapacityMwh * socPct / 100
E_usable  = max(0, E_now - E_min)
E_headroom = max(0, energyCapacityMwh - E_now)

P_discharge_limit = min(maxDischargeMw, E_usable * dischargeEfficiency / dt)
P_charge_limit    = min(maxChargeMw, E_headroom / (chargeEfficiency * dt))
```

Per-step state transitions:

```text
Discharging: E_next = max(E_min, E_now - P_discharge * dt / dischargeEfficiency)
Charging:    E_next = min(E_cap, E_now + P_charge * chargeEfficiency * dt)
Idle:        E_next = E_now
```

A battery cannot charge and discharge simultaneously in one solve. Dispatch allocation is
proportional across available limits. `batteryPowerMw` reports summed rated power, while
`batteryEnergyCapacityMwh` reports summed nameplate MWh, making the MW-versus-MWh distinction
explicit.

Defaults for omitted or legacy fields:

| Missing field         | Assumed value                            |
| --------------------- | ---------------------------------------- |
| `energyCapacityMwh`   | 1 hour at rated power (`capacityMw` MWh) |
| `socPct`              | 100%                                     |
| `minSocPct`           | 0%                                       |
| one-way efficiencies  | 95% each direction                       |
| availability          | 100%                                     |
| connection `lengthKm` | 1 km                                     |

A battery with `energyCapacityMwh > capacityMw * 1000` triggers a possible-unit warning. Invalid
negative, zero (where positivity is required) or non-finite values are surfaced by validation and
ignored or clamped safely by the solvers.

## Lossless DC power flow

The network is an undirected graph whose nodes are assets and edges are connections. Connections
with missing endpoints are ignored for flow and flagged by validation. For each connected
component (island), the model solves the linear DC nodal equations:

```text
P_i = sum_j B_ij * (theta_i - theta_j)
B_ij = 1 / lengthKm_ij          (per-unit-length reactance cancels as a common assumption)
flow_ij = (theta_i - theta_j) / lengthKm_ij
```

The susceptance matrix is assembled with one angle reference per island, solved by Gaussian
elimination with a pivot guard, and checked by recomputing nodal injection residuals. Flows are
signed; the UI displays direction from/to and absolute loading. Line loading is:

```text
loadingPct = |flowMw| / ratingMw * 100
```

- `ratingMw` missing or invalid → `unrated` (no loading percentage invented).
- `loadingPct >= 80` (`NEAR_LIMIT_PCT`) → `near`.
- `loadingPct > 100` → `overload`.

What the model intentionally ignores:

- voltage magnitude and voltage-dependent behavior,
- reactive power and voltage limits,
- line resistance, thermal dynamics and ambient corrections,
- resistive/transformer/converters losses (always reported as zero),
- AC phase-angle nonlinearities, harmonics, stability and protection.

`lengthKm` is only used to create relative reactance weights; it is not a claim about physical
impedance. The result is explicitly labeled `model: "lossless-dc"` and `lossesMw: 0`.

## Validation and safe parsing

`validateGridEntries()` returns structured `GridIssue` records with optional entry/field ids and
provenance. It checks, among other things:

- duplicate entry ids,
- non-numeric values and missing required positives,
- negative capacities, loads, ratings, lengths and voltages,
- percentages outside 0–100,
- zero or negative efficiencies,
- invalid scenario intensity or duration,
- source/load fields missing for their asset type,
- SOC below minimum SOC,
- battery charge/discharge limits above power rating,
- unusually large voltage (`> 1500 kV`) or battery energy (`> capacity * 1000 MWh`) as possible
  unit errors,
- connection endpoints missing, self-connected or duplicated,
- voltage mismatches without a transformer/substation,
- line ratings below connected load.

Invalid numeric text is treated as unavailable by the calculators (or replaced with a documented
default where applicable), never propagated as `NaN` into the flow solution. Saved workspace data
is not rewritten by validation.

## Scenarios and time stepping

`applyScenario(entries, scenario)` is pure and always starts from the supplied baseline entries;
it never mutates its inputs or compounds edits from previously applied scenarios. Supported
scenario types:

- `Heat wave` / `Demand surge` — scale load MW by `1 + intensity/100` (default intensity 20%,
  capped at 300%).
- `Increased EV adoption` — scale residential load MW.
- `Increased solar generation` — scale solar `capacityMw`.
- `Battery deployment` — scale battery `capacityMw` and entered `energyCapacityMwh` if present.
- `Generator outage` — reduce the selected (or largest) source's `capacityMw` by intensity
  (default 100%).
- `Battery outage` — remove the selected (or largest) battery's power and energy availability.
- `Transmission line outage` — remove the selected (or highest-flow) connection.
- Unknown types leave the grid unchanged and explain why.

`simulateScenario(entries, scenario, options)` divides the duration into equal steps (at most
2000). Demand, availability and dispatch are held constant inside each step, while battery
energy state carries from step to step via the SOC transitions above. Step and total MWh are
integrated as `MW * dt`; unserved energy, curtailment, charge/discharge and residual energy are
reported separately. Invalid durations/steps fall back to 1 hour and are called out in
assumptions; validation issues are attached to the result. `simulateScenario` does not mutate
entries and does not accumulate scenario effects across calls.

The 3D city animation is illustrative only and is not an electrical simulation result.
Scenario calculations are shown in the engineering panels.

## N-1 security checks

`runN1(entries)` evaluates each single outage independently from the same baseline:

- **Line**: remove one connection.
- **Generator (conventional and solar)**: set that source's `capacityMw` to 0.
- **Battery**: set that battery's power and energy availability to 0.
- **Transformer**: remove the transformer asset and its incident connections.

A contingency is `secure` only when it causes less than `0.01 MW` additional unserved demand
beyond baseline, creates no new overloaded line, and the contingency solve converges. Battery
outages are reported as `kind: "battery"`, distinct from generators as the requirement states.
Results are sorted insecure-first and the report includes the base solve, total checks and
insecure count.
