import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  Cpu,
  House,
  Leaf,
  Network,
} from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Footer, SiteHeader } from "./shared";
import cityAsset from "@/assets/gridwise-city.png.asset.json";
export function Landing() {
  return (
    <main className="landing">
      <SiteHeader />
      <section className="hero-section">
        <img
          className="hero-image"
          src={cityAsset.url}
          alt="A digital city with illuminated power lines connecting its electrical infrastructure"
        />
        <motion.div
          className="hero-content"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
        >
          <h1 className="hero-title">
            Understand your energy.
            <br />
            Engineer a <em>smarter grid.</em>
          </h1>
          <p className="hero-copy">
            Track electricity use at home, or explore how power moves through a city.
            GridWise brings both into view.
          </p>
          <div className="hero-actions">
            <Button variant="hero" asChild>
              <Link to="/consumer">
                <House />
                Consumer Energy <ArrowRight />
              </Link>
            </Button>
            <Button variant="heroOutline" asChild>
              <Link to="/engineer">
                <Network />
                Grid Engineering <ArrowRight />
              </Link>
            </Button>
          </div>
        </motion.div>
        <div className="hero-caption">
          <span className="text-primary">NEWHAVEN CITY · DIGITAL TWIN</span>
          <br />
          230 kV TRANSMISSION NETWORK
          <br />
          FICTIONAL NETWORK · NH-01
        </div>
      </section>
      <section className="signal-strip">
        <div>
          <div className="eyebrow mb-2">GridWise</div>
          <strong>
            Energy at home.
            <br />
            Power across a city.
          </strong>
        </div>
        <div>
          <strong>Household usage</strong>
          <span>APPLIANCES, BILLS & SAVINGS</span>
        </div>
        <div>
          <strong>City networks</strong>
          <span>GENERATION & DISTRIBUTION</span>
        </div>
        <div>
          <strong>Grid scenarios</strong>
          <span>LOAD, OUTAGES & RENEWABLES</span>
        </div>
      </section>
      <section className="audience-section">
        <div className="section-heading">
          <div>
            <h2>For homeowners and engineers.</h2>
          </div>
          <p>
            Start with your household,
            <br />
            or take a look at the grid.
          </p>
        </div>
        <div className="audience-grid">
          <article className="audience-card">
            <div className="card-top">
              <House className="text-primary" size={27} />
              <span className="card-number">CONSUMER ENERGY</span>
            </div>
            <h3>Understand your electricity bill.</h3>
            <p>
              See which appliances use the most electricity, compare monthly consumption,
              and find practical ways to spend less.
            </p>
            <div className="feature-tags">
              <span>
                <Check size={12} />
                Usage insights
              </span>
              <span>
                <Check size={12} />
                Appliance scanning
              </span>
              <span>
                <Check size={12} />
                Savings opportunities
              </span>
            </div>
            <Button asChild variant="link" className="px-0">
              <Link to="/consumer">
                Explore Consumer Energy <ArrowRight />
              </Link>
            </Button>
            <div className="mini-chart" aria-label="Illustrative household consumption chart">
              {[35, 48, 40, 62, 52, 70, 55, 38, 57, 46, 64, 48, 35, 50, 42, 30, 40, 32].map(
                (h, i) => (
                  <i key={i} style={{ height: `${h}px` }} />
                ),
              )}
            </div>
          </article>
          <article className="audience-card">
            <div className="card-top">
              <Network className="text-primary" size={27} />
              <span className="card-number">GRID ENGINEERING</span>
            </div>
            <h3>Explore a city’s power network.</h3>
            <p>
              Follow connections between generation, substations, and districts.
              Inspect assets and compare sample responses to changing demand.
            </p>
            <div className="feature-tags">
              <span>
                <Check size={12} />
                Network visualization
              </span>
              <span>
                <Check size={12} />
                Power flow
              </span>
              <span>
                <Check size={12} />
                Scenario testing
              </span>
            </div>
            <Button asChild variant="link" className="px-0">
              <Link to="/engineer">
                Open Grid Engineering <ArrowRight />
              </Link>
            </Button>
            <svg
              viewBox="0 0 500 80"
              className="w-full h-[75px] mt-6"
              aria-label="Illustrative power network"
            >
              <g stroke="var(--primary)" fill="none" opacity=".4">
                <path d="M10 45H80L130 15H240L290 55H390L440 25H495M80 45L135 70H220L290 55M240 15L345 15L390 55" />
              </g>
              {[
                [10, 45],
                [80, 45],
                [130, 15],
                [135, 70],
                [220, 70],
                [240, 15],
                [290, 55],
                [345, 15],
                [390, 55],
                [440, 25],
                [495, 25],
              ].map(([x, y], i) => (
                <g key={i}>
                  <circle cx={x} cy={y} r="8" fill="var(--hero)" stroke="var(--hero-line)" />
                  <circle cx={x} cy={y} r="3" fill="var(--primary)" />
                </g>
              ))}
            </svg>
          </article>
        </div>
      </section>
      <Footer />
    </main>
  );
}
export function About() {
  return (
    <main className="landing">
      <SiteHeader />
      <section className="about-content">
        <div className="eyebrow">The GridWise perspective</div>
        <h1>A smarter energy future starts with understanding.</h1>
        <p>
          Electricity connects everything. Yet the systems that power our homes and cities often
          remain out of sight. GridWise brings those systems into focus — from the appliance in your
          kitchen to the substation across town.
        </p>
        <div className="audience-grid mt-12">
          <article className="audience-card">
            <Leaf className="text-primary" size={28} />
            <h3>Clarity for every household.</h3>
            <p>
              Approachable energy insights make everyday consumption visible, helping homeowners
              explore meaningful ways to use less.
            </p>
            <Button asChild variant="link" className="px-0 mt-4">
              <Link to="/consumer">
                See your energy differently <ArrowRight />
              </Link>
            </Button>
          </article>
          <article className="audience-card">
            <Cpu className="text-primary" size={28} />
            <h3>Perspective for every engineer.</h3>
            <p>
              Connected network views and scenario exploration support a deeper understanding of the
              infrastructure behind our cities.
            </p>
            <Button asChild variant="link" className="px-0 mt-4">
              <Link to="/engineer">
                Explore the city network <ArrowRight />
              </Link>
            </Button>
          </article>
        </div>
        <div className="border-t border-hero-line mt-12 pt-8 text-hero-muted text-xs leading-7">
          <span className="eyebrow mb-3">Demonstration edition</span>GridWise is a frontend
          prototype. All households, city networks, electrical metrics, and scenario results are
          fictional. No electrical calculations, appliance recognition, or live grid analysis are
          performed.
        </div>
      </section>
      <Footer />
    </main>
  );
}
