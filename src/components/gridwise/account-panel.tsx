import { useEffect, useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "./auth-store";

export function AccountPanel() {
  const { profile, saveDisplayName } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.displayName ?? "");
  }, [profile?.displayName]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await saveDisplayName(displayName);
      toast.success("Display name saved");
    } catch {
      toast.error("Your display name could not be saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="analysis-metric">
        <span>Workspace</span>
        <strong className="max-w-[65%] break-words text-right">Local</strong>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="account-display-name" className="block text-xs">
          Display name
          <input
            id="account-display-name"
            className="w-full mt-2"
            value={displayName}
            maxLength={80}
            placeholder="How you want to be identified"
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </label>
        <Button type="submit" size="sm" disabled={saving}>
          <Check />
          {saving ? "Saving…" : "Save display name"}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground leading-6 border-t border-border pt-4">
        Your display name, appliances, and saved usage estimate history are stored in this
        browser. Timers, timer history, goals, and other workspace entries remain session-only.
      </p>
    </div>
  );
}
