import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createSampleGrid, isSampleGridEntryForCity } from "@/data/sample-grid";
import { useCity } from "./city-store";
import { useWorkspace } from "./workspace-store";

export function SampleGridButton() {
  const { state, dispatch } = useWorkspace();
  const { dataset, city } = useCity();
  const activeCity = dataset?.city ?? city;

  const load = () => {
    for (const entry of state.entries) {
      if (isSampleGridEntryForCity(entry.id, activeCity?.id)) {
        dispatch({ type: "remove", id: entry.id });
      }
    }
    const cityInput = activeCity ? { id: activeCity.id, name: activeCity.name } : undefined;
    for (const entry of createSampleGrid(cityInput)) dispatch({ type: "save", entry });
    toast.success(
      activeCity ? `Sample grid loaded for ${activeCity.name}` : "Sample grid loaded",
    );
  };

  return (
    <Button type="button" variant="outline" size="sm" onClick={load}>
      <Sparkles size={14} aria-hidden /> Load sample grid
    </Button>
  );
}
