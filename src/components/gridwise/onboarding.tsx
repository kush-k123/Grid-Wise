import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntryDialog } from "./entry-dialog";
import { ApplianceUsageCheckin } from "./appliance-usage-checkin";
import { useWorkspace } from "./workspace-store";
import { useStandaloneMobileMode } from "./app-mode";
import { applianceMonthlyKwh } from "@/data/appliance-usage-estimate";
import {
  createSavingsSuggestions,
  DEFAULT_COST_PER_KWH,
  electricityRateDetails,
  goalEntryFromSuggestion,
} from "@/data/savings-suggestions";
import type { WorkspaceEntry } from "@/data/workspace";
import { ratedWatts } from "@/data/appliance-usage";
import {
  AnimatedNumber,
  CONSUMER_EASE,
  CONSUMER_DURATION,
  useConsumerMotion,
} from "./consumer-motion";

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
  if (mobileStandalone) return <MobileOnboarding onDone={onDone} />;
  return <DesktopOnboarding onDone={onDone} />;
}

function DesktopOnboarding({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate();
  const { state, manualElectricityRate, saveElectricityRate, saveEntry } = useWorkspace();
  const [step, setStep] = useState(0);
  const [rate, setRate] = useState(
    String(
      electricityRateDetails(state.entries, manualElectricityRate).rate || DEFAULT_COST_PER_KWH,
    ),
  );
  const [category, setCategory] = useState("");
  const [adding, setAdding] = useState(false);
  const [scanMode, setScanMode] = useState(true);
  const [appliance, setAppliance] = useState<WorkspaceEntry | null>(null);
  const [payoff, setPayoff] = useState<WorkspaceEntry | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalError, setGoalError] = useState("");
  const rateNumber = Number(rate);
  const effectiveRate = electricityRateDetails(state.entries, manualElectricityRate);
  const energy = payoff ? applianceMonthlyKwh(payoff) : null;
  const suggestion = useMemo(() => {
    if (!payoff || !energy) return null;
    return (
      createSavingsSuggestions([payoff], effectiveRate.rate, {
        rateSource: effectiveRate.sourceKind,
        includeLowValue: true,
        maxResults: 1,
      })[0] ?? null
    );
  }, [payoff, energy, effectiveRate.rate, effectiveRate.sourceKind]);

  function finish() {
    try {
      window.localStorage.setItem(COMPLETION_KEY, "yes");
    } catch {
      /* Storage may be unavailable. */
    }
    onDone();
    void navigate({ to: "/consumer", replace: true });
  }
  function startEntry(scan: boolean) {
    try {
      saveElectricityRate(
        Number.isFinite(rateNumber) && rateNumber > 0 ? rateNumber : DEFAULT_COST_PER_KWH,
      );
    } catch {
      saveElectricityRate(DEFAULT_COST_PER_KWH);
    }
    setScanMode(scan);
    setAdding(true);
  }
  function updateAppliance(entry: WorkspaceEntry) {
    setAppliance(entry);
    setPayoff(entry);
    setStep(4);
  }
  async function makeGoal() {
    if (!suggestion) return;
    const id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `goal-${Date.now()}`;
    setSavingGoal(true);
    setGoalError("");
    try {
      await saveEntry(goalEntryFromSuggestion(suggestion, suggestion.monthlyKwhSaved, id));
      finish();
    } catch {
      setGoalError("Could not save your goal. Please try again.");
    } finally {
      setSavingGoal(false);
    }
  }

  const shell =
    "consumer-theme min-h-[100dvh] bg-background text-foreground flex items-center justify-center px-5 py-6";
  const content = (
    <section
      className={`w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-9`}
    >
      <header className="mb-8 flex items-center justify-between">
        <span className="inline-flex items-center gap-2 font-semibold">
          <Zap size={18} /> GridWise
        </span>
        <span className="flex items-center gap-4">
          <span className="text-sm text-muted-foreground">{step + 1} of 5</span>
          <button
            type="button"
            className="text-sm text-muted-foreground underline"
            onClick={finish}
          >
            Skip
          </button>
        </span>
      </header>
      <div
        role="progressbar"
        aria-label="Onboarding progress"
        aria-valuemin={1}
        aria-valuemax={5}
        aria-valuenow={step + 1}
        className="mb-8 flex gap-2"
      >
        {[0, 1, 2, 3, 4].map((n) => (
          <span
            key={n}
            className={`h-1.5 flex-1 rounded-full ${n <= step ? "bg-primary" : "bg-muted"}`}
          />
        ))}
      </div>
      {step === 0 && (
        <>
          <h1 className="text-3xl font-bold">
            Something in your home is running up your bill. Let&apos;s find it.
          </h1>
          <p className="mt-3 text-muted-foreground">
            We’ll estimate its cost from its real details and how you use it.
          </p>
        </>
      )}
      {step === 1 && (
        <>
          <h1 className="text-3xl font-bold">What do you pay per kWh?</h1>
          <p className="mt-3 text-muted-foreground">
            Your electricity rate is usually printed on your bill.
          </p>
          <label className="onboarding-field mt-6 block">
            Rate ($/kWh)
            <input
              aria-label="Rate per kWh"
              className="mt-2 w-full"
              type="number"
              min="0.001"
              max="10"
              step="0.001"
              inputMode="decimal"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          </label>
          <Button variant="outline" className="mt-3" onClick={() => setRate("0.17")}>
            Not sure, use $0.17
          </Button>
          {(!Number.isFinite(rateNumber) || rateNumber <= 0 || rateNumber > 10) && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              Enter a rate from $0.001 to $10 per kWh.
            </p>
          )}
        </>
      )}
      {step === 2 && (
        <>
          <h1 className="text-3xl font-bold">Pick what might be running up your bill.</h1>
          <div className="mt-6 grid grid-cols-2 gap-3">
            {CATEGORIES.map((item) => (
              <Button
                key={item}
                variant={category === item ? "default" : "outline"}
                className="min-h-14"
                aria-pressed={category === item}
                onClick={() => setCategory(item)}
              >
                {item}
              </Button>
            ))}
            <Button
              variant="outline"
              className="min-h-14"
              onClick={() => {
                setCategory("");
                startEntry(false);
              }}
            >
              Other
            </Button>
          </div>
        </>
      )}
      {step === 3 && (
        <>
          <h1 className="text-3xl font-bold">Scan your {category}.</h1>
          <p className="mt-3 text-muted-foreground">
            {SCAN_TIPS[category] ??
              "Look for the rating label on the back, side, or inside the door."}
          </p>
          <Button className="mt-6 w-full" onClick={() => startEntry(true)}>
            Scan appliance label
          </Button>
          <Button variant="outline" className="mt-3 w-full" onClick={() => startEntry(false)}>
            Can&apos;t find it? Enter manually
          </Button>
        </>
      )}
      {step === 4 && payoff && (
        <>
          <h1 className="text-3xl font-bold">
            {energy
              ? `Your ${payoff.name} costs about $${(energy.kwh * effectiveRate.rate).toFixed(2)} a month.${suggestion ? ` Here’s one way to save $${suggestion.monthlyCostSaved.toFixed(2)}.` : ""}`
              : `We saved your ${payoff.name} usage, but need more information to estimate its cost.`}
          </h1>
          {energy ? (
            <p className="mt-3 text-muted-foreground">
              Estimate based on saved appliance power, your usage schedule, and $
              {effectiveRate.source}.{" "}
              {suggestion
                ? suggestion.title
                : "We couldn’t identify a supported savings action for this appliance and schedule."}
            </p>
          ) : (
            <p className="mt-3 text-muted-foreground">
              Add rated power or cycle energy and duration to calculate a monthly estimate.
            </p>
          )}
          {goalError && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {goalError}
            </p>
          )}
          {suggestion && (
            <Button disabled={savingGoal} className="mt-6 w-full" onClick={() => void makeGoal()}>
              {savingGoal ? "Saving…" : "Make it my goal"}
            </Button>
          )}
          <Button variant="outline" className="mt-3 w-full" onClick={finish}>
            Finish setup
          </Button>
        </>
      )}
      {step < 4 && (
        <div className="mt-9 flex items-center justify-between gap-3">
          {step > 0 ? (
            <Button variant="outline" onClick={() => setStep(step - 1)}>
              <ArrowLeft size={16} /> Back
            </Button>
          ) : (
            <span />
          )}
          {step !== 3 && step !== 2 && (
            <Button
              disabled={
                step === 1 && (!Number.isFinite(rateNumber) || rateNumber <= 0 || rateNumber > 10)
              }
              onClick={() => {
                if (step === 1) {
                  try {
                    saveElectricityRate(rateNumber);
                  } catch {
                    return;
                  }
                }
                setStep(step + 1);
              }}
            >
              {step === 0 ? "Show me how" : "Continue"}
              <ArrowRight size={16} />
            </Button>
          )}
          {step === 2 && category && (
            <Button onClick={() => setStep(3)}>
              Continue
              <ArrowRight size={16} />
            </Button>
          )}
        </div>
      )}
    </section>
  );
  return (
    <main
      className={shell}
      style={{
        paddingTop: "max(1.5rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
      }}
    >
      {content}
      {adding && (
        <EntryDialog
          kind="appliance"
          initialFields={{
            ...(category ? { category } : {}),
            ...(scanMode ? { _openScan: "true" } : {}),
          }}
          initialName={category}
          scanPrompt={`Scan the label on your ${category || "appliance"}`}
          onClose={() => setAdding(false)}
          onSaved={(entry) => {
            setAdding(false);
            setCategory(entry.fields["category"] ?? category);
            setAppliance(entry);
            setStep(3);
          }}
        />
      )}
      {appliance && step === 3 && (
        <ApplianceUsageCheckin
          appliance={appliance}
          title="How long does it run, and how often?"
          description="Enter its typical duration and frequency. We’ll only show a cost if the saved appliance data supports an estimate."
          submitLabel="See my estimate"
          requireEstimate
          onClose={() => setAppliance(null)}
          onSaved={updateAppliance}
        />
      )}
    </main>
  );
}

