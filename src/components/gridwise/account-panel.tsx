import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Check, LogIn, LogOut, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { safeConsumerDestination } from "@/lib/auth-destination";
import {
  DEFAULT_COST_PER_KWH,
  electricityRateDetails,
  parseElectricityRate,
} from "@/data/savings-suggestions";
import { useAuth } from "./auth-store";
import { useWorkspace } from "./workspace-store";

export function AccountPanel() {
  const { user, profile, loading, saveDisplayName, signOut } = useAuth();
  const {
    state,
    guestApplianceCount,
    importingGuestAppliances,
    importGuestAppliances,
    dismissGuestImport,
    manualElectricityRate,
    saveElectricityRate,
  } = useWorkspace();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? "");
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const currentRate = electricityRateDetails(state.entries, manualElectricityRate);
  const [rateInput, setRateInput] = useState(
    manualElectricityRate !== null ? String(manualElectricityRate) : currentRate.rate.toFixed(2),
  );
  const [savingRate, setSavingRate] = useState(false);

  useEffect(() => {
    setRateInput(
      manualElectricityRate !== null ? String(manualElectricityRate) : currentRate.rate.toFixed(2),
    );
  }, [manualElectricityRate, currentRate.rate]);

  const redirectTarget =
    typeof window !== "undefined" ? safeConsumerDestination(window.location.pathname) : "/consumer";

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
      toast.success("Signed out");
    } catch {
      toast.error("Could not sign out cleanly");
    } finally {
      setSigningOut(false);
    }
  }

  function submitRate(event: FormEvent) {
    event.preventDefault();
    const parsed = parseElectricityRate(rateInput);
    if (parsed === null) {
      toast.error("Enter a rate between $0.001 and $10 per kWh.");
      return;
    }
    setSavingRate(true);
    try {
      saveElectricityRate(parsed);
      setRateInput(String(parsed));
      toast.success("Electricity rate saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Electricity rate could not be saved");
    } finally {
      setSavingRate(false);
    }
  }

  function useDefaultRate() {
    setSavingRate(true);
    try {
      saveElectricityRate(DEFAULT_COST_PER_KWH);
      setRateInput(String(DEFAULT_COST_PER_KWH));
      toast.success("Using $0.17 per kWh");
    } catch {
      toast.error("Electricity rate could not be saved");
    } finally {
      setSavingRate(false);
    }
  }

  function clearCustomRate() {
    setSavingRate(true);
    try {
      saveElectricityRate(null);
      toast.success("Using your latest bill or the default rate");
    } catch {
      toast.error("Electricity rate could not be saved");
    } finally {
      setSavingRate(false);
    }
  }

  async function handleImport() {
    try {
      const count = await importGuestAppliances();
      toast.success(
        count === 0
          ? "Guest appliances were already in your account"
          : `Imported ${count} guest appliance${count === 1 ? "" : "s"}`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not import guest appliances");
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="analysis-metric">
          <span>Workspace</span>
          <strong className="max-w-[65%] break-words text-right">
            {loading ? "Checking…" : user ? "Synced account" : "Local"}
          </strong>
        </div>
        {user && (
          <div className="analysis-metric">
            <span>Email</span>
            <strong className="max-w-[65%] break-all text-right">
              {user.email ?? "Signed in"}
            </strong>
          </div>
        )}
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
        <Button type="submit" size="sm" disabled={saving || loading}>
          <Check />
          {saving ? "Saving…" : "Save display name"}
        </Button>
      </form>

      <form onSubmit={submitRate} className="space-y-3 border-t border-border pt-4">
        <div>
          <h3 className="text-sm font-medium">Electricity rate</h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            What you pay per kWh. It’s usually printed on your bill and is used for every cost
            estimate.
          </p>
        </div>
        <label htmlFor="account-electricity-rate" className="block text-xs">
          Rate ($/kWh)
          <input
            id="account-electricity-rate"
            className="w-full mt-2"
            type="number"
            inputMode="decimal"
            min="0.001"
            max="10"
            step="0.001"
            placeholder="0.17"
            value={rateInput}
            onChange={(event) => setRateInput(event.target.value)}
          />
        </label>
        <p className="text-[11px] leading-5 text-muted-foreground">
          Currently using ${currentRate.rate.toFixed(3)}/kWh from {currentRate.source}.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={savingRate}>
            <Check />
            {savingRate ? "Saving…" : "Save rate"}
          </Button>
          {manualElectricityRate !== null ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={savingRate}
              onClick={clearCustomRate}
            >
              Use bill or default
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={savingRate}
              onClick={useDefaultRate}
            >
              Use $0.17
            </Button>
          )}
        </div>
      </form>

      {user && guestApplianceCount > 0 && (
        <div className="space-y-2.5 rounded-md border border-border p-3">
          <p className="text-xs leading-5">
            {guestApplianceCount} guest appliance{guestApplianceCount === 1 ? "" : "s"} found in
            this browser. Import once to sync {guestApplianceCount === 1 ? "it" : "them"} to your
            account.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={importingGuestAppliances}
              onClick={handleImport}
            >
              <Upload />
              {importingGuestAppliances ? "Importing…" : "Import to account"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={importingGuestAppliances}
              onClick={dismissGuestImport}
            >
              Not now
            </Button>
          </div>
        </div>
      )}

      {user ? (
        <div className="border-t border-border pt-4 space-y-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={signingOut}
            onClick={handleSignOut}
          >
            <LogOut />
            {signingOut ? "Signing out…" : "Sign out"}
          </Button>
          <p className="text-xs text-muted-foreground leading-6">
            Your display name, appliances, and saved usage estimate history sync to your account
            across devices. Timers, timer history, goals, and other workspace entries remain
            local/session-only.
          </p>
        </div>
      ) : (
        <div className="border-t border-border pt-4 space-y-3">
          <Button asChild size="sm" variant="outline">
            <Link to="/auth" search={{ redirect: redirectTarget }}>
              <LogIn />
              Sign in to sync across devices
            </Link>
          </Button>
          <p className="text-xs text-muted-foreground leading-6">
            Your display name, appliances, and saved usage estimate history are stored in this
            browser. Timers, timer history, goals, and other workspace entries remain session-only.
          </p>
        </div>
      )}
    </div>
  );
}
