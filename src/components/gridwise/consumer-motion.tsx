import {
  motion,
  useInView,
  useReducedMotion,
  useSpring,
  useTransform,
  type HTMLMotionProps,
  type Transition,
  type Variants,
} from "framer-motion";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";

/**
 * Shared motion language for the Consumer experience.
 *
 * One easing curve, one restrained spring, and one reduced-motion switch keep
 * every surface — cards, charts, dialogs, navigation — feeling like the same
 * product. Components never branch on render; they only read these tokens.
 */

/** Apple-ish ease-out curve matching the landing page (`[0.22, 1, 0.36, 1]`). */
export const CONSUMER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Fast, crisp ease for exits and micro-interactions. */
export const CONSUMER_EASE_IN: [number, number, number, number] = [0.4, 0, 1, 1];

/** Restrained spring for sliding indicators, expansion, and press feedback. */
export const CONSUMER_SPRING: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 34,
  mass: 0.8,
};

export const CONSUMER_SPRING_SOFT: Transition = {
  type: "spring",
  stiffness: 260,
  damping: 30,
  mass: 0.9,
};

export const CONSUMER_DURATION = {
  fast: 0.16,
  base: 0.3,
  slow: 0.55,
} as const;

export function useConsumerMotion() {
  const reduce = useReducedMotion() ?? false;
  return useMemo(
    () => ({
      reduce,
      /** Section/item entrance variants: fade + 10px rise. */
      item: {
        hidden: { opacity: reduce ? 1 : 0, y: reduce ? 0 : 10 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: reduce ? 0 : CONSUMER_DURATION.slow, ease: CONSUMER_EASE },
        },
      } satisfies Variants,
      /** Container that staggers its children once they enter the viewport. */
      stagger: (stagger = 0.06, delay = 0): Variants => ({
        hidden: {},
        visible: {
          transition: {
            staggerChildren: reduce ? 0 : stagger,
            delayChildren: reduce ? 0 : delay,
          },
        },
      }),
      /** Viewport config used for entrances: settle once, slightly early. */
      viewport: { once: true, amount: 0.15 } as const,
      /** Hover lift for cards. */
      cardHover: reduce
        ? undefined
        : {
            y: -2,
            transition: { duration: 0.22, ease: CONSUMER_EASE },
          },
      /** Press feedback for buttons. */
      tap: reduce ? undefined : { scale: 0.97 },
      transition: (duration: number = CONSUMER_DURATION.base, delay = 0): Transition =>
        reduce ? { duration: 0 } : { duration, delay, ease: CONSUMER_EASE },
    }),
    [reduce],
  );
}

/* ------------------------------------------------------------------ */
/* Entrance primitives                                                 */
/* ------------------------------------------------------------------ */

type RevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: "div" | "section" | "article" | "li" | "header" | "span";
};

/**
 * Fades and lifts a section in the first time it scrolls into view.
 * Collapses to a plain element when the user prefers reduced motion.
 */
/** True when the browser supports the IntersectionObserver used for scroll reveals. */
const supportsIntersectionObserver =
  typeof window !== "undefined" && typeof window.IntersectionObserver !== "undefined";

/**
 * Fades and lifts a section in the first time it scrolls into view.
 * Falls back to a mount-based reveal when IntersectionObserver is unavailable
 * (e.g. some test/jsdom environments) so essential content still renders.
 * Collapses to a plain element when the user prefers reduced motion.
 */
export function ConsumerReveal({
  children,
  className,
  delay = 0,
  as = "div",
  ...rest
}: RevealProps & Omit<HTMLMotionProps<"div">, "children" | "variants">) {
  const { reduce, item } = useConsumerMotion();
  const Comp = motion[as] as typeof motion.div;
  if (reduce) {
    const Plain = as;
    return (
      <Plain className={className} {...(rest as object)}>
        {children}
      </Plain>
    );
  }
  const transition = { delay, duration: CONSUMER_DURATION.slow, ease: CONSUMER_EASE };
  if (!supportsIntersectionObserver) {
    return (
      <Comp
        className={className}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={transition}
        {...(rest as object)}
      >
        {children}
      </Comp>
    );
  }
  return (
    <Comp
      className={className}
      variants={item}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.12 }}
      transition={transition}
      {...(rest as object)}
    >
      {children}
    </Comp>
  );
}

