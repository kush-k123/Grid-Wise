import { useReducedMotion } from "framer-motion";
import type { TooltipProps } from "recharts";
import { formatKwh } from "@/data/appliance-usage-estimate";

/**
 * Shared chart styling + motion settings for the Consumer experience.
 *
 * All Recharts animation props for these charts come from one place so that
 * entrance, dataset transitions, and reduced-motion behaviour stay
 * consistent across Overview, Insights, Breakdown, and History.
 */

export const CHART_COLORS = {
  primary: "#A78BFA",
  strong: "#8B5CF6",
  blue: "#60A5FA",
  success: "#34D399",
  warning: "#FBBF24",
  critical: "#FB7185",
  grid: "rgba(161, 161, 170, 0.16)",
  axis: "#A1A1AA",
  surface: "#17171D",
  elevated: "#202027",
  border: "#303039",
  text: "#F5F5F7",
} as const;

/**
 * Animation settings for Recharts built-in animations.
 * - Line/Area entrance is a left-to-right sweep.
 * - Bars grow upward.
 * - Pies sweep clockwise from the first segment.
 * - Dataset changes animate smoothly via the same settings.
 * Reduced motion disables animation entirely.
 */
export function useChartMotion() {
  const reduce = useReducedMotion() ?? false;
  if (reduce) {
    return {
      reduce,
      active: false,
      duration: 0,
      pieDuration: 0,
      begin: 0,
      easing: "ease-out" as const,
    };
  }
  return {
    reduce,
    active: true,
    duration: 650,
    pieDuration: 720,
    begin: 60,
    easing: "ease-out" as const,
  };
}

/** Custom tooltip shell matching the consumer surface tokens. */
export function ConsumerTooltip({
  active,
  payload,
  label,
  valueLabel,
  formatValue,
  labelFormatter,
}: TooltipProps<number, string> & {
  valueLabel?: string;
  formatValue?: (value: number) => string;
  labelFormatter?: (label: string | number) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const format = formatValue ?? ((value: number) => formatKwh(value));
  return (
    <div className="gw-chart-tooltip" role="status">
      {label !== undefined && label !== null && (
        <p className="gw-chart-tooltip-label">
          {labelFormatter ? labelFormatter(label as string | number) : String(label)}
        </p>
      )}
      <div className="gw-chart-tooltip-rows">
        {payload.map((entry, index) => {
          const name = String(entry.name ?? valueLabel ?? "Value");
          const value = Number(entry.value ?? 0);
          const color =
            (entry.payload && typeof entry.payload === "object" && "fill" in entry.payload
              ? String((entry.payload as { fill?: string }).fill)
              : undefined) ??
            (entry.color as string | undefined) ??
            CHART_COLORS.primary;
          return (
            <div className="gw-chart-tooltip-row" key={`${name}-${index}`}>
              <i style={{ background: color }} />
              <span>{name}</span>
              <strong>{format(value)}</strong>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Standard axis tick styling for consumer charts. */
export const consumerAxisTick = {
  fill: CHART_COLORS.axis,
  fontSize: 11,
  fontWeight: 500,
} as const;

/** Standard Cartesian grid props for consumer charts. */
export const consumerGridProps = {
  vertical: false,
  stroke: CHART_COLORS.grid,
  strokeDasharray: "3 5",
} as const;

/** Recharts animation props shared across line/area/bar charts. */
export function chartAnimationProps(reduce: boolean) {
  return {
    isAnimationActive: !reduce,
    animationDuration: reduce ? 0 : 1200,
    animationEasing: "ease-out",
    animationBegin: reduce ? 0 : 60,
  } as const;
}

/** Recharts animation props for donut/pie charts (clockwise sweep). */
export function chartPieAnimationProps(reduce: boolean) {
  return {
    isAnimationActive: !reduce,
    animationDuration: reduce ? 0 : 1400,
    animationEasing: "ease-out",
    animationBegin: reduce ? 0 : 100,
  } as const;
}

/** Donut segment styling that keeps the active slice visually distinct. */
export const consumerPieCell = {
  stroke: CHART_COLORS.surface,
  strokeWidth: 2,
} as const;

/** Standard Recharts tooltip props for consumer charts. */
export const consumerTooltipProps = {
  cursor: { fill: CHART_COLORS.primary, opacity: 0.12 },
} as const;
