import { useEffect, useState, type FormEvent } from "react";
import { Check, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "./auth-store";

export function AccountPanel() {
  const { user, profile, saveDisplayName, signOut } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? "");
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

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

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      toast.error("Sign-out did not complete. Please try again.");
      setSigningOut(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="analysis-metric">
        <span>Signed in as</span>
        <strong className="max-w-[65%] break-words text-right">{user?.email ?? "Your account"}</strong>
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
          <Check />{saving ? "Saving…" : "Save display name"}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground leading-6 border-y border-border py-4">
        Appliances and your display name sync across signed-in sessions and devices. Timers, usage history, goals, and other workspace entries remain session-only.
      </p>
      <Button type="button" variant="outline" onClick={() => void handleSignOut()} disabled={signingOut}>
        <LogOut />{signingOut ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}