function MobileOnboarding({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate();
  const { state, manualElectricityRate, saveElectricityRate, saveEntry } = useWorkspace();
  const [step, setStep] = useState(0);
  const [category, setCategory] = useState("");
  const [adding, setAdding] = useState(false);
  const [scanMode, setScanMode] = useState(true);
  const [appliance, setAppliance] = useState<WorkspaceEntry | null>(null);
  const [usageOpen, setUsageOpen] = useState(false);
  const [editingRate, setEditingRate] = useState(false);
  const [rateInput, setRateInput] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalError, setGoalError] = useState("");
  const [payoff, setPayoff] = useState<WorkspaceEntry | null>(null);
  const { reduce, tap } = useConsumerMotion();
  const direction = useRef(1);
  const changing = useRef(false);
  useEffect(() => {
    changing.current = false;
  }, [step]);
  const changeStep = (next: number, fromCompletion = false) => {
    if ((!fromCompletion && changing.current) || next === step) return;
    direction.current = next > step ? 1 : -1;
    changing.current = true;
    setStep(next);
  };
  const rateInfo = electricityRateDetails(state.entries, manualElectricityRate);
  const rate = rateInfo.rate || DEFAULT_COST_PER_KWH;
  const estimate = payoff ? applianceMonthlyKwh(payoff) : null;
  const suggestion = useMemo(
    () =>
      payoff && estimate
        ? (createSavingsSuggestions([payoff], rate, {
            rateSource: rateInfo.sourceKind,
            includeLowValue: true,
            maxResults: 1,
          })[0] ?? null)
        : null,
    [payoff, estimate, rate, rateInfo.sourceKind],
  );
  function finish() {
    try {
      window.localStorage.setItem(COMPLETION_KEY, "yes");
    } catch {
      // Storage can be unavailable in private browsing.
    }
    onDone();
    void navigate({ to: "/consumer", replace: true });
  }
  function openEntry(scan: boolean) {
    setScanMode(scan);
    setAdding(true);
  }
  function back() {
    if (step === 4) {
      changeStep(3);
      setUsageOpen(true);
      return;
    }
    changeStep(Math.max(0, step - 1));
  }
  async function makeGoal() {
    if (!suggestion) return;
    setSavingGoal(true);
    setGoalError("");
    try {
      const id =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `goal-${Date.now()}`;
      await saveEntry(goalEntryFromSuggestion(suggestion, suggestion.monthlyKwhSaved, id));
      finish();
    } catch {
      setGoalError("Could not save your goal. Please try again.");
    } finally {
      setSavingGoal(false);
    }
  }
  const picks: [string, string][] = [
    ["Space heater", "Back or underside"],
    ["Window AC", "Side panel"],
    ["Clothes dryer", "Inside the door"],
    ["Electric oven", "Behind the door"],
    ["TV", "Back, near ports"],
    ["Something else", "Enter it yourself"],
  ];
  const applianceLabel = category === "Something else" ? "appliance" : category.toLowerCase();
  return (
    <main className="consumer-theme mobile-consumer-onboarding onboard-flow">
      <header className="onboard-top">
        <div>
          {step === 0 ? (
            <strong>GridWise</strong>
          ) : (
            <button aria-label="Go back" onClick={back}>
              <ArrowLeft />
            </button>
          )}
          <button className="onboard-skip" onClick={finish}>
            {step < 4 ? "Skip" : ""}
          </button>
        </div>
        <div
          role="progressbar"
          aria-label="Onboarding progress"
          aria-valuemin={0}
          aria-valuemax={4}
          aria-valuenow={step}
          className="onboard-progress"
        >
          {[0, 1, 2, 3].map((n) => (
            <i key={n} className={n < step ? "complete" : ""}>
              <motion.span
                className="onboard-progress-fill"
                initial={false}
                animate={{ scaleX: n < step ? 1 : 0 }}
                transition={reduce ? { duration: 0 } : { duration: 0.3, ease: CONSUMER_EASE }}
              />
            </i>
          ))}
        </div>
      </header>
      <AnimatePresence
        mode="popLayout"
        initial={false}
        onExitComplete={() => {
          changing.current = false;
        }}
        custom={direction.current}
      >
        <motion.section
          key={step}
          className="onboard-body"
          custom={direction.current}
          variants={{
            enter: (dir: number) => ({
              opacity: reduce ? 1 : 0,
              x: reduce ? 0 : dir > 0 ? 24 : -24,
            }),
            center: { opacity: 1, x: 0 },
            exit: (dir: number) => ({
              opacity: reduce ? 1 : 0,
              x: reduce ? 0 : dir > 0 ? -24 : 24,
            }),
          }}
          initial="enter"
          animate="center"
          exit="exit"
          transition={reduce ? { duration: 0 } : { duration: 0.4, ease: CONSUMER_EASE }}
        >
          {step === 0 && (
            <div className="onboard-welcome">
              <motion.h1
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduce ? { duration: 0 } : { duration: 0.3, ease: CONSUMER_EASE }}
              >
                Something at home is running up your bill.
                <br />
                <em>Let&apos;s find it.</em>
              </motion.h1>
              <motion.p
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduce ? { duration: 0 } : { duration: 0.3, delay: 0.06, ease: CONSUMER_EASE }
                }
              >
                Scan one appliance label to see what it costs each month and a way to cut it.
              </motion.p>
              <motion.article
                className="onboard-card"
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduce ? { duration: 0 } : { duration: 0.3, delay: 0.12, ease: CONSUMER_EASE }
                }
              >
                <small>EXAMPLE CULPRIT</small>
                <p>Space heater, 4 hours a day</p>
                <strong>$30.60</strong>
                <span>/month</span>
                <small>1,500 W at $0.17 per kWh</small>
                <hr />
                <div>
                  <span>Fix: 1 hour less a day</span>
                  <b>Save $7.65</b>
                </div>
              </motion.article>
            </div>
          )}
          {step === 1 && (
            <>
              <motion.h1
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduce ? { duration: 0 } : { duration: 0.3, ease: CONSUMER_EASE }}
              >
                Which one do you want to check?
              </motion.h1>
              <motion.p
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduce ? { duration: 0 } : { duration: 0.3, delay: 0.06, ease: CONSUMER_EASE }
                }
              >
                Pick one. You can add the rest later.
              </motion.p>
              <div className="onboard-picks">
                {picks.map(([name, hint], index) => (
                  <motion.button
                    initial={reduce ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    whileTap={tap ?? { scale: 1 }}
                    transition={
                      reduce
                        ? { duration: 0 }
                        : { duration: 0.3, delay: index * 0.04, ease: CONSUMER_EASE }
                    }
                    key={name}
                    aria-pressed={category === name}
                    className={category === name ? "selected" : ""}
                    onClick={() => setCategory(name)}
                  >
                    <strong>{name}</strong>
                    <small>{hint}</small>
                  </motion.button>
                ))}
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <motion.h1
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduce ? { duration: 0 } : { duration: 0.3, ease: CONSUMER_EASE }}
              >
                Find the label on your {applianceLabel}.
              </motion.h1>
              <motion.p
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduce ? { duration: 0 } : { duration: 0.3, delay: 0.06, ease: CONSUMER_EASE }
                }
              >
                {SCAN_TIPS[category] ?? "Look on the back or underside."}
              </motion.p>
              <motion.div
                className="onboard-label"
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduce ? { duration: 0 } : { duration: 0.3, delay: 0.12, ease: CONSUMER_EASE }
                }
              >
                <article>
                  <motion.small
                    animate={reduce ? { y: 0 } : { y: [0, -4, 0] }}
                    transition={
                      reduce
                        ? { duration: 0 }
                        : { duration: 3, repeat: Infinity, ease: "easeInOut" }
                    }
                  >
                    SAMPLE RATING LABEL
                  </motion.small>
                  <p>MODEL XX-0000</p>
                  <p>120 V ~ 60 Hz</p>
                  <strong>1,500 W</strong>
                </article>
              </motion.div>
              <motion.p
                className="onboard-caption"
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduce ? { duration: 0 } : { duration: 0.3, delay: 0.18, ease: CONSUMER_EASE }
                }
              >
                We need the watts or amps and volts.
              </motion.p>
            </>
          )}
          {step === 3 && appliance && !usageOpen && (
            <div className="onboard-return">
              <h1>Add usage</h1>
              <p>Enter how you use your {appliance.name} to see its estimate.</p>
            </div>
          )}
          {step === 4 && payoff && (
            <motion.div
              className="onboard-result-group"
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduce ? { duration: 0 } : { duration: 0.3, ease: CONSUMER_EASE }}
            >
              <p>Your {payoff.name} costs about</p>
              <h1 className="onboard-result">
                {estimate?.kwh !== undefined ? (
                  <>
                    <span>$</span>
                    <AnimatedNumber
                      value={estimate.kwh * rate}
                      initialValue={0}
                      duration={0.7}
                      format={(value) => value.toFixed(2)}
                    />
                  </>
                ) : (
                  "—"
                )}
                <small>/ month</small>
              </h1>
              <p>
                {estimate?.kwh !== undefined
                  ? `${estimate.kwh.toFixed(0)} kWh · ${ratedWatts(payoff)?.toLocaleString() ?? "—"} W · estimate, not a meter reading`
                  : "Estimate unavailable"}
              </p>
              <button
                className="onboard-rate"
                onClick={() => {
                  setRateInput(String(rate));
                  setEditingRate((v) => !v);
                }}
              >
                Rate ${rate.toFixed(3)} per kWh ({rateInfo.source}) <b>Change</b>
              </button>
              <motion.div
                className="onboard-rate-edit"
                initial={false}
                animate={{ height: editingRate ? "auto" : 0, opacity: editingRate ? 1 : 0 }}
                transition={reduce ? { duration: 0 } : { duration: 0.25, ease: CONSUMER_EASE }}
                style={{ overflow: "hidden" }}
                aria-hidden={!editingRate}
              >
                <input
                  disabled={!editingRate}
                  aria-label="Electricity rate per kWh"
                  type="number"
                  min="0.001"
                  max="10"
                  step="0.001"
                  value={rateInput}
                  onChange={(e) => setRateInput(e.target.value)}
                />
                <button
                  disabled={
                    !editingRate ||
                    !Number.isFinite(Number(rateInput)) ||
                    Number(rateInput) < 0.001 ||
                    Number(rateInput) > 10
                  }
                  onClick={() => {
                    saveElectricityRate(Number(rateInput));
                    setEditingRate(false);
                  }}
                >
                  Save
                </button>
              </motion.div>
              {suggestion && (
                <motion.article
                  className="onboard-card"
                  initial={reduce ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reduce ? { duration: 0 } : { duration: 0.3, delay: 0.72, ease: CONSUMER_EASE }
                  }
                >
                  <small>ONE WAY TO SAVE</small>
                  <strong>{suggestion.title}</strong>
                  <p>About ${suggestion.monthlyCostSaved.toFixed(2)} less per month.</p>
                </motion.article>
              )}
              {goalError && <p role="alert">{goalError}</p>}
            </motion.div>
          )}
        </motion.section>
      </AnimatePresence>
      <footer className="onboard-footer">
        <AnimatePresence mode="sync" initial={false}>
          <motion.div
            key={step}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? { opacity: 1 } : { opacity: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.4, ease: CONSUMER_EASE }}
          >
            {step === 0 ? (
              <motion.button whileTap={tap ?? { scale: 1 }} onClick={() => changeStep(1)}>
                Find my culprit
              </motion.button>
            ) : step === 1 ? (
              <motion.button
                whileTap={tap ?? { scale: 1 }}
                disabled={!category}
                onClick={() => {
                  if (category === "Something else") openEntry(false);
                  else changeStep(2);
                }}
              >
                Continue
              </motion.button>
            ) : step === 2 ? (
              <>
                <motion.button whileTap={tap ?? { scale: 1 }} onClick={() => openEntry(true)}>
                  Scan the label
                </motion.button>
                <button className="text-button" onClick={() => openEntry(false)}>
                  Enter watts manually
                </button>
              </>
            ) : step === 3 ? (
              <motion.button whileTap={tap ?? { scale: 1 }} onClick={() => setUsageOpen(true)}>
                Add usage
              </motion.button>
            ) : suggestion ? (
              <>
                <motion.button
                  whileTap={tap ?? { scale: 1 }}
                  disabled={savingGoal}
                  onClick={() => void makeGoal()}
                >
                  {savingGoal ? "Saving…" : "Make it my goal"}
                </motion.button>
                <button className="text-button" onClick={finish}>
                  Finish without a goal
                </button>
              </>
            ) : (
              <motion.button whileTap={tap ?? { scale: 1 }} onClick={finish}>
                Finish setup
              </motion.button>
            )}
          </motion.div>
        </AnimatePresence>
      </footer>
      {adding && (
        <EntryDialog
          kind="appliance"
          initialFields={{
            ...(category && category !== "Something else" ? { category } : {}),
            ...(scanMode ? { _openScan: "true" } : {}),
          }}
          initialName={category === "Something else" ? "" : category}
          scanPrompt={`Scan the label on your ${applianceLabel}`}
          onClose={() => setAdding(false)}
          onSaved={(entry) => {
            setAdding(false);
            setCategory(entry.fields["category"] ?? category);
            setAppliance(entry);
            changeStep(3, true);
            setUsageOpen(true);
          }}
        />
      )}
      {appliance && step === 3 && usageOpen && (
        <ApplianceUsageCheckin
          appliance={appliance}
          requireEstimate
          onSaved={(entry) => {
            setAppliance(entry);
            setPayoff(entry);
            changeStep(4, true);
          }}
          onClose={() => {
            setUsageOpen(false);
          }}
        />
      )}
    </main>
  );
}

export { COMPLETION_KEY as ONBOARDING_COMPLETION_KEY };