/** A parent that staggers `ConsumerStaggerItem` children on first view. */
export function ConsumerStagger({
  children,
  className,
  stagger = 0.06,
  delay = 0,
  ...rest
}: RevealProps & { stagger?: number } & Omit<HTMLMotionProps<"div">, "children">) {
  const { reduce, stagger: staggerVariant } = useConsumerMotion();
  if (reduce) {
    return (
      <div className={className} {...(rest as object)}>
        {children}
      </div>
    );
  }
  if (!supportsIntersectionObserver) {
    return (
      <motion.div
        className={className}
        initial="hidden"
        animate="visible"
        transition={{ staggerChildren: stagger, delayChildren: delay }}
        {...rest}
      >
        {children}
      </motion.div>
    );
  }
  return (
    <motion.div
      className={className}
      variants={staggerVariant(stagger, delay)}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.08 }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** Child of `ConsumerStagger` — fades and lifts with a tiny spring. */
export function ConsumerStaggerItem({
  children,
  className,
  ...rest
}: RevealProps & Omit<HTMLMotionProps<"div">, "children">) {
  const { reduce, item } = useConsumerMotion();
  if (reduce) {
    return (
      <div className={className} {...(rest as object)}>
        {children}
      </div>
    );
  }
  return (
    <motion.div className={className} variants={item} {...rest}>
      {children}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Interactive primitives                                              */
/* ------------------------------------------------------------------ */

type MotionCardProps = {
  children: ReactNode;
  className?: string;
  /** Adds a subtle hover lift; disabled on touch/reduced-motion automatically. */
  interactive?: boolean;
} & Omit<HTMLMotionProps<"div">, "children">;

/**
 * Card surface with the standard hover lift and press state.
 * Use sparingly — only on cards that actually respond to interaction.
 */
export function ConsumerCard({
  children,
  className,
  interactive = false,
  ...rest
}: MotionCardProps) {
  const { reduce, cardHover } = useConsumerMotion();
  return (
    <motion.div
      className={className}
      whileHover={interactive && !reduce && cardHover ? cardHover : noMotion}
      whileTap={interactive && !reduce ? cardTap : noMotion}
      transition={CONSUMER_SPRING_SOFT}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** Button wrapper that applies restrained press feedback. */
export function ConsumerPressable({
  children,
  className,
  ...rest
}: RevealProps & Omit<HTMLMotionProps<"div">, "children">) {
  const { reduce, tap } = useConsumerMotion();
  return (
    <motion.div
      className={className}
      whileTap={reduce || !tap ? noMotion : tap}
      transition={CONSUMER_SPRING}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** Animated presence wrapper for expandable detail blocks. */
export const consumerExpandTransition: Transition = {
  duration: 0.32,
  ease: CONSUMER_EASE,
};

/** Neutral gesture target for reduced motion (keeps exactOptionalPropertyTypes happy). */
const noMotion = { scale: 1 };
const cardTap = { scale: 0.995 };

/* ------------------------------------------------------------------ */
/* Numeric primitives                                                  */
/* ------------------------------------------------------------------ */

/** Formats a number using the same formatter as the static value. */
export type NumberFormatter = (value: number) => string;

/** A numeric placeholder inside a formatted label, e.g. the `3` in "3/5". */
function parseNumericPrefix(value: string): { number: number; template: string } | null {
  const match = value.match(/-?\d[\d,]*(?:\.\d+)?/);
  if (!match || match.index === undefined) return null;
  const numberText = match[0].replace(/,/g, "");
  const number = Number(numberText);
  if (!Number.isFinite(number)) return null;
  return {
    number,
    template: `${value.slice(0, match.index)}__GW_NUMBER__${value.slice(match.index + match[0].length)}`,
  };
}

/**
 * Renders `value` and, when it changes, smoothly counts from the previous
 * numeric value to the new one. The displayed text is always produced by
 * applying `format` to an animated value in the real [previous, next] range;
 * it never shows invented data points, and snaps to the exact next value on
 * completion. Respects reduced motion by rendering `value` directly.
 */
export function AnimatedNumber({
  value,
  format,
  duration = 0.55,
  className,
  initialValue,
}: {
  value: number;
  format: NumberFormatter;
  duration?: number;
  className?: string;
  initialValue?: number;
}) {
  const reduce = useReducedMotion() ?? false;
  const [display, setDisplay] = useState(() => format(reduce ? value : (initialValue ?? value)));
  const previous = useRef(reduce ? value : (initialValue ?? value));
  const formatter = useRef(format);
  formatter.current = format;

  useEffect(() => {
    if (reduce || previous.current === value) {
      previous.current = value;
      setDisplay(formatter.current(value));
      return;
    }
    const from = previous.current;
    previous.current = value;
    let cancelled = false;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      if (cancelled) return;
      const t = Math.min(1, (now - start) / (duration * 1000));
      const eased = 1 - Math.pow(1 - t, 3);
      const current = t >= 1 ? value : from + (value - from) * eased;
      setDisplay(formatter.current(current));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [value, duration, reduce]);

  return (
    <span className={className} style={{ fontVariantNumeric: "tabular-nums" }}>
      {display}
    </span>
  );
}

/**
 * Animates a formatted value string such as "3/5" or "12.4 kWh".
 * Only the first numeric token counts; the surrounding template is held
 * constant. If the template changes (for instance "— kWh" → "12 kWh") or
 * the value is not numeric, it snaps to the new string so units can never be
 * mixed mid-animation.
 */
export function AnimatedValueString({
  value,
  className,
  duration = 520,
}: {
  value: string;
  className?: string;
  duration?: number;
}) {
  const reduce = useReducedMotion() ?? false;
  const [display, setDisplay] = useState(value);
  const previous = useRef(value);

  useEffect(() => {
    if (reduce || value === previous.current) {
      previous.current = value;
      setDisplay(value);
      return;
    }
    const from = parseNumericPrefix(previous.current);
    const to = parseNumericPrefix(value);
    previous.current = value;
    if (!from || !to || from.template !== to.template) {
      setDisplay(value);
      return;
    }
    const fromNumber = from.number;
    const toNumber = to.number;
    const template = to.template;
    const decimals = /\d+\.(\d+)/.exec(
      previous.current.match(/-?\d[\d,]*(?:\.\d+)?/)?.[0] ?? value,
    )?.[1]?.length;
    let cancelled = false;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      if (cancelled) return;
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = t >= 1 ? toNumber : fromNumber + (toNumber - fromNumber) * eased;
      const rendered = decimals ? current.toFixed(decimals) : String(Math.round(current));
      setDisplay(t >= 1 ? value : template.replace("__GW_NUMBER__", rendered));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [value, duration, reduce]);

  return (
    <span className={className} style={{ fontVariantNumeric: "tabular-nums" }}>
      {display}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Progress primitives                                                 */
/* ------------------------------------------------------------------ */

/**
 * Animated horizontal progress bar. The fill grows from the previous value
 * with the consumer spring, then settles on the exact target percentage.
 */
export function ConsumerProgress({
  value,
  color = "var(--primary)",
  className,
  trackClassName,
  ariaLabel,
}: {
  value: number;
  color?: string;
  className?: string;
  trackClassName?: string;
  ariaLabel?: string;
}) {
  const reduce = useReducedMotion() ?? false;
  const clamped = Math.max(0, Math.min(100, value));
  const spring = useSpring(reduce ? clamped : 0, CONSUMER_SPRING_SOFT);
  useEffect(() => {
    if (reduce) spring.jump(clamped);
    else spring.set(clamped);
  }, [clamped, reduce, spring]);
  const width = useTransform(spring, (latest) => `${latest}%`);
  const initialised = useRef(false);
  useEffect(() => {
    if (initialised.current) return;
    initialised.current = true;
    spring.set(clamped);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      className={trackClassName ?? "gw-progress-track"}
      role={ariaLabel ? "progressbar" : undefined}
      aria-label={ariaLabel}
      aria-valuemin={ariaLabel ? 0 : undefined}
      aria-valuemax={ariaLabel ? 100 : undefined}
      aria-valuenow={ariaLabel ? Math.round(clamped) : undefined}
    >
      <motion.div
        className={className ?? "gw-progress-fill"}
        style={{ width, background: color }}
      />
    </div>
  );
}

/**
 * Animated circular progress ring (SVG). Used for goals and completion ratios.
 * Uses stroke-dashoffset so it scales crisply at every size.
 */
export function ConsumerRing({
  value,
  size = 64,
  stroke = 6,
  color = "var(--primary)",
  trackColor = "rgba(255,255,255,0.08)",
  children,
  ariaLabel,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  trackColor?: string;
  children?: ReactNode;
  ariaLabel?: string;
}) {
  const reduce = useReducedMotion() ?? false;
  const clamped = Math.max(0, Math.min(100, value));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const enabled = useRef(false);
  const progress = useSpring(enabled.current && !reduce ? 0 : clamped, CONSUMER_SPRING_SOFT);
  if (!enabled.current) enabled.current = true;
  useEffect(() => {
    if (reduce) progress.jump(clamped);
    else progress.set(clamped);
  }, [clamped, reduce, progress]);
  const dashOffset = useTransform(progress, (latest) => circumference * (1 - latest / 100));
  return (
    <div
      className="gw-ring"
      style={{ width: size, height: size }}
      role={ariaLabel ? "progressbar" : undefined}
      aria-label={ariaLabel}
      aria-valuemin={ariaLabel ? 0 : undefined}
      aria-valuemax={ariaLabel ? 100 : undefined}
      aria-valuenow={ariaLabel ? Math.round(clamped) : undefined}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          style={{ strokeDashoffset: dashOffset, rotate: -90, transformOrigin: "50% 50%" }}
        />
      </svg>
      {children ? <div className="gw-ring-center">{children}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Visibility helper (for chart entrance)                              */
/* ------------------------------------------------------------------ */

/** Returns true once the element has entered the viewport (or immediately on reduce). */
export function useConsumerInView<T extends Element>(ref: RefObject<T | null>) {
  const reduce = useReducedMotion() ?? false;
  return useInView(ref, { once: true, amount: 0.2, initial: !reduce });
}
