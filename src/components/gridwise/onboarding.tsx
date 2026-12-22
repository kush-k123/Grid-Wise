import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntryDialog } from "./entry-dialog";
import { ApplianceUsageCheckin } from "./appliance-usage-checkin";
import { useAuth } from "./auth-store";
import type { WorkspaceEntry } from "@/data/workspace";

const steps = ["Welcome", "Your name", "First appliance", "Done"];
const COMPLETION_KEY = "gridwise:onboarded:v1";

export function Onboarding({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate();
  const { profile, saveDisplayName } = useAuth();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile?.displayName ?? "");
  const [adding, setAdding] = useState(false);
  const [checkin, setCheckin] = useState<WorkspaceEntry | null>(null);

  function finish() {
    try { window.localStorage.setItem(COMPLETION_KEY, "yes"); } catch { /* Storage may be unavailable. */ }
    onDone();
    void navigate({ to: "/consumer", replace: true });
  }

  async function next() {
    if (step === 1 && name.trim()) {
      try { await saveDisplayName(name); } catch { /* Keep onboarding usable if storage is blocked. */ }
    }
    if (step === 3) finish();
    else setStep((current) => Math.min(3, current + 1));
  }

  return (
    <main className="consumer-theme min-h-[100dvh] bg-background text-foreground flex items-center justify-center px-5 py-6" style={{ paddingTop: "max(1.5rem, env(safe-area-inset-top))", paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
      <section className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-9" aria-labelledby="onboarding-title">
        <div className="mb-8 flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-2 font-semibold"><Zap size={18} /> GridWise</span>
          <span className="text-sm text-muted-foreground">{step + 1} of {steps.length}</span>
        </div>
        <div className="mb-8 flex gap-2" role="progressbar" aria-label="Onboarding progress" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step + 1}>
          {steps.map((label, index) => <span key={label} className={`h-1.5 flex-1 rounded-full ${index <= step ? "bg-primary" : "bg-muted"}`} />)}
        </div>
        {step === 0 && <><h1 id="onboarding-title" className="text-3xl font-bold">Welcome to GridWise</h1><p className="mt-3 text-muted-foreground">Understand your household’s energy use and make informed choices.</p></>}
        {step === 1 && <><h1 id="onboarding-title" className="text-3xl font-bold">What should we call you?</h1><p className="mt-3 text-muted-foreground">Your name is optional and stays in this browser.</p><input autoFocus className="mt-6 min-h-11 w-full rounded-md border border-input bg-background px-3" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="Your name (optional)" /></>}
        {step === 2 && <><h1 id="onboarding-title" className="text-3xl font-bold">Add your first appliance</h1><p className="mt-3 text-muted-foreground">Start a household list and check in on how often you use it.</p><Button className="mt-6 min-h-11" onClick={() => setAdding(true)}>Add an appliance</Button><p className="mt-3 text-sm text-muted-foreground">You can skip this and add one later.</p></>}
        {step === 3 && <><h1 id="onboarding-title" className="text-3xl font-bold">You’re all set</h1><p className="mt-3 text-muted-foreground">Your consumer workspace is ready whenever you are.</p></>}
        <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" className="min-h-11" disabled={step === 0} onClick={() => setStep((current) => Math.max(0, current - 1))}><ArrowLeft size={16} /> Back</Button>
          {step < 3 && <button className="min-h-11 px-3 text-sm text-muted-foreground underline-offset-4 hover:underline" onClick={finish}>Skip</button>}
          <Button className="min-h-11" onClick={() => void next()}>{step === 3 ? "Go to GridWise" : "Continue"}<ArrowRight size={16} /></Button>
        </div>
      </section>
      {adding && <EntryDialog kind="appliance" onClose={() => setAdding(false)} onSaved={(entry) => { setAdding(false); setCheckin(entry); }} />}
      {checkin && <ApplianceUsageCheckin appliance={checkin} onClose={() => setCheckin(null)} onSaved={(entry) => setCheckin(entry)} />}
    </main>
  );
}

export { COMPLETION_KEY as ONBOARDING_COMPLETION_KEY };
