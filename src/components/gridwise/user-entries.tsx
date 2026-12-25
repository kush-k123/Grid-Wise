import { useState, type ReactNode } from "react";
import { Pencil, Plus, Trash2, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { entryDefinitions, type EntryKind, type WorkspaceEntry } from "@/data/workspace";
import { EntryDialog } from "./entry-dialog";
import { useWorkspace } from "./workspace-store";
import { PanelTitle } from "./shared";
import { useCity } from "./city-store";
import { eligibleConnectionAssets, isEntryInCity } from "@/data/city-scope";
import { ConsumerReveal, ConsumerPressable } from "./consumer-motion";
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <ConsumerReveal
      as="div"
      className="min-h-72 flex flex-col items-center justify-center text-center px-6 py-12 border-y border-dashed border-border"
    >
      <Icon size={30} strokeWidth={1.3} className="text-muted-foreground mb-5" />
      <h2 className="text-base">{title}</h2>
      <p className="text-xs text-muted-foreground leading-6 max-w-sm mt-2 mb-6">{description}</p>
      {action}
    </ConsumerReveal>
  );
}
export function EntryActions({
  entry,
  onEdit,
}: {
  entry: WorkspaceEntry;
  onEdit: (e: WorkspaceEntry) => void;
}) {
  const { removeEntry, applianceSaving } = useWorkspace();
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    setDeleting(true);
    try {
      await removeEntry(entry.id);
      toast.success(`Deleted ${entry.name}`);
    } catch {
      toast.error("Could not delete this entry. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex gap-1 shrink-0">
      <ConsumerPressable className="entry-action">
        <Button
          size="icon"
          variant="ghost"
          aria-label={`Edit ${entry.name}`}
          title="Edit"
          onClick={() => onEdit(entry)}
        >
          <Pencil size={14} />
        </Button>
      </ConsumerPressable>
      <ConsumerPressable className="entry-action">
        <Button
          size="icon"
          variant="ghost"
          aria-label={`Delete ${entry.name}`}
          title="Delete"
          disabled={deleting || applianceSaving}
          onClick={() => void remove()}
        >
          <Trash2 size={14} />
        </Button>
      </ConsumerPressable>
    </div>
  );
}
export function EntriesList({
  kind,
  icon: Icon,
  title,
  description,
}: {
  kind: EntryKind;
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  const { state, activeScenarioId, setActiveScenarioId } = useWorkspace();
  const { dataset, city } = useCity();
  const activeCity = dataset?.city ?? city;
  const [dialog, setDialog] = useState<"new" | WorkspaceEntry | null>(null);
  const networkKind = ["asset", "connection", "scenario", "report"].includes(kind);
  const entries = state.entries.filter(
    (e) => e.kind === kind && (!networkKind || isEntryInCity(e, activeCity?.id ?? null)),
  );
  const connectionAssetCount = eligibleConnectionAssets(
    state.entries,
    activeCity?.id ?? null,
  ).length;
  const definition = entryDefinitions[kind];
  return (
    <>
      <PanelTitle
        title={title}
        description={description}
        action={
          <Button
            disabled={kind === "connection" && connectionAssetCount < 2}
            onClick={() => setDialog("new")}
          >
            <Plus />
            Add {definition.label}
          </Button>
        }
      />
      {entries.length === 0 ? (
        <EmptyState
          icon={Icon}
          title={`No ${definition.plural} yet`}
          description="Your entries will appear here."
        />
      ) : (
        <div className="space-y-4">
          {entries.map((entry) => (
            <article key={entry.id} className="panel">
              <div className="flex justify-between items-start gap-4">
                <div className="min-w-0">
                  {kind === "scenario" ? (
                    <Button
                      variant={activeScenarioId === entry.id ? "secondary" : "ghost"}
                      aria-pressed={activeScenarioId === entry.id}
                      className="h-auto whitespace-normal text-left justify-start max-w-full"
                      onClick={() => setActiveScenarioId(entry.id)}
                    >
                      <Icon size={14} />
                      <span className="min-w-0 break-words">
                        {entry.name}
                        {entry.fields["global"] === "true" ? " · Global" : ""}
                        {activeScenarioId === entry.id ? " · Active" : ""}
                      </span>
                    </Button>
                  ) : (
                    <h3 className="text-sm break-words">{entry.name}</h3>
                  )}
                  {entry.fields["notes"] && (
                    <p className="text-xs text-muted-foreground leading-6 mt-2 whitespace-pre-wrap">
                      {entry.fields["notes"]}
                    </p>
                  )}
                </div>
                <EntryActions entry={entry} onEdit={setDialog} />
              </div>
              <dl className="grid grid-cols-2 md:grid-cols-3 gap-5 mt-5">
                {definition.fields
                  .filter((f) => f.key !== "notes" && entry.fields[f.key])
                  .map((f) => (
                    <div key={f.key}>
                      <dt className="text-[10px] text-muted-foreground">{f.label}</dt>
                      <dd className="text-xs mt-1 break-words">
                        {kind === "connection" && (f.key === "from" || f.key === "to")
                          ? state.entries.find((e) => e.id === entry.fields[f.key])?.name
                          : entry.fields[f.key]}
                      </dd>
                    </div>
                  ))}
              </dl>
            </article>
          ))}
        </div>
      )}
      {dialog && (
        <EntryDialog
          kind={kind}
          {...(dialog === "new" ? {} : { entry: dialog })}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
