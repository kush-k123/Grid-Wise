import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { analyzeGrid, ANALYSIS_NOTE } from "@/data/grid-balance";
import { PanelTitle } from "./shared";
import { useCity } from "./city-store";
import { useWorkspace } from "./workspace-store";

const fmt = (n: number) => Number(n.toFixed(2)).toString();

export function GridBalancePanel() {
  const { state } = useWorkspace();
  const { dataset } = useCity();
  const result = useMemo(() => {
    const inCity = (fields: Record<string, string>) =>
      !dataset ? !fields["cityId"] : fields["cityId"] === String(dataset.city.id);
    return analyzeGrid(
      state.entries.filter(
        (e) => (e.kind === "asset" || e.kind === "connection") && inCity(e.fields),
      ),
    );
  }, [state.entries, dataset]);

  if (result.issues.length === 0 && result.generationMw === 0 && result.loadMw === 0) return null;

  const stats: [string, string][] = [
    ["Installed generation", `${fmt(result.installedGenerationMw)} MW`],
    ["Available generation", `${fmt(result.availableGenerationMw)} MW`],
    ["Dispatched generation", `${fmt(result.dispatchedGenerationMw)} MW`],
    ["Solar available", `${fmt(result.solarAvailableMw)} MW`],
    ["Solar curtailed", `${fmt(result.renewableCurtailmentMw)} MW`],
    ["Battery power", `${fmt(result.batteryPowerMw)} MW`],
    ["Battery energy", `${fmt(result.batteryEnergyMwh)} MWh`],
    [
      "Battery discharge / charge",
      `${fmt(result.batteryDischargeMw)} / ${fmt(result.batteryChargeMw)} MW`,
    ],
    ["Demand", `${fmt(result.loadMw)} MW`],
    ["Served demand", `${fmt(result.servedLoadMw)} MW`],
    ["Unserved demand", `${fmt(result.unservedLoadMw)} MW`],
    ["Generation margin", `${result.marginMw >= 0 ? "+" : ""}${fmt(result.marginMw)} MW`],
    [
      "Reserve margin",
      result.reserveRatio === null ? "n/a" : `${Math.round((result.reserveRatio - 1) * 100)}%`,
    ],
  ];

  return (
    <section className="mt-10">
      <PanelTitle title="Grid balance" description={ANALYSIS_NOTE} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
        {stats.map(([label, value]) => (
          <div className="panel" key={label}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-lg mt-1">{value}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Demand breakdown: residential {fmt(result.loadByType.residentialMw)} MW · commercial{" "}
        {fmt(result.loadByType.commercialMw)} MW · industrial {fmt(result.loadByType.industrialMw)}{" "}
        MW · other {fmt(result.loadByType.otherMw)} MW.
      </p>
      <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
        Installed capacities, loads, efficiencies and limits are user-provided; available,
        dispatched, served and unserved values are calculated. Defaults are labeled assumptions, not
        measurements. Modeled losses: {fmt(result.lossesMw)} MW (lossless DC approximation);
        power-balance residual {result.balanceResidualMw.toExponential(2)} MW.
        {!result.converged && " The solver reported a convergence or numerical check issue."}
      </p>
      <ul className="mt-4 space-y-2">
        {result.issues.length === 0 ? (
          <li className="flex items-center gap-2 text-xs text-muted-foreground">
            <CheckCircle2 size={14} aria-hidden /> No issues found in the data you entered.
          </li>
        ) : (
          result.issues.map((issue, i) => (
            <li className="flex items-start gap-2 text-xs" key={`${issue.entryId ?? "grid"}-${i}`}>
              {issue.level === "error" ? (
                <XCircle
                  size={14}
                  className="text-destructive mt-0.5 shrink-0"
                  aria-label="Error"
                />
              ) : (
                <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-label="Warning" />
              )}
              <span>{issue.message}</span>
            </li>
          ))
        )}
      </ul>
      {result.assumptions.length > 0 && (
        <details className="mt-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer">Model assumptions and defaults</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {result.assumptions.map((assumption) => (
              <li key={assumption}>{assumption}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
