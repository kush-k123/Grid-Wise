import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ExternalLink, Play, Wrench } from "lucide-react";
import { SiteHeader, pageHead } from "@/components/gridwise/shared";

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
      <SiteHeader showHomeEnergy={false} />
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
            <a
              className="inline-flex items-center gap-2 font-medium text-primary hover:underline"
              href="https://www.youtube.com/watch?v=Mx-znC5N5pc"
              target="_blank"
              rel="noreferrer"
            >
              Watch the demo <ExternalLink size={14} />
            </a>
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
                Search for a city, inspect available mapped buildings and electrical features, edit
                network records, and view user-authored scenarios and illustrative connections.
                Public map coverage can be incomplete; this is not a live grid model.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="methods-title">
          <div className="eyebrow">
            <Wrench size={14} /> Implementation and methods
          </div>
          <h2 id="methods-title" className="mt-3 text-xl font-semibold">
            Methods and tools
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <section className="rounded-lg border border-[var(--hero-line)] p-5">
              <h3 className="font-semibold">Hosting</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--hero-muted)]">
                Lovable is where GridWise’s foundation was built and where it was originally hosted.
                The project now runs on Vercel and is connected to GitHub for automatic deployments,
                supporting continued custom development and flexible releases. ChatGPT/Gemini/Claude
                AI are used as as fundamental part of the development process.
              </p>
            </section>
            <section className="rounded-lg border border-[var(--hero-line)] p-5">
              <h3 className="font-semibold">Application</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--hero-muted)]">
                GridWise is built with React 19 and TypeScript on TanStack Start and TanStack Router. Vite handles the build, Tailwind CSS handles styling, and Framer Motion powers interface animations
              </p>
            </section>
            <section className="rounded-lg border border-[var(--hero-line)] p-5">
              <h3 className="font-semibold">AI features</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--hero-muted)]">
                Appliance photo recognition and savings suggestions are powered by Gemini 3.5 flash lite
                and Gemma 4 via Cloudflare Workers, respectively. ChatGPT, Gemini, and Claude are
                used for development support and code generation. AI suggestions are checked for
                structure, safety, and relevance.
              </p>
            </section>
            <section className="rounded-lg border border-[var(--hero-line)] p-5">
              <h3 className="font-semibold">Data and visualization</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--hero-muted)]">
                ENERGY STAR public product catalogs support model lookups. OpenStreetMap supplies
                mapped city features; Open-Meteo provides city search and weather context.
              </p>
            </section>
            <section className="rounded-lg border border-[var(--hero-line)] p-5 sm:col-span-2">
              <h3 className="font-semibold">Methods and limits</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--hero-muted)]">
                When rated power and a usage pattern are available, monthly energy is estimated from
                watts, hours per use, and uses per month; it is not a meter reading. AI suggestions
                are checked for structure, safety, and relevance. Grid checks validate data and
                geometry, while engineering network paths are illustrative and do not represent live
                electrical flow or calculated simulation results.
              </p>
              <p className="mt-2 text-sm leading-6 text-[var(--hero-muted)]">
                Map coverage may be incomplete; mapped geometry and estimated building details do
                not verify utility service, infrastructure completeness, or a property’s provider.
              </p>
            </section>
          </div>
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
    </main>
  );
}
