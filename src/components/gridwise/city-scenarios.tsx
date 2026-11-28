import { useState } from "react";
import { Plus, Thermometer, Wind, CloudRain } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCity } from "./city-store";
import { locationScenarios } from "@/data/city";
import { EntryDialog } from "./entry-dialog";
import { PanelTitle } from "./shared";
import { CityMap } from "./city-map";
export function CityScenarios() {
  const { dataset } = useCity();
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  if (!dataset) return null;
  return (
    <section className="mb-9">
      <PanelTitle
        title={`${dataset.city.name} · local context`}
        description="Weather-informed ideas for investigation, not outage forecasts or simulation results."
      />
      <CityMap />
      {dataset.weather && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          {[
            {
              icon: Thermometer,
              label: "Current temperature",
              value: `${dataset.weather.temperature}°C`,
            },
            { icon: Wind, label: "Current wind", value: `${dataset.weather.wind} km/h` },
            {
              icon: CloudRain,
              label: "Current precipitation",
              value: `${dataset.weather.precipitation} mm`,
            },
          ].map((m) => (
            <div key={m.label} className="metric">
              <div className="metric-label">
                {m.label}
                <m.icon size={16} />
              </div>
              <div className="metric-value">{m.value}</div>
            </div>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {locationScenarios(dataset).map((s) => (
          <article className="panel" key={s.name}>
            <h3 className="text-sm">{s.name}</h3>
            <p className="text-xs text-muted-foreground leading-6 my-3">{s.reason}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setDraft({
                  type: s.type,
                  scope: `${dataset.city.name} (${dataset.center.lat.toFixed(4)}, ${dataset.center.lon.toFixed(4)})`,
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
        <EntryDialog kind="scenario" initialFields={draft} onClose={() => setDraft(null)} />
      )}
    </section>
  );
}
