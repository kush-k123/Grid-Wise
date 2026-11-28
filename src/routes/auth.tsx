import { useState } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { Chrome, LockKeyhole } from "lucide-react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Brand, pageHead } from "@/components/gridwise/shared";
import {
  safeConsumerDestination,
  type ConsumerDestination,
} from "@/lib/auth-destination";

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (search): { redirect: ConsumerDestination } => ({
    redirect: safeConsumerDestination(search["redirect"]),
  }),
  beforeLoad: async ({ search }) => {
    const { data } = await supabase.auth.getUser();
    if (data.user) throw redirect({ to: search.redirect });
  },
  head: () =>
    pageHead(
      "Sign in",
      "Sign in to GridWise to keep your appliance inventory and display name with your account.",
    ),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { redirect: destination } = Route.useSearch();
  const [pending, setPending] = useState<"google" | "lovable" | null>(null);
  const [error, setError] = useState("");

  async function signIn(provider: "google" | "lovable") {
    setPending(provider);
    setError("");
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        setError("Sign-in did not complete. Please try again.");
        return;
      }
      if (result.redirected) return;
      await navigate({ to: destination, replace: true });
    } catch {
      setError("Sign-in did not complete. Please try again.");
    } finally {
      setPending(null);
    }
  }

  return (
    <main className="min-h-screen bg-hero text-hero-foreground flex flex-col">
      <header className="site-nav">
        <Brand />
        <Link to="/" className="text-sm text-hero-muted">Back to home</Link>
      </header>
      <div className="flex-1 flex items-center justify-center px-5 py-14">
        <section className="w-full max-w-md rounded-lg border border-border bg-card text-card-foreground p-7 sm:p-9 shadow-[var(--shadow-panel)]">
          <LockKeyhole className="text-success mb-6" size={25} strokeWidth={1.5} />
          <h1 className="text-3xl tracking-tight">Your appliances, wherever you sign in.</h1>
          <p className="text-sm text-muted-foreground leading-7 mt-4">
            Sign in to save your appliance inventory and display name to your account. Timers and usage history remain session-only.
          </p>
          <div className="grid gap-3 mt-8">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full"
              disabled={pending !== null}
              onClick={() => void signIn("google")}
            >
              <Chrome className="h-[18px] w-[18px]" />
              {pending === "google" ? "Connecting…" : "Continue with Google"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full"
              disabled={pending !== null}
              onClick={() => void signIn("lovable")}
            >
              <LovableMark className="h-[18px] w-[18px]" />
              {pending === "lovable" ? "Connecting…" : "Continue with Lovable"}
            </Button>
          </div>
          {error && <p role="alert" className="text-sm text-destructive mt-5">{error}</p>}
          <p className="text-xs text-muted-foreground leading-6 mt-7">
            Only you can view or change the appliances saved to your account.
          </p>
        </section>
      </div>
    </main>
  );
}
