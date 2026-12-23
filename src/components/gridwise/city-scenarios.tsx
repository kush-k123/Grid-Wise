import { useState } from "react";
import { Plus, Thermometer, Wind, CloudRain } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCity } from "./city-store";
import { locationScenarios } from "@/data/city";
import { EntryDialog } from "./entry-dialog";
import { PanelTitle } from "./shared";
import { CityMap } from "./city-map";
import { useWorkspace } from "./workspace-store";
import { selectedCityScenario } from "@/data/scenario-display";
import { cityWeatherScenario } from "@/data/city-weather-scenario";
export function CityScenarios({ showMap = true }: { showMap?: boolean }) {
  const { dataset } = useCity();
  const { state, activeScenarioId, setActiveScenarioId } = useWorkspace();
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  if (!dataset) return null;
  const activeScenario = selectedCityScenario(state.entries, dataset.city.id, activeScenarioId);
  const weather = cityWeatherScenario(dataset.weather, activeScenario);
  const baselineTemperature = dataset.weather?.temperature ?? 0;
  const baselineWind = dataset.weather?.wind ?? 0;
  return (
    <section className="mb-9">
      <PanelTitle
        title={`${dataset.city.name} · local context`}
        description="Illustrative geographic context and weather-informed ideas for investigation. Public weather is location context only; it is not fed into the electrical solver, and this map is not a simulation result."
      />
      {showMap && <CityMap />}
      {dataset.weather && (
        <>
          <p className="grid-note" role="note">
            Baseline values are from the public weather feed. Modeled scenario values apply intensity
            linearly to a defined adjustment: up to +10°C for Heat wave, −10°C for Cool wave, or
            +40 km/h for Wind exposure. These are scenario inputs, not forecasts; intensity is
            required for an adjustment. Precipitation remains the actual public reading.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            {[
              {
                icon: Thermometer,
                label: weather.temperatureModeled ? "Modeled scenario temperature" : "Current temperature",
                value: `${Number((weather.temperature ?? baselineTemperature).toFixed(1))}°C`,
                baseline: `${baselineTemperature}°C`,
              },
              { icon: Wind, label: weather.windModeled ? "Modeled scenario wind" : "Current wind", value: `${Number((weather.wind ?? baselineWind).toFixed(1))} km/h`, baseline: `${baselineWind} km/h` },
              {
                icon: CloudRain,
                label: "Current precipitation",
                value: `${dataset.weather.precipitation} mm`,
                baseline: null,
              },
            ].map((m) => (
              <div key={m.label} className="metric">
                <div className="metric-label">
                  {m.label}
                  <m.icon size={16} />
                </div>
                <div className="metric-value">{m.value}</div>
                {m.baseline && (
                  <small className="text-muted-foreground">Public baseline: {m.baseline}</small>
                )}
              </div>
            ))}
          </div>
        </>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {locationScenarios(dataset).filter((s) => s.type !== "Wind exposure").map((s) => (
          <article className="panel" key={s.name}>
            <h3 className="text-sm">{s.name}</h3>
            <p className="text-xs text-muted-foreground leading-6 my-3">{s.reason}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setDraft({
                  type: s.type,
                  scope: `city:${dataset.city.id}`,
                  notes: s.reason,
                })
              }
            >
              <Plus />
              Create scenario
            </Button>
          </article>
        ))}
      </div>
      {draft && (
        <EntryDialog
          kind="scenario"
          initialFields={draft}
          onClose={() => setDraft(null)}
          onSaved={(entry) => {
            setActiveScenarioId(entry.id);
            setDraft(null);
          }}
        />
      )}
    </section>
  );
}
