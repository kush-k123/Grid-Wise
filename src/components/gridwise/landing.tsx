import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { ArrowRight, ChevronDown, Download } from "lucide-react";
import { Brand } from "./shared";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const workspaces = [
  {
    key: "consumer",
    index: "01",
    context: "For the home",
    titleLines: ["Consumer", "Energy"],
    description:
      "Monitor household electricity use, identify savings opportunities, and make smarter energy decisions.",
    cta: "Explore Consumer",
    to: "/consumer" as const,
  },
  {
    key: "engineering",
    index: "02",
    context: "For the grid",
    titleLines: ["Grid", "Engineering"],
    description:
      "Explore electrical networks, simulate grid scenarios, and investigate power distribution.",
    cta: "Explore Engineering",
    to: "/engineer" as const,
  },
] as const;

const benefits = [
  {
    title: "See the Bigger Picture",
    description: "Make complicated energy information understandable.",
  },
  {
    title: "Make Informed Decisions",
    description: "Use meaningful insights to improve decisions.",
  },
  {
    title: "Explore What's Possible",
    description: "Move from household insights to advanced grid exploration.",
  },
] as const;

/** Top bar shared by the home and For Judges pages. `base` points section links at the home page. */
export function LandingNav({ base = "" }: { base?: string }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`gw-nav-shell${scrolled ? " is-scrolled" : ""}`}>
      <nav className="gw-nav" aria-label="Landing navigation">
        <Brand />
        <div className="gw-nav-links">
          <a className="gw-nav-link gw-nav-link-secondary" href={`${base}#about`}>
            About
          </a>
          <a className="gw-nav-link gw-nav-link-secondary" href={`${base}#how-it-works`}>
            How It Works
          </a>
          <a className="gw-nav-link" href={`${base}#install`}>
            Install
          </a>
          <Link className="gw-nav-link gw-nav-signin" to="/judges">
            For Judges
          </Link>
        </div>
      </nav>
    </header>
  );
}

