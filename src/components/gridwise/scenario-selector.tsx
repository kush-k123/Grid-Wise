import { useState } from "react";
import { Check, Gauge, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useGridScenario } from "./use-grid-scenario";
import { useWorkspace } from "./workspace-store";
import type { WorkspaceEntry } from "@/data/workspace";
export function ScenarioSelector({ allowDelete = false }: { allowDelete?: boolean }) {
  const { removeEntry } = useWorkspace();
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceEntry | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const {
    scenarios,
    scenario: active,
    applied,
    setActiveScenarioId,
    resetScenario,
  } = useGridScenario();
  function requestDelete(entry: WorkspaceEntry) {
    setDeleteTarget(entry);
  }
  async function confirmDelete(entry: WorkspaceEntry) {
    setDeletingId(entry.id);
    try {
      await removeEntry(entry.id);
      if (active?.id === entry.id) resetScenario();
      toast.success(`Deleted ${entry.name}`);
    } catch {
      toast.error("Could not delete the scenario. Please try again.");
    } finally {
      setDeletingId(null);
    }
  }
  return (
    <div className="my-4" aria-label="Active scenario controls">
      <div className="scenario-selector-heading flex items-center justify-between gap-2 mb-2">
        <span className="scenario-selector-label block text-xs">Active scenario</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          title="Reset active scenario"
          data-reset-scenario
          onClick={resetScenario}
        >
          <RotateCcw size={14} />
          <span>Reset</span>
        </Button>
      </div>
      <div
        className="scenario-selector-options space-y-1 max-h-64 overflow-y-auto"
        role="group"
        aria-label="Active scenario"
      >
        <Button
          variant={!active ? "secondary" : "ghost"}
          aria-pressed={!active}
          className="w-full justify-start h-auto py-3 whitespace-normal text-left"
          onClick={resetScenario}
        >
          <RotateCcw size={14} />
          <span className="min-w-0 break-words">Baseline · no scenario</span>
        </Button>
        {scenarios.map((entry) => (
          <div key={entry.id} className="flex items-center gap-1">
            <Button
              variant={active?.id === entry.id ? "secondary" : "ghost"}
              aria-pressed={active?.id === entry.id}
              className="min-w-0 flex-1 justify-start h-auto py-3 whitespace-normal text-left"
              onClick={() => setActiveScenarioId(entry.id)}
            >
              {active?.id === entry.id ? <Check size={14} /> : <Gauge size={14} />}
              <span className="min-w-0 break-words">
                {entry.name}
                {entry.fields["global"] === "true" ? " · Global" : ""}
              </span>
            </Button>
            {allowDelete && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={deletingId !== null}
                aria-label={`Delete scenario ${entry.name}`}
                title="Delete scenario"
                onClick={() => requestDelete(entry)}
              >
                <Trash2 size={16} />
              </Button>
            )}
          </div>
        ))}
      </div>
      <p className="text-[10px] text-muted-foreground leading-5 mt-2" data-scenario-selector-note>
        {active
          ? `${active.fields["type"] || "Other"} · ${active.fields["intensity"] || "50"}% · ${applied.note} ${applied.changed ? "Calculated network and flow panels update; the geographic map remains illustrative." : "Calculated network is unchanged; the geographic map remains illustrative."}`
          : scenarios.length
            ? "No scenario applied."
            : "Create a city scenario to apply it to the grid."}
      </p>
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete scenario</AlertDialogTitle>
            <AlertDialogDescription>
              Delete &quot;{deleteTarget?.name}&quot;?{" "}
              {deleteTarget?.fields["global"] === "true"
                ? "It will be removed from all cities. "
                : ""}
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTarget) void confirmDelete(deleteTarget);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
