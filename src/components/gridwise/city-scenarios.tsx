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
        description="Illustrative geographic context and weather-informed ideas for investigation. Public weather is location context only; it is not fed into the electrical solver, and this map is not a simulation result."
      />
      <CityMap />
      {dataset.weather && (
        <>
          <p className="grid-note" role="note">
            Public weather context only. No temperature, wind or precipitation value is converted
            into demand, generation or line flow; there is no wind-generation model.
          </p>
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
        </>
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
        <EntryDialog kind="scenario" initialFields={draft} onClose={() => setDraft(null)} />
      )}
    </section>
  );
}