export function Landing() {
  const [installPinned, setInstallPinned] = useState(false);
  const [installHovered, setInstallHovered] = useState(false);
  const [installHoverSuppressed, setInstallHoverSuppressed] = useState(false);
  const reduceMotion = useReducedMotion() ?? false;

  const installOpen = installPinned || (installHovered && !installHoverSuppressed);

  const fadeUpItem: Variants = {
    hidden: { opacity: reduceMotion ? 1 : 0, y: reduceMotion ? 0 : 12 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: reduceMotion ? 0 : 0.55, ease: EASE },
    },
  };

  const cardContainer: Variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: reduceMotion ? 0 : 0.1,
        delayChildren: reduceMotion ? 0 : 0.08,
      },
    },
  };

  const benefitContainer: Variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: reduceMotion ? 0 : 0.1,
        delayChildren: reduceMotion ? 0 : 0.06,
      },
    },
  };

  const closeInstall = () => {
    setInstallPinned(false);
    setInstallHoverSuppressed(true);
  };

  const toggleInstall = () => {
    if (installOpen) {
      closeInstall();
      return;
    }
    setInstallPinned(true);
    setInstallHoverSuppressed(false);
  };

  return (
    <main className="gw-landing">
      <LandingNav />

      <section className="gw-hero" aria-labelledby="gw-hero-title">
        <div className="gw-container gw-hero-layout">
          <motion.div
            className="gw-hero-lead"
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.6, ease: EASE }}
          >
            <p className="gw-eyebrow">Energy intelligence</p>
            <h1 id="gw-hero-title">
              Energy, understood <span className="gw-hero-line">from every angle.</span>
            </h1>
          </motion.div>
          <motion.p
            className="gw-hero-copy"
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: reduceMotion ? 0 : 0.6,
              delay: reduceMotion ? 0 : 0.08,
              ease: EASE,
            }}
          >
            From household electricity use to city-scale power grids, GridWise brings the whole
            picture into focus.
          </motion.p>
        </div>
      </section>

      <section id="about" className="gw-workspaces" aria-label="Choose a GridWise workspace">
        <div className="gw-container">
          <h2 className="gw-sr-only">Choose your GridWise experience</h2>
          <motion.div
            className="gw-workspace-stage"
            variants={cardContainer}
            initial="hidden"
            animate="visible"
          >
            {workspaces.map((workspace) => (
              <motion.div key={workspace.key} className="gw-workspace-item" variants={fadeUpItem}>
                <Link
                  to={workspace.to}
                  className={`gw-workspace-card gw-workspace-card--${workspace.key}`}
                >
                  <span className="gw-workspace-meta">
                    <span className="gw-workspace-number">{workspace.index}</span>
                    <span className="gw-workspace-context">{workspace.context}</span>
                  </span>
                  <span className="gw-workspace-title">
                    {workspace.titleLines[0]}
                    <br />
                    {workspace.titleLines[1]}
                  </span>
                  <span className="gw-workspace-description">{workspace.description}</span>
                  <span className="gw-workspace-cta">
                    {workspace.cta}
                    <ArrowRight size={17} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      <section id="how-it-works" className="gw-benefits" aria-labelledby="gw-benefits-title">
        <div className="gw-container gw-benefits-layout">
          <motion.div
            className="gw-benefits-lead"
            variants={fadeUpItem}
            initial={reduceMotion ? false : "hidden"}
            whileInView="visible"
            viewport={{ once: true, amount: 0.4 }}
          >
            <p className="gw-eyebrow">How it works</p>
            <h2 id="gw-benefits-title">Clarity, from the outlet to the grid.</h2>
            <p className="gw-benefits-copy">
              From everyday decisions at home to the systems that power a city.
            </p>
          </motion.div>
          <motion.div
            className="gw-benefit-list"
            variants={benefitContainer}
            initial={reduceMotion ? false : "hidden"}
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
          >
            {benefits.map((benefit, index) => (
              <motion.article key={benefit.title} className="gw-benefit" variants={fadeUpItem}>
                <span className="gw-benefit-number">{String(index + 1).padStart(2, "0")}</span>
                <div className="gw-benefit-content">
                  <h3>{benefit.title}</h3>
                  <p>{benefit.description}</p>
                </div>
              </motion.article>
            ))}
          </motion.div>
        </div>
      </section>

      <section className="gw-closing" aria-labelledby="gw-closing-title">
        <motion.div
          className="gw-container gw-closing-layout"
          variants={fadeUpItem}
          initial={reduceMotion ? false : "hidden"}
          whileInView="visible"
          viewport={{ once: true, amount: 0.4 }}
        >
          <h2 id="gw-closing-title">Ready to explore energy differently?</h2>
          <div className="gw-closing-actions">
            <Link to="/consumer" className="gw-closing-link gw-closing-link--consumer">
              <span>Explore Consumer</span>
              <ArrowRight size={17} strokeWidth={1.7} aria-hidden="true" />
            </Link>
            <Link to="/engineer" className="gw-closing-link gw-closing-link--engineering">
              <span>Explore Engineering</span>
              <ArrowRight size={17} strokeWidth={1.7} aria-hidden="true" />
            </Link>
          </div>
        </motion.div>
      </section>

      <motion.section
        id="install"
        className="gw-install-section"
        aria-label="Install GridWise"
        variants={fadeUpItem}
        initial={reduceMotion ? false : "hidden"}
        whileInView="visible"
        viewport={{ once: true, amount: 0.3 }}
      >
        <div className="gw-container">
          <div
            className={`gw-install-panel${installOpen ? " is-open" : ""}`}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") {
                setInstallHovered(true);
                setInstallHoverSuppressed(false);
              }
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") {
                setInstallHovered(false);
                setInstallHoverSuppressed(false);
              }
            }}
            onClick={toggleInstall}
          >
            <div className="gw-install-head">
              <Download
                className="gw-install-icon"
                size={21}
                strokeWidth={1.65}
                aria-hidden="true"
              />
              <div className="gw-install-copy">
                <h2 id="gw-install-title">Take GridWise with you.</h2>
                <p>Add GridWise to your home screen straight from your phone&apos;s browser.</p>
              </div>
              <button
                type="button"
                className="gw-install-toggle"
                aria-expanded={installOpen}
                aria-controls="gw-install-details"
                onKeyDown={(event) => {
                  if (event.key === "Escape" && installOpen) {
                    closeInstall();
                  }
                }}
              >
                <span>{installOpen ? "Hide details" : "Install details"}</span>
                <ChevronDown size={16} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>
            <div
              id="gw-install-details"
              className="gw-install-reveal"
              role="region"
              aria-labelledby="gw-install-title"
              aria-hidden={!installOpen}
            >
              <div className="gw-install-reveal-inner">
                <div className="gw-install-content" onClick={(event) => event.stopPropagation()}>
                  <div className="gw-install-option">
                    <h3>iPhone &amp; iPad</h3>
                    <p>
                      Open GridWise in Safari, tap <strong>Share</strong>, then choose{" "}
                      <strong>Add to Home Screen</strong>.
                    </p>
                  </div>
                  <div className="gw-install-option">
                    <h3>Android</h3>
                    <p>
                      Open GridWise in Chrome, then choose <strong>Install app</strong> or{" "}
                      <strong>Add to Home screen</strong> from the browser menu.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      <footer className="gw-footer">
        <div className="gw-container gw-footer-inner">
          <Brand />
          <nav className="gw-footer-links" aria-label="Footer navigation">
            <Link to="/consumer">Consumer Energy</Link>
            <Link to="/engineer">Grid Engineering</Link>
            <a href="#how-it-works">How It Works</a>
            <a href="#install">Install</a>
            <Link to="/judges">For Judges</Link>
          </nav>
          <p className="gw-footer-copy">© 2026 GridWise</p>
        </div>
      </footer>
    </main>
  );
}
