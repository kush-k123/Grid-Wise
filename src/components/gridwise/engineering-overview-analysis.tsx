import { Cpu, FileText, Link2 } from "lucide-react";
import { useCity } from "./city-store";
import { useGridScenario } from "./use-grid-scenario";
import { EntriesList } from "./user-entries";
import { CityScenarios } from "./city-scenarios";

export function EngineeringOverviewAnalysis() {
  const { dataset } = useCity();
  const { assets, connections } = useGridScenario();

  return (
    <section
      className="engineering-overview-extras"
      aria-label="City weather and workspace records"
    >
      {dataset && <CityScenarios showMap={false} />}
      <details className="engineering-disclosure">
        <summary>
          Reports <span>your own notes</span>
        </summary>
        <EntriesList
          kind="report"
          icon={FileText}
          title="Reports"
          description="Keep your own engineering notes."
        />
      </details>
      <details className="engineering-disclosure">
        <summary>
          Assets and connections{" "}
          <span>
            {assets.length} assets · {connections.length} connections
          </span>
        </summary>
        <EntriesList
          kind="asset"
          icon={Cpu}
          title="Assets"
          description="Manage grid assets for this city."
        />
        <EntriesList
          kind="connection"
          icon={Link2}
          title="Connections"
          description="Manage connections between assets."
        />
      </details>
    </section>
  );
}
