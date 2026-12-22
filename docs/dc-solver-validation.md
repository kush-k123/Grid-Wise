# DC solver validation

## Scope

GridWise uses a lossless DC approximation. Branch weights are proportional to
`1 / lengthKm`, assuming equal reactance per kilometre. Voltage magnitude,
reactive power, resistance and losses are outside this model. Generation is
dispatched by the application's allocation rules and loads are proportionally
shed within each connected island when supply is insufficient. Line ratings
are reported as limits and do not constrain dispatch.

## Analytical reference cases

`src/test/grid-dc-validation.test.ts` checks a 12 MW transfer across a 2 km
direct branch and a 6 km alternate path. The inverse-length weights give
9 MW and 3 MW respectively. The direct branch is 90% loaded against a 10 MW
rating. The test also checks power balance and convergence.

The battery reference starts at 6 MWh with a 2 MWh floor and 75% discharge
efficiency. Its 4 MWh usable energy delivers 3 MWh to a 2 MW-limited load
supply over two hours. A 4 MW load needs 8 MWh, leaving 5 MWh unserved.
Additional cases check zero-intensity scenarios and proportional battery outages.

Run the validation with `npm test -- src/test/grid-dc-validation.test.ts`.
The existing `grid-flow` and `grid-scenario` test suites cover additional
network, scenario, persistence and visualization behavior.

## Remaining validation

These analytical cases cover the stated model assumptions. For broader
independent validation, export equivalent networks to a DC solver such as
MATPOWER or pandapower. Match branch reactances, injections and reference buses
before comparing branch flows. Validate dispatch and load shedding separately
because the reference power-flow tools may use different dispatch rules.
Test meshed networks, islanding and contingencies, and record tolerances and
discrepancies. AC studies require a separate model with additional electrical
inputs.
