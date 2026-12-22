import { Link } from "@tanstack/react-router";
import { ArrowRight, House, Network } from "lucide-react";
import { motion } from "framer-motion";
import { SiteHeader } from "./shared";
export function Landing() {
  return (
    <main className="landing">
      <SiteHeader showHomeEnergy={false} />
      <section className="hero-section">
        <motion.div
          className="hero-content"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
        >
          <div className="hero-intro">
            <h1 className="hero-title">
              Understand your energy.
              <br />
              Engineer a <em>smarter grid.</em>
            </h1>
            <p className="hero-copy">
              Track electricity use at home, or explore how power moves through a city. GridWise
              brings both into view.
            </p>
          </div>
          <nav className="hero-options" aria-label="Choose a GridWise workspace">
            <Link className="hero-option" to="/consumer">
              <span className="hero-option-icon">
                <House aria-hidden="true" size={25} />
              </span>
              <span className="hero-option-heading">
                <span>Consumer Energy</span>
                <ArrowRight aria-hidden="true" size={17} />
              </span>
              <span className="hero-option-description">
                Manage household appliances and understand estimated energy use.
              </span>
            </Link>
            <Link className="hero-option" to="/engineer">
              <span className="hero-option-icon">
                <Network aria-hidden="true" size={25} />
              </span>
              <span className="hero-option-heading">
                <span>Grid Engineering</span>
                <ArrowRight aria-hidden="true" size={17} />
              </span>
              <span className="hero-option-description">
                Explore the city grid and its mapped network.
              </span>
            </Link>
          </nav>
        </motion.div>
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
      <section className="install-guide" aria-label="Install GridWise">
        <details>
          <summary>Install GridWise on your phone</summary>
          <div className="install-guide-options">
            <div>
              <h2>iPhone</h2>
              <p>Open GridWise in Safari, tap Share, then choose “Add to Home Screen.”</p>
            </div>
            <div>
              <h2>Android</h2>
              <p>
                Open GridWise in Chrome and choose “Install app” from the install prompt or browser
                menu.
              </p>
            </div>
          </div>
        </details>
      </section>
    </main>
  );
}
