import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createSampleGrid, SAMPLE_PREFIX } from "@/data/sample-grid";
import { useCity } from "./city-store";
import { useWorkspace } from "./workspace-store";

export function SampleGridButton() {
  const { state, dispatch } = useWorkspace();
  const { dataset } = useCity();

  const load = () => {
    for (const entry of state.entries) {
      if (entry.id.startsWith(SAMPLE_PREFIX)) dispatch({ type: "remove", id: entry.id });
    }
    const city = dataset ? { id: dataset.city.id, name: dataset.city.name } : undefined;
    for (const entry of createSampleGrid(city)) dispatch({ type: "save", entry });
    toast.success("Sample grid loaded");
  };

  return (
    <Button type="button" variant="outline" size="sm" onClick={load}>
      <Sparkles size={14} aria-hidden /> Load sample grid
    </Button>
  );
}
