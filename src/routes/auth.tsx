import { useEffect, useState, type FormEvent } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArrowLeft, LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/gridwise/auth-store";
import { useConsumerTheme } from "@/components/gridwise/consumer-theme";
import { Brand, pageHead } from "@/components/gridwise/shared";
import { safeConsumerDestination } from "@/lib/auth-destination";

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
  }),
  head: () =>
    pageHead("Sign in", "Sign in or create a GridWise account to sync appliances across devices."),
  component: AuthPage,
});

function AuthPage() {
  const { redirect } = Route.useSearch();
  const destination = safeConsumerDestination(redirect);
  const navigate = useNavigate();
  const { user, loading, signInWithPassword, signInWithGoogle, signUp } = useAuth();
  const consumerTheme = useConsumerTheme();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [confirmationMessage, setConfirmationMessage] = useState("");

  useEffect(() => {
    if (!loading && user) {
      void navigate({ to: destination, replace: true });
    }
  }, [loading, user, navigate, destination]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage("");
    setConfirmationMessage("");
    setSubmitting(true);

    try {
      if (mode === "signin") {
        await signInWithPassword(email, password);
        toast.success("Signed in");
        void navigate({ to: destination, replace: true });
      } else {
        if (password !== confirmPassword) {
          setErrorMessage("Passwords do not match.");
          setSubmitting(false);
          return;
        }
        const result = await signUp(email, password, displayName);
        if (result.needsEmailConfirmation) {
          setConfirmationMessage(
            "Check your email to confirm your account, then sign in here to start syncing.",
          );
          setMode("signin");
          setPassword("");
          setConfirmPassword("");
        } else {
          toast.success("Account created");
          void navigate({ to: destination, replace: true });
        }
      }
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : mode === "signin"
            ? "Could not sign in. Check your email and password."
            : "Could not create your account. Try again.";
      setErrorMessage(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setErrorMessage("");
    setConfirmationMessage("");
    setGooglePending(true);

    try {
      await signInWithGoogle(destination);
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Could not start Google sign-in. Try again.";
      setErrorMessage(message);
    } finally {
      setGooglePending(false);
    }
  }

  return (
    <main
      className={`${consumerTheme.dialogClassName} min-h-screen flex flex-col items-center justify-center px-4 py-12 bg-background text-foreground`}
    >
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Brand />
          <Link
            to={destination}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            Back to workspace
          </Link>
        </div>

        <section className="panel space-y-5 p-6">
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight">
              {mode === "signin" ? "Sign in to GridWise" : "Create your account"}
            </h1>
            <p className="text-xs text-muted-foreground leading-5">
              {mode === "signin"
                ? "Sync your profile and appliances across devices."
                : "Create an account to save your profile and appliances across devices."}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 gap-1 rounded-md border border-border p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              onClick={() => {
                setMode("signin");
                setConfirmPassword("");
                setErrorMessage("");
                setConfirmationMessage("");
              }}
              className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === "signin"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              onClick={() => {
                setMode("signup");
                setConfirmPassword("");
                setErrorMessage("");
                setConfirmationMessage("");
              }}
              className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === "signup"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Create account
            </button>
          </div>

          {confirmationMessage && (
            <div
              role="status"
              className="rounded-md border border-border bg-muted/40 px-3 py-2.5 text-xs leading-5"
            >
              {confirmationMessage}
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-md border border-destructive px-3 py-2.5 text-xs text-destructive leading-5"
            >
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <label htmlFor="auth-display-name" className="block text-xs">
                Display name (optional)
                <input
                  id="auth-display-name"
                  type="text"
                  className="w-full mt-2"
                  maxLength={80}
                  autoComplete="name"
                  placeholder="How you want to be identified"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                />
              </label>
            )}

            <label htmlFor="auth-email" className="block text-xs">
              Email
              <input
                id="auth-email"
                type="email"
                className="w-full mt-2"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>

            <label htmlFor="auth-password" className="block text-xs">
              Password
              <input
                id="auth-password"
                type="password"
                className="w-full mt-2"
                required
                minLength={mode === "signup" ? 6 : undefined}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                placeholder={mode === "signup" ? "At least 6 characters" : "Enter your password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>

            {mode === "signup" && (
              <label htmlFor="auth-confirm-password" className="block text-xs">
                Confirm password
                <input
                  id="auth-confirm-password"
                  type="password"
                  className="w-full mt-2"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </label>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={submitting || googlePending || loading}
            >
              {mode === "signin" ? <LogIn /> : <UserPlus />}
              {submitting
                ? mode === "signin"
                  ? "Signing in…"
                  : "Creating account…"
                : mode === "signin"
                  ? "Sign in"
                  : "Create account"}
            </Button>
          </form>

          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <div className="h-px flex-1 bg-border" />
            <span>or</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={submitting || googlePending || loading}
            onClick={() => void handleGoogleSignIn()}
          >
            {googlePending ? "Redirecting to Google…" : "Continue with Google"}
          </Button>

          <p className="text-xs text-muted-foreground leading-5 border-t border-border pt-4">
            Prefer to stay local?{" "}
            <Link to={destination} className="underline underline-offset-4 hover:text-foreground">
              Continue without an account
            </Link>
            . Appliances added in guest mode stay in this browser and can be imported after you sign
            in.
          </p>
        </section>
      </div>
    </main>
  );
}
