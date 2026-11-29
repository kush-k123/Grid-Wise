import { CheckCircle2, FlaskConical, TriangleAlert, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PanelTitle } from "./shared";
import type { GridCheck } from "@/data/grid-checks";

export function GridSelectionChecks({
  results,
  stale,
  onTest,
}: {
  results: GridCheck[] | null;
  stale: boolean;
  onTest: () => void;
}) {
  return (
    <section className="analysis-block" aria-label="Grid checks">
      <PanelTitle title="Selection checks" />
      <Button variant="outline" className="mt-3 w-full" onClick={onTest}>
        <FlaskConical size={14} />
        Test grid settings
      </Button>
      <div aria-live="polite">
        {stale && (
          <p className="text-xs text-muted-foreground mt-3">
            Settings changed. Run the checks again.
          </p>
        )}
        {results && !stale && (
          <ul className="mt-4 space-y-4">
            {results.map((check) => {
              const Icon =
                check.status === "pass"
                  ? CheckCircle2
                  : check.status === "warning"
                    ? TriangleAlert
                    : XCircle;
              return (
                <li key={check.name} className="text-xs">
                  <div className="flex items-start gap-2">
                    <Icon size={14} className="shrink-0 mt-0.5" />
                    <strong>{check.name}</strong>
                    <span className="text-muted-foreground ml-auto capitalize">{check.status}</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-5 mt-1">{check.detail}</p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
