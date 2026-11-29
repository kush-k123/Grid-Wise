import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ExternalLink, Play, Wrench } from "lucide-react";
import { Footer, SiteHeader, pageHead } from "@/components/gridwise/shared";

export const Route = createFileRoute("/judges")({
  head: () =>
    pageHead(
      "For Judges — GridWise",
      "A concise overview of GridWise, its implemented features, data sources, and methods.",
    ),
  component: JudgesPage,
});

function JudgesPage() {
  return (
    <main className="landing min-h-screen">
      <SiteHeader />
      <article className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="eyebrow">Project overview</div>
        <h1 className="mt-4 text-4xl font-semibold leading-tight sm:text-5xl">For Judges</h1>
        <p className="mt-5 max-w-3xl text-base leading-7 text-[var(--hero-muted)]">
          GridWise brings household electricity use and city power infrastructure into one
          interactive website. People can organize appliance usage and explore energy insights; the
          engineering workspace displays mapped infrastructure and clearly labeled illustrative
          network views.
        </p>

        <section className="mt-10" aria-labelledby="demo-title">
          <h2 id="demo-title" className="text-xl font-semibold">
            Demo video
          </h2>
          <div className="mt-4 flex min-h-52 flex-col items-center justify-center rounded-lg border border-[var(--hero-line)] bg-[color-mix(in_oklch,var(--hero)_94%,var(--primary))] p-6 text-center sm:min-h-72">
            <Play aria-hidden="true" className="mb-3 text-primary" size={30} />
            <p className="font-medium">Video coming soon</p>
            <p className="mt-2 max-w-md text-sm leading-6 text-[var(--hero-muted)]">
              No demo video or video URL is included in the project files yet.
            </p>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="features-title">
          <h2 id="features-title" className="text-xl font-semibold">
            What GridWise does
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-[var(--hero-line)] p-5">
              <h3 className="font-semibold">Household energy</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--hero-muted)]">
                Appliance records, usage breakdowns and history, savings suggestions, goals, and
                optional photo-based appliance identification with editable suggestions.
              </p>
            </div>
            <div className="rounded-lg border border-[var(--hero-line)] p-5">
              <h3 className="font-semibold">City and grid exploration</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--hero-muted)]">
                Search for a city, inspect available mapped buildings and electrical features in 2D
                or 3D, edit network records, and view user-authored scenarios and illustrative
                connections. Public map coverage can be incomplete; this is not a live grid model.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="methods-title">
          <div className="eyebrow">
            <Wrench size={14} /> Implementation and methods
          </div>
          <h2 id="methods-title" className="mt-3 text-xl font-semibold">
            Tools used in this project
          </h2>
          <ul className="mt-4 grid gap-3 text-sm leading-6 text-[var(--hero-muted)] sm:grid-cols-2">
            <li>
              <strong className="text-[var(--hero-foreground)]">Application:</strong> React,
              TypeScript, TanStack Start and Router, and Tailwind CSS.
            </li>
            <li>
              <strong className="text-[var(--hero-foreground)]">Visuals:</strong> Three.js with
              React Three Fiber for 3D scenes; Framer Motion for interface motion.
            </li>
            <li>
              <strong className="text-[var(--hero-foreground)]">Public context:</strong> Open-Meteo
              geocoding and forecast, plus OpenStreetMap features through validated, read-only
              server requests.
            </li>
            <li>
              <strong className="text-[var(--hero-foreground)]">Appliance references:</strong>{" "}
              ENERGY STAR catalog lookups; photo identification uses the Lovable AI Gateway when
              configured.
            </li>
            <li>
              <strong className="text-[var(--hero-foreground)]">Checks:</strong> Pure data and
              geometry validation for map selections. It does not solve electrical flow or predict
              capacity.
            </li>
            <li>
              <strong className="text-[var(--hero-foreground)]">Scenario views:</strong>{" "}
              User-authored configurations with predetermined illustrative display data, not
              calculated simulation results.
            </li>
          </ul>
          <p className="mt-4 text-xs leading-5 text-[var(--hero-muted)]">
            City geometry, estimated heights, and conceptual connection paths are presented as
            visual context. They do not verify a property's utility provider, live power flow, or
            infrastructure completeness.
          </p>
        </section>

        <div className="mt-10 flex flex-wrap gap-5 text-sm">
          <Link
            className="inline-flex items-center gap-2 text-primary hover:underline"
            to="/consumer"
          >
            Explore household features <ArrowRight size={15} />
          </Link>
          <Link
            className="inline-flex items-center gap-2 text-primary hover:underline"
            to="/engineer"
          >
            Explore grid workspace <ArrowRight size={15} />
          </Link>
          <a
            className="inline-flex items-center gap-2 text-primary hover:underline"
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            OpenStreetMap credits <ExternalLink size={14} />
          </a>
        </div>
      </article>
      <Footer />
    </main>
  );
}
