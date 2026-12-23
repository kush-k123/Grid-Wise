import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import { ArrowLeft, ArrowRight, Camera, LayoutDashboard, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntryDialog } from "./entry-dialog";
import { ApplianceUsageCheckin } from "./appliance-usage-checkin";
import { useAuth } from "./auth-store";
import { useStandaloneMobileMode } from "./app-mode";
import type { WorkspaceEntry } from "@/data/workspace";

const steps = ["Welcome", "Your name", "First appliance", "Done"];
const COMPLETION_KEY = "gridwise:onboarded:v1";

type Direction = 1 | -1;

const slideVariants: Variants = {
  enter: (direction: Direction) => ({ x: direction === 1 ? "100%" : "-100%" }),
  center: { x: "0%" },
  exit: (direction: Direction) => ({ x: direction === 1 ? "-100%" : "100%" }),
};

export function Onboarding({ onDone }: { onDone: () => void }) {
  const mobileStandalone = useStandaloneMobileMode();
  const reduceMotion = useReducedMotion();
  const navigate = useNavigate();
  const { profile, saveDisplayName } = useAuth();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<Direction>(1);
  const advancing = useRef(false);
  const transitionLock = useRef(false);
  const [savingName, setSavingName] = useState(false);
  const [name, setName] = useState(profile?.displayName ?? "");
  const [adding, setAdding] = useState(false);
  const [closingDialog, setClosingDialog] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const [checkin, setCheckin] = useState<WorkspaceEntry | null>(null);
  const [scanMode, setScanMode] = useState(false);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  function closeMobileAppliance() {
    if (reduceMotion) {
      setAdding(false);
      return;
    }
    if (closeTimer.current !== undefined) return;
    setClosingDialog(true);
    closeTimer.current = window.setTimeout(() => {
      setAdding(false);
      setClosingDialog(false);
      closeTimer.current = undefined;
    }, 250);
  }

  function finish() {
    try {
      window.localStorage.setItem(COMPLETION_KEY, "yes");
    } catch {
      /* Storage may be unavailable. */
    }
    onDone();
    void navigate({ to: "/consumer", replace: true });
  }

  function goToStep(nextStep: number) {
    const boundedStep = Math.max(0, Math.min(3, nextStep));
    if (boundedStep === step || (mobileStandalone && transitionLock.current)) return;
    if (mobileStandalone) {
      transitionLock.current = true;
      window.setTimeout(
        () => {
          transitionLock.current = false;
        },
        reduceMotion ? 0 : 260,
      );
    }
    setDirection(boundedStep > step ? 1 : -1);
    setStep(boundedStep);
  }

  async function next() {
    if (advancing.current) return;
    advancing.current = true;
    try {
      if (step === 1 && name.trim()) {
        setSavingName(true);
        try {
          await saveDisplayName(name);
        } catch {
          /* Keep onboarding usable if storage is blocked. */
        }
      }
      if (step === 3) finish();
      else goToStep(step + 1);
    } finally {
      setSavingName(false);
      advancing.current = false;
    }
  }

  if (mobileStandalone) {
    const Icon = step === 0 ? Zap : step === 1 ? LayoutDashboard : Camera;
    return (
      <main
        className="consumer-theme mobile-consumer-onboarding"
        data-dialog-closing={closingDialog || undefined}
        style={{
          paddingTop: "env(safe-area-inset-top)",
          paddingBottom: "env(safe-area-inset-bottom)",
          overflow: "hidden",
        }}
      >
        <div
          className="onboarding-mobile-inner"
          style={{
            transform: adding && !closingDialog ? "translateX(-100%)" : "translateX(0)",
            transition: reduceMotion ? "none" : "transform 250ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          inert={adding || undefined}
        >
          <header className="onboarding-mobile-header">
            {step === 0 ? (
              <strong>GridWise</strong>
            ) : (
              <button type="button" disabled={savingName} onClick={() => goToStep(step - 1)}>
                {step === 3 ? "Cancel" : "Back"}
              </button>
            )}
            {step < 3 && (
              <button type="button" disabled={savingName} onClick={finish}>
                Skip
              </button>
            )}
            {step < 3 && (
              <div
                className="onboarding-progress"
                role="progressbar"
                aria-label="Onboarding progress"
                aria-valuemin={1}
                aria-valuemax={4}
                aria-valuenow={step + 1}
              >
                {steps.map((label, i) => (
                  <span key={label} className={i <= step ? "complete" : ""} />
                ))}
              </div>
            )}
          </header>
          <div
            className="onboarding-mobile-scroll-wrap"
            style={{
              position: "relative",
              flex: "1 1 0%",
              minHeight: 0,
              overflow: "hidden",
            }}
          >
            <AnimatePresence initial={false} custom={direction} mode="sync">
              <motion.section
                key={step}
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: reduceMotion ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: "absolute",
                  inset: 0,
                  overflowY: "auto",
                  overscrollBehavior: "contain",
                  willChange: "transform",
                }}
                aria-label={steps[step]}
              >
                <div
                  className="onboarding-mobile-content"
                  style={{ minHeight: "100%", boxSizing: "border-box" }}
                >
                  {step < 3 ? (
                    <>
                      <div className="onboarding-icon">
                        <Icon size={24} />
                      </div>
                      <h1 id="onboarding-title">
                        {step === 0
                          ? "Know what your home uses."
                          : step === 1
                            ? "What should we call you?"
                            : "Add your first appliance."}
                      </h1>
                      <p>
                        {step === 0
                          ? "See your energy, its estimated cost, and what you can do next."
                          : step === 1
                            ? "Optional. It stays on this device."
                            : "Scan its rating label, or type the details yourself."}
                      </p>
                      {step === 1 && (
                        <label className="onboarding-field">
                          Your name
                          <input
                            type="text"
                            autoComplete="given-name"
                            style={{ fontSize: "16px" }}
                            value={name}
                            maxLength={80}
                            onChange={(event) => setName(event.target.value)}
                            placeholder="Alex"
                          />
                        </label>
                      )}
                      {step === 2 && (
                        <Button
                          variant="outline"
                          className="onboarding-manual"
                          onClick={() => {
                            setScanMode(false);
                            setAdding(true);
                          }}
                        >
                          Enter manually
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      <small>Three quick details</small>
                      <h1 id="onboarding-title">You’re all set.</h1>
                      <p>
                        Your estimate gets better as you add appliances and how often you use them.
                      </p>
                    </>
                  )}
                </div>
              </motion.section>
            </AnimatePresence>
          </div>
          <footer className="onboarding-mobile-footer">
            <Button
              type="button"
              disabled={savingName}
              onClick={() => {
                if (step === 2) {
                  setScanMode(true);
                  setAdding(true);
                } else void next();
              }}
            >
              {step === 0
                ? "Get started"
                : step === 1
                  ? "Continue"
                  : step === 2
                    ? "Scan a label"
                    : "Go to GridWise"}
            </Button>
          </footer>
        </div>
        <style>{`
          @keyframes gridwise-onboarding-dialog-in {
            from { translate: 100vw 0; }
            to { translate: 0 0; }
          }
          @keyframes gridwise-onboarding-dialog-out {
            from { translate: 0 0; }
            to { translate: 100vw 0; }
          }
          body:has(.mobile-consumer-onboarding) [role="dialog"].consumer-theme[data-state="open"] {
            animation: gridwise-onboarding-dialog-in 250ms cubic-bezier(0.22, 1, 0.36, 1) !important;
          }
          body:has(.mobile-consumer-onboarding[data-dialog-closing]) [role="dialog"].consumer-theme[data-state="open"] {
            animation: gridwise-onboarding-dialog-out 250ms cubic-bezier(0.22, 1, 0.36, 1) !important;
          }
          @media (prefers-reduced-motion: reduce) {
            body:has(.mobile-consumer-onboarding) [role="dialog"].consumer-theme {
              animation: none !important;
            }
          }
        `}</style>
        {adding && (
          <EntryDialog
            kind="appliance"
            initialFields={scanMode ? { _openScan: "true" } : {}}
            onClose={closeMobileAppliance}
            onSaved={(entry) => {
              setAdding(false);
              setCheckin(entry);
              goToStep(3);
            }}
          />
        )}
        {checkin && (
          <ApplianceUsageCheckin
            appliance={checkin}
            onClose={() => setCheckin(null)}
            onSaved={(entry) => setCheckin(entry)}
          />
        )}
      </main>
    );
  }

  return (
    <main
      className={`consumer-theme min-h-[100dvh] bg-background text-foreground flex items-center justify-center px-5 py-6${mobileStandalone ? " mobile-consumer-onboarding" : ""}`}
      style={{
        paddingTop: "max(1.5rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
      }}
    >
      <section
        className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-9"
        aria-labelledby="onboarding-title"
      >
        <div className="mb-8 flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-2 font-semibold">
            <Zap size={18} /> GridWise
          </span>
          <span className="text-sm text-muted-foreground">
            {step + 1} of {steps.length}
          </span>
        </div>
        <div
          className="mb-8 flex gap-2"
          role="progressbar"
          aria-label="Onboarding progress"
          aria-valuemin={1}
          aria-valuemax={4}
          aria-valuenow={step + 1}
        >
          {steps.map((label, index) => (
            <span
              key={label}
              className={`h-1.5 flex-1 rounded-full ${index <= step ? "bg-primary" : "bg-muted"}`}
            />
          ))}
        </div>
        {step === 0 && (
          <>
            <h1 id="onboarding-title" className="text-3xl font-bold">
              {mobileStandalone ? "Know what your home uses" : "Welcome to GridWise"}
            </h1>
            <p className="mt-3 text-muted-foreground">
              {mobileStandalone
                ? "See your energy, its estimated cost, and what you can do next."
                : "Understand your household’s energy use and make informed choices."}
            </p>
          </>
        )}
        {step === 1 && (
          <>
            <h1 id="onboarding-title" className="text-3xl font-bold">
              What should we call you?
            </h1>
            <p className="mt-3 text-muted-foreground">
              Your name is optional and stays in this browser.
            </p>
            <input
              autoFocus
              className="mt-6 min-h-11 w-full rounded-md border border-input bg-background px-3"
              value={name}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              placeholder="Your name (optional)"
            />
          </>
        )}
        {step === 2 && mobileStandalone && (
          <>
            <h1 id="onboarding-title" className="text-3xl font-bold">
              Add your first appliance.
            </h1>
            <p className="mt-3 text-muted-foreground">
              Scan its rating label, or type the details yourself.
            </p>
            <div className="mt-6 grid gap-3">
              <Button className="min-h-11" onClick={() => setAdding(true)}>
                Enter manually
              </Button>
              <Button variant="outline" className="min-h-11" onClick={() => setAdding(true)}>
                Scan a label
              </Button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              You can skip this and add one later.
            </p>
          </>
        )}
        {step === 2 && !mobileStandalone && (
          <>
            <h1 id="onboarding-title" className="text-3xl font-bold">
              Add your first appliance
            </h1>
            <p className="mt-3 text-muted-foreground">
              Start a household list and check in on how often you use it.
            </p>
            <Button className="mt-6 min-h-11" onClick={() => setAdding(true)}>
              Add an appliance
            </Button>
            <p className="mt-3 text-sm text-muted-foreground">
              You can skip this and add one later.
            </p>
          </>
        )}
        {step === 3 && (
          <>
            <h1 id="onboarding-title" className="text-3xl font-bold">
              {mobileStandalone ? "You’re all set." : "You’re all set"}
            </h1>
            <p className="mt-3 text-muted-foreground">
              {mobileStandalone
                ? "Your estimate gets better as you add appliances and how often you use them."
                : "Your consumer workspace is ready whenever you are."}
            </p>
          </>
        )}
        <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="outline"
            className="min-h-11"
            disabled={step === 0}
            onClick={() => goToStep(step - 1)}
          >
            <ArrowLeft size={16} /> Back
          </Button>
          {step < 3 && (
            <button
              className="min-h-11 px-3 text-sm text-muted-foreground underline-offset-4 hover:underline"
              onClick={finish}
            >
              Skip
            </button>
          )}
          <Button className="min-h-11" onClick={() => void next()}>
            {step === 3 ? "Go to GridWise" : "Continue"}
            <ArrowRight size={16} />
          </Button>
        </div>
      </section>
      {adding && (
        <EntryDialog
          kind="appliance"
          onClose={() => setAdding(false)}
          onSaved={(entry) => {
            setAdding(false);
            setCheckin(entry);
          }}
        />
      )}
      {checkin && (
        <ApplianceUsageCheckin
          appliance={checkin}
          onClose={() => setCheckin(null)}
          onSaved={(entry) => setCheckin(entry)}
        />
      )}
    </main>
  );
}

export { COMPLETION_KEY as ONBOARDING_COMPLETION_KEY };
