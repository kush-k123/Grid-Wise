import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntryDialog } from "./entry-dialog";
import { ApplianceUsageCheckin } from "./appliance-usage-checkin";
import { useWorkspace } from "./workspace-store";
import { useStandaloneMobileMode } from "./app-mode";
import { applianceMonthlyKwh } from "@/data/appliance-usage-estimate";
import { DEFAULT_COST_PER_KWH, electricityRateDetails, PLANNING_REDUCTION_FRACTION } from "@/data/savings-suggestions";
import type { WorkspaceEntry } from "@/data/workspace";

const COMPLETION_KEY = "gridwise:onboarded:v1";
const CATEGORIES = ["Space heater", "Window AC", "Clothes dryer", "Electric oven", "TV"];
const SCAN_TIPS: Record<string, string> = {
  "Space heater": "Look for the rating label on the back or underside.",
  "Window AC": "Check the side panel, often visible when the front grille is open.",
  "Clothes dryer": "Look inside the door opening or on the rear panel.",
  "Electric oven": "Check the frame behind the oven door or the lower drawer area.",
  TV: "Look on the back panel, near the ports or power cord.",
};

export function Onboarding({ onDone }: { onDone: () => void }) {
  const mobileStandalone = useStandaloneMobileMode();
  const navigate = useNavigate();
  const { state, manualElectricityRate, saveElectricityRate, saveEntry } = useWorkspace();
  const [step, setStep] = useState(0);
  const [rate, setRate] = useState(String(electricityRateDetails(state.entries, manualElectricityRate).rate || DEFAULT_COST_PER_KWH));
  const [category, setCategory] = useState("");
  const [adding, setAdding] = useState(false);
  const [appliance, setAppliance] = useState<WorkspaceEntry | null>(null);
  const [payoff, setPayoff] = useState<WorkspaceEntry | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const rateNumber = Number(rate);

  function finish() {
    try { window.localStorage.setItem(COMPLETION_KEY, "yes"); } catch { /* Storage may be unavailable. */ }
    onDone();
    void navigate({ to: "/consumer", replace: true });
  }
  function startScan() {
    try { saveElectricityRate(Number.isFinite(rateNumber) && rateNumber > 0 ? rateNumber : DEFAULT_COST_PER_KWH); } catch { saveElectricityRate(DEFAULT_COST_PER_KWH); }
    setAdding(true);
  }
  function updateAppliance(entry: WorkspaceEntry) {
    setAppliance(entry);
    const energy = applianceMonthlyKwh(entry);
    setPayoff(energy ? entry : null);
    setStep(4);
  }
  async function makeGoal() {
    if (!payoff) return;
    const energy = applianceMonthlyKwh(payoff);
    if (!energy) return;
    const effectiveRate = electricityRateDetails(state.entries, manualElectricityRate).rate;
    const savedKwh = energy.kwh * PLANNING_REDUCTION_FRACTION;
    const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `goal-${Date.now()}`;
    setSavingGoal(true);
    try {
      await saveEntry({ id, kind: "goal", name: `Reduce ${payoff.name} electricity use`, fields: {
        applianceId: payoff.id, applianceName: payoff.name, monthlyKwh: String(savedKwh), monthlyCost: String(savedKwh * effectiveRate), annualCost: String(savedKwh * effectiveRate * 12),
        difficulty: "Easy", effort: "Low", impact: "Low", rationale: "A planning target based on this appliance's saved usage estimate.", rateSource: electricityRateDetails(state.entries, manualElectricityRate).sourceKind,
        basis: `Planning target of ${Math.round(PLANNING_REDUCTION_FRACTION * 100)}% of estimated usage; not a guaranteed saving.`, target: "", status: "Active", notes: "Created during onboarding.",
      } });
      finish();
    } finally { setSavingGoal(false); }
  }

  const shell = mobileStandalone ? "consumer-theme mobile-consumer-onboarding" : "consumer-theme min-h-[100dvh] bg-background text-foreground flex items-center justify-center px-5 py-6";
  const content = <section className={`w-full ${mobileStandalone ? "max-w-lg px-6 py-8" : "max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-9"}`}>
    <header className="mb-8 flex items-center justify-between"><span className="inline-flex items-center gap-2 font-semibold"><Zap size={18}/> GridWise</span><span className="flex items-center gap-4"><span className="text-sm text-muted-foreground">{step + 1} of 5</span><button type="button" className="text-sm text-muted-foreground underline" onClick={finish}>Skip</button></span></header>
    <div role="progressbar" aria-label="Onboarding progress" aria-valuemin={1} aria-valuemax={5} aria-valuenow={step + 1} className="mb-8 flex gap-2">{[0,1,2,3,4].map(n=><span key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? "bg-primary" : "bg-muted"}`}/>)}</div>
    {step === 0 && <><h1 className="text-3xl font-bold">Something in your home is running up your bill. Let&apos;s find it.</h1><p className="mt-3 text-muted-foreground">We’ll estimate its cost from its real details and how you use it.</p></>}
    {step === 1 && <><h1 className="text-3xl font-bold">What do you pay per kWh?</h1><p className="mt-3 text-muted-foreground">Your electricity rate is usually printed on your bill.</p><label className="onboarding-field mt-6 block">Rate ($/kWh)<input aria-label="Rate per kWh" className="mt-2 w-full" type="number" min="0.001" max="10" step="0.001" inputMode="decimal" value={rate} onChange={e=>setRate(e.target.value)}/></label><Button variant="outline" className="mt-3" onClick={()=>setRate("0.17")}>Not sure, use $0.17</Button>{(!Number.isFinite(rateNumber)||rateNumber<=0||rateNumber>10)&&<p role="alert" className="mt-2 text-sm text-destructive">Enter a rate from $0.001 to $10 per kWh.</p>}</>}
    {step === 2 && <><h1 className="text-3xl font-bold">Pick what might be running up your bill.</h1><div className="mt-6 grid grid-cols-2 gap-3">{CATEGORIES.map(item=><Button key={item} variant={category===item?"default":"outline"} className="min-h-14" aria-pressed={category===item} onClick={()=>setCategory(item)}>{item}</Button>)}</div></>}
    {step === 3 && <><h1 className="text-3xl font-bold">Scan your {category}.</h1><p className="mt-3 text-muted-foreground">{SCAN_TIPS[category]}</p><Button className="mt-6 w-full" onClick={()=>setAdding(true)}>Scan appliance label</Button><Button variant="outline" className="mt-3 w-full" onClick={()=>setAdding(true)}>Can&apos;t find it? Enter manually</Button></>}
    {step === 4 && payoff && (()=>{const energy=applianceMonthlyKwh(payoff); const effectiveRate=electricityRateDetails(state.entries,manualElectricityRate).rate; return <><h1 className="text-3xl font-bold">{energy ? `Your ${payoff.name} costs about $${(energy.kwh*effectiveRate).toFixed(2)} a month. Here’s one way to save $${(energy.kwh*effectiveRate*PLANNING_REDUCTION_FRACTION).toFixed(2)}.` : `We saved your ${payoff.name} usage, but need more information to estimate its cost.`}</h1>{energy?<p className="mt-3 text-muted-foreground">Estimate based on saved appliance power, your usage schedule, and ${effectiveRate.toFixed(3)}/kWh. Savings are a 10% planning target, not a guarantee.</p>:<p className="mt-3 text-muted-foreground">Add rated power or cycle energy and duration to calculate a monthly estimate.</p>}<Button disabled={!energy||savingGoal} className="mt-6 w-full" onClick={()=>void makeGoal()}>{savingGoal?"Saving…":"Make it my goal"}</Button><Button variant="outline" className="mt-3 w-full" onClick={finish}>Finish setup</Button></>})()}
    {step < 4 && <div className="mt-9 flex items-center justify-between gap-3">{step>0?<Button variant="outline" onClick={()=>setStep(step-1)}><ArrowLeft size={16}/> Back</Button>:<span/>}<Button disabled={step===1&&(!Number.isFinite(rateNumber)||rateNumber<=0||rateNumber>10)||step===2&&!category} onClick={()=>{if(step===1){try{saveElectricityRate(rateNumber)}catch{return}} if(step===3)startScan(); else setStep(step+1)}}>{step===0?"Show me how":step===3?"Continue":"Continue"}<ArrowRight size={16}/></Button></div>}
  </section>;
  return <main className={shell} style={{paddingTop:"max(1.5rem, env(safe-area-inset-top))",paddingBottom:"max(1.5rem, env(safe-area-inset-bottom))"}}>{content}{adding&&<EntryDialog kind="appliance" initialFields={{category, _openScan:"true"}} initialName={category} scanPrompt={`Scan the label on your ${category}`} onClose={()=>setAdding(false)} onSaved={entry=>{setAdding(false); setAppliance(entry); setStep(3); setAppliance(entry)}}/>}{appliance&&step===3&&<ApplianceUsageCheckin appliance={appliance} title="How long does it run, and how often?" description="Enter its typical duration and frequency. We’ll only show a cost if the saved appliance data supports an estimate." submitLabel="See my estimate" requireEstimate onClose={()=>setAppliance(null)} onSaved={updateAppliance}/>}</main>;
}

export { COMPLETION_KEY as ONBOARDING_COMPLETION_KEY };
